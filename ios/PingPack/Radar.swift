import PingPackKit
import SwiftUI

/// Marginea ecranului e busola: fiecare prieten stă pe ea, în direcția în care e. Tu ești în centru.
struct Radar: View {
    private static let cornerRadius = 44.0

    let book: FriendBook
    let lastSeen: [String: Message]
    let me: Coordinate
    let heading: Double?

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let seen = book.ids.compactMap { id in lastSeen[id].map { (id: id, message: $0) } }
        GeometryReader { proxy in
            let rim = CGRect(origin: .zero, size: proxy.size).insetBy(dx: 36, dy: 30)
            ZStack {
                RoundedRectangle(cornerRadius: Self.cornerRadius)
                    .stroke(Color.ppNight600, lineWidth: 1.5)
                    .frame(width: rim.width, height: rim.height)
                    .position(x: rim.midX, y: rim.midY)
                if !reduceMotion && !ProcessInfo.processInfo.isLowPowerModeEnabled {
                    PingWave(rim: rim, cornerRadius: Self.cornerRadius)
                }
                if heading == nil {
                    Text("N")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(Color.ppMist400)
                        .position(x: rim.midX, y: rim.minY - 14)
                }
                YouMark()
                    .background {
                        GeometryReader { Color.clear.preference(key: YouMarkFrame.self, value: $0.frame(in: .global)) }
                    }
                    .position(x: rim.midX, y: rim.midY)
                ForEach(seen, id: \.id) { friend in
                    let point = Self.point(on: rim, degrees: rotation(to: friend.message))
                    let stale = friend.message.isStale(at: .now)
                    VStack(spacing: 2) {
                        distanceLabel(distanceText(me.distance(to: friend.message.coordinate)), size: 15, relativeTo: .subheadline)
                            .foregroundStyle(stale ? Color.ppMist400 : Color.ppPaper)
                        Text(stale ? friend.message.age(at: .now).replacing("acum ", with: "") : book.name(of: friend.id))
                            .font(.caption2.weight(.medium))
                            .foregroundStyle(Color.ppMist400)
                    }
                    .fixedSize()
                    .position(x: point.x + point.inward.dx * 56, y: point.y + point.inward.dy * 48)
                    NavigationLink(value: friend.id) {
                        FriendAvatar(name: book.name(of: friend.id), color: book.color(of: friend.id), size: 48, stale: stale)
                    }
                    .position(x: point.x, y: point.y)
                }
            }
            .animation(.easeOut(duration: Brand.Motion.base), value: heading)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Busola cu prietenii din jurul tău")
        .accessibilityValue(seen.map { "\(book.name(of: $0.id)), \(distanceText(me.distance(to: $0.message.coordinate))), \(clock(rotation(to: $0.message)))" }.joined(separator: "; "))
    }

    private func rotation(to message: Message) -> Double {
        me.bearing(to: message.coordinate) - (heading ?? 0)
    }

    /// Direcția ca pe ceas, pentru VoiceOver: „la ora 12” e drept înainte.
    private func clock(_ degrees: Double) -> String {
        let hour = Int((normalized(degrees) + 360).truncatingRemainder(dividingBy: 360) / 30 + 0.5) % 12
        return "la ora \(hour == 0 ? 12 : hour)"
    }

    /// Unde iese raza din centru, la `degrees` față de partea de sus, pe dreptunghiul rotunjit.
    static func point(on rim: CGRect, degrees: Double) -> (x: Double, y: Double, inward: CGVector) {
        let radians = degrees * .pi / 180
        let dx = sin(radians), dy = -cos(radians)
        let hw = rim.width / 2, hh = rim.height / 2, r = cornerRadius
        var t = min(dx == 0 ? .infinity : hw / abs(dx), dy == 0 ? .infinity : hh / abs(dy))
        if abs(dx * t) > hw - r && abs(dy * t) > hh - r {
            let kx = (dx < 0 ? -1 : 1) * (hw - r), ky = (dy < 0 ? -1 : 1) * (hh - r)
            let b = -(dx * kx + dy * ky), c = kx * kx + ky * ky - r * r
            t = -b + (b * b - c).squareRoot()
        }
        return (rim.midX + dx * t, rim.midY + dy * t, CGVector(dx: -dx, dy: -dy))
    }
}

/// Un val pleacă din tine spre margine la fiecare 4 s.
private struct PingWave: View {
    let rim: CGRect
    let cornerRadius: Double

    var body: some View {
        KeyframeAnimator(initialValue: 0.0, repeating: true) { progress in
            RoundedRectangle(cornerRadius: 30 + (cornerRadius - 30) * progress)
                .stroke(Color.ppMist300.opacity(0.55 * (1 - progress)), lineWidth: 1.5)
                .frame(width: 60 + (rim.width - 60) * progress, height: 60 + (rim.height - 60) * progress)
                .position(x: rim.midX, y: rim.midY)
        } keyframes: { _ in
            KeyframeTrack {
                LinearKeyframe(1, duration: 1.2, timingCurve: .circularEaseOut)
                LinearKeyframe(1, duration: 2.8)
            }
        }
        .allowsHitTesting(false)
    }
}
