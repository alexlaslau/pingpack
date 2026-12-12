import SwiftUI

struct SOSButton: View {
    private static let holdDuration = 2.0

    let send: () async -> Void
    @State private var progress = 0.0
    @State private var sentCount = 0
    @State private var showingSent = false

    var body: some View {
        // Umplerea roșie trece peste etichetă și o întoarce în negru, ca să rămână lizibilă cât ții apăsat.
        label(sos: .ppSOS, hint: .ppMist300)
            .frame(maxWidth: .infinity, minHeight: 56)
            .background(Color.ppNight800)
            .overlay {
                label(sos: .ppNight950, hint: .ppNight950)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(Color.ppSOS)
                    .mask(alignment: .leading) {
                        GeometryReader { proxy in
                            Rectangle().frame(width: proxy.size.width * progress)
                        }
                    }
            }
            .clipShape(.capsule)
            .overlay(Capsule().strokeBorder(Color.ppSOS.opacity(0.7), lineWidth: 2))
            .onLongPressGesture(minimumDuration: Self.holdDuration) {
                sendSOS()
            } onPressingChanged: { pressing in
                withAnimation(pressing ? .linear(duration: Self.holdDuration) : .easeOut(duration: 0.2)) {
                    progress = pressing ? 1 : 0
                }
            }
            .sensoryFeedback(.impact(weight: .heavy), trigger: sentCount)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("SOS")
            .accessibilityHint("Trimite o alertă tuturor din apropiere și organizatorului.")
            .accessibilityAddTraits(.isButton)
            .accessibilityAction { sendSOS() }
            .fullScreenCover(isPresented: $showingSent) { SOSSent() }
    }

    private func label(sos: Color, hint: Color) -> some View {
        let title = Text("SOS")
            .font(.display(18, .heavy, relativeTo: .headline))
            .foregroundStyle(sos)
        // La text foarte mare rămâne doar „SOS”; indiciul e oricum în VoiceOver.
        return ViewThatFits(in: .horizontal) {
            HStack(spacing: 10) {
                title
                // Lățimea rămâne a textului lung și schimbarea e instantanee, ca stratul roșu să stea fix peste cel de jos.
                Text("ține apăsat 2 s")
                    .hidden()
                    .overlay(alignment: .leading) {
                        Text(progress > 0 ? "ține apăsat…" : "ține apăsat 2 s")
                            .transaction { $0.animation = nil }
                    }
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(hint)
            }
            title
        }
        .padding(.horizontal, Brand.Space.xl)
    }

    private func sendSOS() {
        sentCount += 1
        showingSent = true
        Task { await send() }
    }
}

/// Confirmarea după ce SOS-ul a plecat. Fără promisiuni pe care rețeaua nu le poate ține: nu știm cine l-a primit.
private struct SOSSent: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: Brand.Space.s) {
                Text("SOS trimis")
                    .font(.display(28, relativeTo: .largeTitle))
                Text("Pleacă din telefon în telefon spre staff și spre gașca ta.")
                    .font(.headline)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .foregroundStyle(Color.ppNight950)
            .padding(Brand.Space.xl)
            .padding(.top, Brand.Space.huge)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.ppSOS, in: UnevenRoundedRectangle(bottomLeadingRadius: 32, bottomTrailingRadius: 32))
            VStack(alignment: .leading, spacing: Brand.Space.m) {
                Label("**Rămâi unde ești,** dacă poți.", systemImage: "mappin.and.ellipse")
                Label("**Ține aplicația deschisă.** Poziția ta pleacă mai departe la fiecare jumătate de secundă.", systemImage: "iphone")
            }
            .font(.subheadline)
            .foregroundStyle(Color.ppMist300)
            .padding(Brand.Space.xl)
            Spacer()
            Button("Închide") { dismiss() }
                .buttonStyle(.quiet)
                .padding(.horizontal, 20)
                .padding(.bottom, Brand.Space.s)
        }
        .background(Color.ppNight950)
        .ignoresSafeArea(edges: .top)
    }
}
