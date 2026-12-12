import SwiftUI

/// Rama globală a emblemei „tu” de pe ecranul principal, ca splash-ul să aterizeze exact pe ea.
struct YouMarkFrame: PreferenceKey {
    static let defaultValue: CGRect? = nil
    static func reduce(value: inout CGRect?, nextValue: () -> CGRect?) {
        value = value ?? nextValue()
    }
}

/// Splash peste ecranul principal, pe locul emblemei de acasă: punctul lime apare, cele două unde pleacă din el,
/// punctul cyan aterizează pe unda exterioară, apoi emblema se strânge la mărimea de acasă și fundalul dispare.
/// Total 1,6 s; o atingere sare la final; cu Reduce Motion e doar un fade.
struct LaunchAnimation: View {
    /// Emblema e desenată cu geometria lui `YouMark`, de două ori mai mare.
    private static let scale = 2.0
    private static let ease = Animation.timingCurve(0.16, 1, 0.3, 1, duration: 0.45)

    let target: CGRect?
    let onFinish: () -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var dot = 0.0
    @State private var inner = 0.0
    @State private var outer = 0.0
    @State private var friend = 0.0
    @State private var landed = false
    @State private var handOff = false
    @State private var skipped = false

    var body: some View {
        let shown = handOff ? 0.0 : 1.0
        GeometryReader { proxy in
            let origin = proxy.frame(in: .global).origin
            let center = target.map { CGPoint(x: $0.midX - origin.x, y: $0.midY - origin.y) }
                ?? CGPoint(x: proxy.size.width / 2, y: proxy.size.height / 2)
            ZStack {
                Color.ppNight950
                    .opacity(shown)
                ZStack {
                    Circle()
                        .stroke(Color.ppMist400.opacity(0.7), lineWidth: 2.5)
                        .frame(width: 60 * ring(outer), height: 60 * ring(outer))
                        .opacity(outer)
                    Circle()
                        .stroke(Color.ppMist300, lineWidth: 2.5)
                        .frame(width: 36 * ring(inner), height: 36 * ring(inner))
                        .opacity(inner)
                    Circle()
                        .fill(Color.ppLime)
                        .frame(width: 16, height: 16)
                        .scaleEffect(dot)
                    Circle()
                        .fill(Color.ppCyan)
                        .frame(width: 13, height: 13)
                        .scaleEffect(friend)
                        .offset(x: 30 * sin(.pi / 4), y: -30 * cos(.pi / 4))
                        .opacity(landed ? 0 : 1)
                }
                .scaleEffect(landed || reduceMotion ? 1 : Self.scale)
                .opacity(shown)
                .position(center)
            }
        }
        .ignoresSafeArea()
        .contentShape(.rect)
        .onTapGesture { if !landed { skipped = true } }
        .accessibilityHidden(true)
        .task(id: skipped) {
            if reduceMotion {
                (dot, inner, outer) = (1, 1, 1)
                await fade(after: 0.25, duration: 0.3)
            } else if skipped {
                await land(duration: 0.2)
                await fade(after: 0, duration: 0.15)
            } else {
                await play()
            }
        }
    }

    /// Undele cresc de la 55 % la mărimea lor.
    private func ring(_ progress: Double) -> Double {
        0.55 + 0.45 * progress
    }

    private func play() async {
        let start = ContinuousClock.now
        func at(_ seconds: Double) async -> Bool {
            try? await Task.sleep(until: start + .seconds(seconds))
            return !Task.isCancelled
        }
        guard await at(0.10) else { return }
        withAnimation(.spring(duration: 0.32, bounce: 0.35)) { dot = 1 }
        guard await at(0.30) else { return }
        withAnimation(Self.ease) { inner = 1 }
        guard await at(0.42) else { return }
        withAnimation(Self.ease) { outer = 1 }
        guard await at(0.70) else { return }
        withAnimation(.spring(duration: 0.3, bounce: 0.4)) { friend = 1 }
        guard await at(1.05) else { return }
        await land(duration: 0.3)
        await fade(after: 0, duration: 0.25)
    }

    /// Emblema se strânge pe loc la mărimea de acasă, cu fundalul încă opac: nu se văd niciodată două embleme.
    private func land(duration: Double) async {
        await withCheckedContinuation { continuation in
            withAnimation(.timingCurve(0.65, 0, 0.35, 1, duration: duration)) {
                (dot, inner, outer, friend) = (1, 1, 1, 1)
                landed = true
            } completion: {
                continuation.resume()
            }
        }
    }

    private func fade(after delay: Double, duration: Double) async {
        try? await Task.sleep(for: .seconds(delay))
        guard !Task.isCancelled else { return }
        withAnimation(.easeOut(duration: duration)) {
            handOff = true
        } completion: {
            onFinish()
        }
    }
}

#Preview {
    Text("Acasă")
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .overlay { LaunchAnimation(target: nil) {} }
}
