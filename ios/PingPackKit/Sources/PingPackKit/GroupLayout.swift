import Foundation

/// Harta gășcii, ținută pe gateway: forma din distanțele UWB (exacte, la câțiva metri), GPS unde nu ajunge UWB.
/// Spre nord o rotește GPS-ul, doar când grupul e mai mare decât eroarea GPS; altfel păstrează orientarea de dinainte.
public struct GroupLayout {
    private static let metersPerDegree = 111_320.0
    private static let rangeTimeout: TimeInterval = 3
    private static let rangeSmoothing = 0.5
    private static let gpsWeight = 0.02
    private static let iterations = 300
    private static let turnRate = 0.2
    private static let margin = 1.15
    private static let shrinkRate = 0.2

    private struct Pair: Hashable {
        let first: String
        let second: String

        init(_ a: String, _ b: String) {
            (first, second) = a < b ? (a, b) : (b, a)
        }
    }

    private var ranges: [Pair: (meters: Double, at: Date)] = [:]
    private var previous: [String: SIMD2<Double>] = [:]
    private var scale = 0.0

    public init() {}

    /// Distanța UWB măsurată între `from` și `to`; ce raportează fiecare dintre ei se mediază.
    public mutating func record(range meters: Double, between from: String, and to: String, at date: Date) {
        let pair = Pair(from, to)
        let smoothed = ranges[pair].map { $0.meters + (meters - $0.meters) * Self.rangeSmoothing } ?? meters
        ranges[pair] = (smoothed, date)
    }

    /// Distanțele UWB proaspete, pentru log.
    public func uwbPairs(at date: Date) -> [(String, String, Double)] {
        ranges.filter { date.timeIntervalSince($0.value.at) < Self.rangeTimeout }
            .map { ($0.key.first, $0.key.second, $0.value.meters) }
            .sorted { ($0.0, $0.1) < ($1.0, $1.1) }
    }

    /// `gps`: ultima poziție a fiecărui telefon activ, cu precizia (nil = simulată).
    public mutating func map(gps: [String: (coordinate: Coordinate, accuracy: Double?)], at date: Date) -> GroupMap {
        ranges = ranges.filter { date.timeIntervalSince($0.value.at) < Self.rangeTimeout }
        let ids = gps.keys.sorted()
        guard !ids.isEmpty else {
            previous = [:]
            scale = 0
            return GroupMap(points: [], scale: 0)
        }
        let local = Self.localMeters(gps.mapValues(\.coordinate))
        var layout = relaxed(ids: ids, gps: local)
        layout = oriented(layout, toward: local, gpsReliable: Self.isReliable(local, accuracies: gps.values.map(\.accuracy)))
        previous = layout
        let radius = layout.values.map { ($0 * $0).sum().squareRoot() }.max() ?? 0
        let target = radius * Self.margin
        scale = target > scale ? target : scale + (target - scale) * Self.shrinkRate
        return GroupMap(
            points: ids.map { id in
                let p = layout[id]!
                return MapPoint(id: id, x: scale > 0 ? p.x / scale : 0, y: scale > 0 ? p.y / scale : 0)
            },
            scale: scale
        )
    }

    /// Metri spre est (x) și nord (y) față de mijlocul pozițiilor GPS.
    private static func localMeters(_ positions: [String: Coordinate]) -> [String: SIMD2<Double>] {
        let latitude = positions.values.map(\.latitude).reduce(0, +) / Double(positions.count)
        let longitude = positions.values.map(\.longitude).reduce(0, +) / Double(positions.count)
        let eastPerDegree = metersPerDegree * cos(latitude * .pi / 180)
        return positions.mapValues {
            SIMD2(($0.longitude - longitude) * eastPerDegree, ($0.latitude - latitude) * metersPerDegree)
        }
    }

    /// GPS-ul spune încotro e grupul doar când grupul e clar mai mare decât eroarea lui.
    private static func isReliable(_ local: [String: SIMD2<Double>], accuracies: [Double?]) -> Bool {
        let known = accuracies.compactMap { $0 }
        guard local.count > 1, known.count == accuracies.count else { return false }
        let spread = (local.values.map { ($0 * $0).sum() }.reduce(0, +) / Double(local.count)).squareRoot()
        return spread > 2 * known.reduce(0, +) / Double(known.count)
    }

    /// Mută punctele până respectă distanțele: UWB tare, GPS slab (doar unde n-avem UWB).
    private func relaxed(ids: [String], gps: [String: SIMD2<Double>]) -> [String: SIMD2<Double>] {
        var points = Dictionary(uniqueKeysWithValues: ids.map { ($0, previous[$0] ?? gps[$0]!) })
        var constraints: [(a: String, b: String, meters: Double, weight: Double)] = []
        for (index, a) in ids.enumerated() {
            for b in ids[(index + 1)...] {
                if let uwb = ranges[Pair(a, b)] {
                    constraints.append((a, b, uwb.meters, 1))
                } else {
                    let delta = gps[a]! - gps[b]!
                    constraints.append((a, b, (delta * delta).sum().squareRoot(), Self.gpsWeight))
                }
            }
        }
        for _ in 0..<Self.iterations {
            for constraint in constraints {
                var delta = points[constraint.a]! - points[constraint.b]!
                var length = (delta * delta).sum().squareRoot()
                if length < 1e-6 {
                    delta = SIMD2(1e-3, 0)
                    length = 1e-3
                }
                let correction = delta * ((length - constraint.meters) / length * 0.5 * constraint.weight)
                points[constraint.a]! -= correction
                points[constraint.b]! += correction
            }
        }
        let center = points.values.reduce(SIMD2<Double>.zero, +) / Double(points.count)
        return points.mapValues { $0 - center }
    }

    /// Rotește (și la nevoie oglindește) forma spre GPS: tot dintr-odată prima dată, apoi încet, ca să nu sară.
    private func oriented(_ layout: [String: SIMD2<Double>], toward gps: [String: SIMD2<Double>], gpsReliable: Bool) -> [String: SIMD2<Double>] {
        let firstFrame = previous.isEmpty
        guard gpsReliable || firstFrame else { return layout }
        var layout = layout
        let mirrored = layout.mapValues { SIMD2(-$0.x, $0.y) }
        let normalFit = Self.fit(layout, to: gps), mirroredFit = Self.fit(mirrored, to: gps)
        if Self.residual(layout, gps, mirroredFit.strength) < 0.5 * Self.residual(layout, gps, normalFit.strength) {
            layout = mirrored
        }
        let angle = Self.fit(layout, to: gps).angle * (firstFrame ? 1 : Self.turnRate)
        let (c, s) = (cos(angle), sin(angle))
        return layout.mapValues { SIMD2($0.x * c - $0.y * s, $0.x * s + $0.y * c) }
    }

    /// Rotația care așază cel mai bine `layout` peste `target`, și cât de bine se potrivesc.
    private static func fit(_ layout: [String: SIMD2<Double>], to target: [String: SIMD2<Double>]) -> (angle: Double, strength: Double) {
        var dot = 0.0, cross = 0.0
        for (id, l) in layout {
            guard let g = target[id] else { continue }
            dot += l.x * g.x + l.y * g.y
            cross += l.x * g.y - l.y * g.x
        }
        return (atan2(cross, dot), (dot * dot + cross * cross).squareRoot())
    }

    private static func residual(_ layout: [String: SIMD2<Double>], _ target: [String: SIMD2<Double>], _ strength: Double) -> Double {
        let sum = layout.values.map { ($0 * $0).sum() }.reduce(0, +) + target.values.map { ($0 * $0).sum() }.reduce(0, +)
        return sum - 2 * strength
    }
}
