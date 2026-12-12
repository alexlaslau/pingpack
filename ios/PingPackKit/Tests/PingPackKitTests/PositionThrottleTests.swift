import Foundation
import Testing
import PingPackKit

struct PositionThrottleTests {
    private let start = Coordinate(latitude: 44.43, longitude: 26.10)
    private let now = Date(timeIntervalSince1970: 1765000000)

    @Test func sendsFirstThenOnlyAfterMovingOrHeartbeat() {
        var throttle = PositionThrottle()
        let tenMetersNorth = Coordinate(latitude: 44.43009, longitude: 26.10)
        let fortyMetersNorth = Coordinate(latitude: 44.43036, longitude: 26.10)

        let sent = [
            throttle.shouldSend(start, at: now),
            throttle.shouldSend(tenMetersNorth, at: now + 30),
            throttle.shouldSend(fortyMetersNorth, at: now + 60),
            throttle.shouldSend(fortyMetersNorth, at: now + 60 + 299),
            throttle.shouldSend(fortyMetersNorth, at: now + 60 + 300),
        ]

        #expect(sent == [true, false, true, false, true])
    }
}
