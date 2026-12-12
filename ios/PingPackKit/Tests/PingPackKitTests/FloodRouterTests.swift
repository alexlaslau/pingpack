import Foundation
import Testing
@testable import PingPackKit

struct FloodRouterTests {
    private static let messageID = UUID()

    private func sos(id: UUID = messageID, jumpTimes: Int = 5, path: [String] = []) -> Message {
        Message(
            messageID: id,
            jumpTimes: jumpTimes,
            kind: .sos,
            origin: "A",
            path: path,
            latitude: 44.43,
            longitude: 26.10,
            timestamp: 1765000000
        )
    }

    @Test func floodsFromAThroughBToC() {
        var a = FloodRouter(node: "A")
        var b = FloodRouter(node: "B")
        var c = FloodRouter(node: "C")
        let relayedByB = sos(jumpTimes: 4, path: ["A", "B"])

        let sent = a.send(sos())

        #expect(sent == sos(path: ["A"]))
        #expect(b.receive(sent) == .delivered(sos(path: ["A", "B"]), relay: relayedByB))
        #expect(c.receive(relayedByB) == .delivered(sos(jumpTimes: 4, path: ["A", "B", "C"]), relay: sos(jumpTimes: 3, path: ["A", "B", "C"])))
    }

    @Test func ignoresDuplicate() {
        var b = FloodRouter(node: "B")

        _ = b.receive(sos(path: ["A"]))

        #expect(b.receive(sos(path: ["A"])) == .ignored)
    }

    @Test func deliversWithoutRelayWhenNoJumpsLeft() {
        var b = FloodRouter(node: "B")

        #expect(b.receive(sos(jumpTimes: 0, path: ["A"])) == .delivered(sos(jumpTimes: 0, path: ["A", "B"]), relay: nil))
    }

    @Test func ignoresOwnMessageComingBackEvenAfterForgettingIt() {
        var a = FloodRouter(node: "A")
        let sent = a.send(sos())
        for _ in 0..<FloodRouter.seenCapacity {
            _ = a.send(sos(id: UUID()))
        }

        #expect(a.receive(sos(jumpTimes: 4, path: sent.path + ["B"])) == .ignored)
    }

    @Test func forgetsOldestMessageBeyondCapacity() {
        var b = FloodRouter(node: "B")
        _ = b.receive(sos(path: ["A"]))
        for _ in 0..<FloodRouter.seenCapacity {
            _ = b.receive(sos(id: UUID(), path: ["A"]))
        }

        #expect(b.receive(sos(path: ["A"])) != .ignored)
    }
}
