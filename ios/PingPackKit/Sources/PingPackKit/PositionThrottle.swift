import Foundation

/// În fundal poziția pleacă doar când te-ai mișcat destul sau a trecut prea mult de la ultima.
public struct PositionThrottle {
    public static let minimumMove = 25.0
    public static let heartbeat: TimeInterval = 5 * 60

    private var last: (position: Coordinate, at: Date)?

    public init() {}

    public mutating func shouldSend(_ position: Coordinate, at date: Date) -> Bool {
        if let last, last.position.distance(to: position) < Self.minimumMove, date.timeIntervalSince(last.at) < Self.heartbeat {
            return false
        }
        last = (position, date)
        return true
    }
}
