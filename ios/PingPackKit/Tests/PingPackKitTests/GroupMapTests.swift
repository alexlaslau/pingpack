import Foundation
import Testing
@testable import PingPackKit

struct GroupMapTests {
    private let here = Coordinate(latitude: 44.43, longitude: 26.10)
    private let now = Date(timeIntervalSince1970: 1_765_000_000)

    private func meters(_ map: GroupMap, _ a: String, _ b: String) -> Double {
        map.meters(from: map.point(of: a)!, to: map.point(of: b)!)
    }

    @Test func uwbShapeWinsOverNoisyGPS() {
        var layout = GroupLayout()
        layout.record(range: 3, between: "A", and: "B", at: now)
        layout.record(range: 4, between: "A", and: "C", at: now)
        layout.record(range: 5, between: "B", and: "C", at: now)

        let map = layout.map(gps: [
            "A": (here, 15),
            "B": (Coordinate(latitude: 44.43005, longitude: 26.10), 15),
            "C": (Coordinate(latitude: 44.43, longitude: 26.10008), 15),
        ], at: now)

        #expect(abs(meters(map, "A", "B") - 3) < 0.05)
        #expect(abs(meters(map, "A", "C") - 4) < 0.05)
        #expect(abs(meters(map, "B", "C") - 5) < 0.05)
    }

    @Test func gpsTurnsTheShapeNorthWhenTheGroupIsBigEnough() {
        var layout = GroupLayout()
        layout.record(range: 40, between: "A", and: "B", at: now)
        let east = Coordinate(latitude: 44.43, longitude: 26.10 + 40 / (111_320 * cos(44.43 * .pi / 180)))

        let map = layout.map(gps: ["A": (here, 5), "B": (east, 5)], at: now)

        let a = map.point(of: "A")!, b = map.point(of: "B")!
        #expect(b.x > a.x)
        #expect(abs(b.y - a.y) < 0.05)
        #expect(abs(meters(map, "A", "B") - 40) < 0.1)
    }

    @Test func withoutUWBTheMapFollowsGPS() {
        var layout = GroupLayout()
        let north = Coordinate(latitude: 44.4302, longitude: 26.10)

        let map = layout.map(gps: ["A": (here, 5), "B": (north, 5)], at: now)

        #expect(abs(meters(map, "A", "B") - here.distance(to: north)) < 0.5)
        #expect(map.point(of: "B")!.y > map.point(of: "A")!.y)
    }

    @Test func staysStillWhenNothingChanges() {
        var layout = GroupLayout()
        let gps: [String: (coordinate: Coordinate, accuracy: Double?)] = [
            "A": (here, 15),
            "B": (Coordinate(latitude: 44.43001, longitude: 26.10), 15),
            "C": (Coordinate(latitude: 44.43, longitude: 26.10001), 15),
        ]
        layout.record(range: 3, between: "A", and: "B", at: now)
        layout.record(range: 4, between: "A", and: "C", at: now)
        layout.record(range: 5, between: "B", and: "C", at: now)
        let first = layout.map(gps: gps, at: now)

        let second = layout.map(gps: gps, at: now.addingTimeInterval(1))

        for point in first.points {
            let again = second.point(of: point.id)!
            #expect(abs(again.x - point.x) < 0.01 && abs(again.y - point.y) < 0.01)
        }
    }

    @Test func forgetsOldUWBDistances() {
        var layout = GroupLayout()
        layout.record(range: 3, between: "A", and: "B", at: now)

        #expect(layout.uwbPairs(at: now.addingTimeInterval(1)).count == 1)
        #expect(layout.uwbPairs(at: now.addingTimeInterval(5)).isEmpty)
    }

    @Test func singlePhoneSitsInTheMiddle() {
        var layout = GroupLayout()

        let map = layout.map(gps: ["A": (here, 5)], at: now)

        #expect(map.points == [MapPoint(id: "A", x: 0, y: 0)])
    }

    @Test func roundTripsMapAndRangesThroughMessages() throws {
        let map = GroupMap(points: [MapPoint(id: "A", x: -1, y: 0), MapPoint(id: "B", x: 1, y: 0)], scale: 4)
        let message = Message(messageID: UUID(), jumpTimes: 5, kind: .map, origin: "MAC", path: [], latitude: 0, longitude: 0, timestamp: 0, points: map.points, scale: map.scale, ranges: ["B": 2.5])

        let decoded = try JSONDecoder().decode(Message.self, from: JSONEncoder().encode(message))

        #expect(decoded.groupMap == map)
        #expect(decoded.ranges == ["B": 2.5])
    }
}
