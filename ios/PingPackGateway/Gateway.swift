import Foundation
import Observation
import OSLog
import PingPackKit

private let logger = Logger(subsystem: "PingPack", category: "positions")

@Observable
@MainActor
final class Gateway {
    private static let recentDeliveryLimit = 10
    private static let mapInterval: Duration = .seconds(1)
    /// Un telefon care n-a mai trimis poziția de atâta timp iese de pe hartă.
    private static let positionTimeout: TimeInterval = 10

    let mesh = MeshNode(node: "MAC", bluetoothSending: true)
    let server = DashboardServer(port: 8787)
    private(set) var recentDeliveries: [Message] = []
    private(set) var groupMap = GroupMap(points: [], scale: 0)
    private var positions: [String: (coordinate: Coordinate, accuracy: Double?, at: Date)] = [:]
    private var layout = GroupLayout()

    func run() async {
        async let _ = server.run()
        async let _ = sendGroupMap()
        await mesh.run { message in
            server.broadcast(message)
            recentDeliveries = [message] + recentDeliveries.prefix(Self.recentDeliveryLimit - 1)
            if message.kind == .pos || message.kind == .sos {
                positions[message.origin] = (Coordinate(latitude: message.latitude, longitude: message.longitude), message.accuracy, .now)
                for (friend, meters) in message.ranges ?? [:] {
                    layout.record(range: meters, between: message.origin, and: friend, at: .now)
                }
                let accuracy = message.accuracy.map { "±\(Int($0)) m" } ?? "simulată"
                let uwb = (message.ranges ?? [:]).sorted { $0.key < $1.key }.map { "\($0.key) \(String(format: "%.2f", $0.value)) m" }.joined(separator: ", ")
                logger.info("primit \(message.kind.rawValue, privacy: .public) de la \(message.origin, privacy: .public): lat \(message.latitude, format: .fixed(precision: 6)), lon \(message.longitude, format: .fixed(precision: 6)), GPS \(accuracy, privacy: .public), UWB [\(uwb, privacy: .public)], prin \(message.path.joined(separator: " → "), privacy: .public)")
            }
        }
    }

    private func sendGroupMap() async {
        while !Task.isCancelled {
            positions = positions.filter { Date.now.timeIntervalSince($0.value.at) < Self.positionTimeout }
            groupMap = layout.map(gps: positions.mapValues { ($0.coordinate, $0.accuracy) }, at: .now)
            if !groupMap.points.isEmpty {
                let scale = groupMap.scale
                let points = groupMap.points.map { "\($0.id) x \(String(format: "%+.2f", $0.x)) y \(String(format: "%+.2f", $0.y)) (\(String(format: "%+.1f", $0.x * scale)) m E, \(String(format: "%+.1f", $0.y * scale)) m N)" }
                let pairs = layout.uwbPairs(at: .now).map { "\($0.0)–\($0.1) \(String(format: "%.2f", $0.2)) m" }.joined(separator: ", ")
                logger.info("UWB folosit: [\(pairs, privacy: .public)]")
                logger.info("hartă trimisă, scara \(scale, format: .fixed(precision: 1)) m: \(points.joined(separator: " | "), privacy: .public)")
                await mesh.send(.map, latitude: 0, longitude: 0, map: groupMap)
            }
            try? await Task.sleep(for: Self.mapInterval)
        }
    }
}
