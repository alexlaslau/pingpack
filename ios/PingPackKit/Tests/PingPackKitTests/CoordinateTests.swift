import Testing
import PingPackKit

struct CoordinateTests {
    private let origin = Coordinate(latitude: 0, longitude: 0)

    @Test(arguments: [(1.0, 0.0, 0.0), (0, 1, 90), (-1, 0, 180), (0, -1, 270)])
    func bearingPointsToCardinalDirections(latitude: Double, longitude: Double, expected: Double) {
        #expect(abs(origin.bearing(to: Coordinate(latitude: latitude, longitude: longitude)) - expected) < 1e-9)
    }

    @Test func bearingAwayFromTheEquatorFollowsTheGreatCircle() {
        let start = Coordinate(latitude: 60, longitude: 0)
        let end = Coordinate(latitude: 60, longitude: 10)

        #expect(abs(start.bearing(to: end) - 85.667) < 1e-3)
    }

    @Test func distanceOfAThousandthOfADegreeOfLatitudeIsAbout111Meters() {
        let start = Coordinate(latitude: 44.430, longitude: 26.100)
        let end = Coordinate(latitude: 44.431, longitude: 26.100)

        #expect(abs(start.distance(to: end) - 111.19) < 0.01)
    }
}
