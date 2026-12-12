public struct ContinuousAngle: Sendable {
    public private(set) var degrees = 0.0

    public init() {}

    public mutating func turn(toward target: Double) {
        let delta = (target - degrees).remainder(dividingBy: 360)
        degrees += delta == -180 ? 180 : delta
    }
}
