import Foundation

/// Un telefon pe harta comună: `x` spre est, `y` spre nord, între -1 și 1 față de mijlocul grupului.
public struct MapPoint: Codable, Equatable, Sendable {
    public let id: String
    public let x: Double
    public let y: Double

    public init(id: String, x: Double, y: Double) {
        self.id = id
        self.x = x
        self.y = y
    }
}

/// Harta comună trimisă de gateway (vezi `GroupLayout`): mijlocul grupului în centru, `scale` metri pentru 1.
public struct GroupMap: Equatable, Sendable {
    public let points: [MapPoint]
    /// Câți metri înseamnă 1 pe hartă.
    public let scale: Double

    public init(points: [MapPoint], scale: Double) {
        self.points = points
        self.scale = scale
    }

    public func point(of id: String) -> MapPoint? {
        points.first { $0.id == id }
    }

    /// Distanța reală, în metri, dintre două telefoane de pe hartă.
    public func meters(from a: MapPoint, to b: MapPoint) -> Double {
        hypot(a.x - b.x, a.y - b.y) * scale
    }
}
