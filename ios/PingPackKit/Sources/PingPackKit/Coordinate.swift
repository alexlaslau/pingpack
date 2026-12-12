import Foundation

public struct Coordinate: Sendable {
    private static let earthRadius = 6_371_000.0

    public let latitude: Double
    public let longitude: Double

    public init(latitude: Double, longitude: Double) {
        self.latitude = latitude
        self.longitude = longitude
    }

    public func distance(to other: Coordinate) -> Double {
        let latitudeDelta = (other.latitude - latitude) * .pi / 180
        let longitudeDelta = (other.longitude - longitude) * .pi / 180
        let haversine = pow(sin(latitudeDelta / 2), 2) + cos(latitudeRadians) * cos(other.latitudeRadians) * pow(sin(longitudeDelta / 2), 2)
        return 2 * Self.earthRadius * asin(sqrt(haversine))
    }

    public func bearing(to other: Coordinate) -> Double {
        let longitudeDelta = (other.longitude - longitude) * .pi / 180
        let y = sin(longitudeDelta) * cos(other.latitudeRadians)
        let x = cos(latitudeRadians) * sin(other.latitudeRadians) - sin(latitudeRadians) * cos(other.latitudeRadians) * cos(longitudeDelta)
        return (atan2(y, x) * 180 / .pi + 360).truncatingRemainder(dividingBy: 360)
    }

    private var latitudeRadians: Double {
        latitude * .pi / 180
    }
}
