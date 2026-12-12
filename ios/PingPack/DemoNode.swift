import PingPackKit

enum DemoNode: String, CaseIterable {
    case a = "A"
    case b = "B"
    case c = "C"

    var coordinate: Coordinate {
        switch self {
        case .a: Coordinate(latitude: 44.431, longitude: 26.098)
        case .b: Coordinate(latitude: 44.430, longitude: 26.100)
        case .c: Coordinate(latitude: 44.429, longitude: 26.102)
        }
    }
}
