import PingPackKit
import SwiftUI

struct FriendCompass: View {
    let id: String
    let name: String
    let color: Color
    let friend: Message?
    let me: Coordinate
    let heading: Double?
    let ranging: NearbyRanging
    let sendSOS: () async -> Void

    var body: some View {
        TimelineView(.periodic(from: .now, by: 0.5)) { context in
            VStack(spacing: Brand.Space.l) {
                if let friend {
                    let fix = FriendFix(friend: friend, me: me, heading: heading, uwb: ranging.reading(for: id, at: context.date))
                    let near = fix.source == .uwb && fix.meters < 10
                    CompassDial(name: name, color: color, rotation: fix.rotation, near: near)
                    VStack(spacing: 6) {
                        Text(direction(fix, near: near))
                            .font(.headline)
                            .foregroundStyle(Color.ppPaper)
                        distanceLabel(fix.text, size: 76, unitScale: 0.45, relativeTo: .largeTitle)
                            .foregroundStyle(Color.ppPaper)
                            .lineLimit(1)
                            .minimumScaleFactor(0.5)
                            .contentTransition(.numericText())
                            .animation(.smooth, value: fix.text)
                        Text(fix.source == .uwb ? "măsurat precis, de aproape" : "\(friend.age(at: context.date)) · \(friend.via)")
                            .font(.subheadline)
                            .foregroundStyle(Color.ppMist300)
                        Text(near ? "Ridică mâna și uită-te în jur." : "Ține telefonul drept, în fața ta.")
                            .font(.footnote)
                            .foregroundStyle(Color.ppMist400)
                            .padding(.top, Brand.Space.s)
                    }
                    .multilineTextAlignment(.center)
                } else {
                    ContentUnavailableView("Încă nu știm unde e \(name)", systemImage: "location.magnifyingglass", description: Text("Poziția apare când telefonul lui ajunge în rețea."))
                        .foregroundStyle(Color.ppMist300)
                }
                SOSButton(send: sendSOS)
            }
            .padding(.horizontal, 20)
            .padding(.bottom, Brand.Space.s)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.ppNight950)
        .onAppear { ranging.precise = true }
        .onDisappear { ranging.precise = false }
        .navigationTitle(name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(Color.ppNight950, for: .navigationBar)
        .toolbar {
            ToolbarItem(placement: .principal) {
                Text(name)
                    .font(.display(17, relativeTo: .headline))
                    .foregroundStyle(Color.ppPaper)
            }
            if let friend {
                // Pe iOS 26 bara pune fiecare element într-o capsulă de sticlă; eticheta de stare nu e buton.
                if #available(iOS 26, *) {
                    ToolbarItem(placement: .topBarTrailing) { viaChip(friend) }
                        .sharedBackgroundVisibility(.hidden)
                } else {
                    ToolbarItem(placement: .topBarTrailing) { viaChip(friend) }
                }
            }
        }
    }

    private func viaChip(_ friend: Message) -> some View {
        Text(friend.via)
            .font(.footnote.weight(.semibold))
            .foregroundStyle(Color.ppMist300)
            .padding(.horizontal, Brand.Space.m)
            .frame(minHeight: 28)
            .background(Color.ppNight800, in: .capsule)
            .overlay(Capsule().strokeBorder(Color.ppNight700))
    }

    private func direction(_ fix: FriendFix, near: Bool) -> String {
        if near { return "\(name) e lângă tine" }
        guard let rotation = fix.rotation.map(normalized) else { return "Fără busolă: urmează distanța" }
        if abs(rotation) < CompassDial.alignedWithin { return "Drept înainte" }
        return rotation > 0 ? "Întoarce-te spre dreapta" : "Întoarce-te spre stânga"
    }
}

/// Cercul cu prietenul pe el și săgeata spre el; reperul de sus se aprinde când îl ai în față.
private struct CompassDial: View {
    static let alignedWithin = 12.0

    let name: String
    let color: Color
    let rotation: Double?
    let near: Bool

    @State private var angle = ContinuousAngle()

    var body: some View {
        let aligned = rotation.map { abs(normalized($0)) < Self.alignedWithin } ?? false
        GeometryReader { proxy in
            let radius = min(proxy.size.width, proxy.size.height) / 2 - 24
            ZStack {
                Circle()
                    .stroke(near ? color.opacity(0.35) : Color.ppNight700, lineWidth: near ? 2 : 1.5)
                    .frame(width: radius * 2, height: radius * 2)
                if near {
                    Circle()
                        .stroke(color.opacity(0.35), lineWidth: 2)
                        .frame(width: radius * 0.9, height: radius * 0.9)
                    FriendAvatar(name: name, color: color, size: 72)
                        .transition(.scale.combined(with: .opacity))
                } else if rotation != nil {
                    Capsule()
                        .fill(aligned ? color : Color.ppNight600)
                        .frame(width: 4, height: 14)
                        .offset(y: -radius - 14)
                    ZStack {
                        Circle()
                            .fill(color)
                            .frame(width: 28, height: 28)
                            .offset(y: -radius)
                        Image(systemName: "location.north.fill")
                            .font(.system(size: radius * 0.8))
                            .foregroundStyle(color)
                    }
                    .rotationEffect(.degrees(angle.degrees))
                } else {
                    // Mesajul e sub cerc („Fără busolă: urmează distanța”); aici rămâne doar semnul.
                    Image(systemName: "location.slash")
                        .font(.system(size: radius * 0.35))
                        .foregroundStyle(Color.ppNight600)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .animation(Brand.Motion.land, value: near)
        }
        .onChange(of: rotation, initial: true) {
            guard let rotation else { return }
            withAnimation(.spring(response: 0.4, dampingFraction: 0.8)) {
                angle.turn(toward: rotation)
            }
        }
        .sensoryFeedback(.impact(weight: .light), trigger: aligned) { _, isAligned in isAligned }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Săgeata spre \(name)")
        .accessibilityValue(near ? "\(name) e lângă tine" : aligned ? "drept înainte" : rotation.map { normalized($0) > 0 ? "spre dreapta" : "spre stânga" } ?? "fără busolă")
    }
}
