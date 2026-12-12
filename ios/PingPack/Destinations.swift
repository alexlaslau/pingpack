import SwiftUI

/// Locurile de pe harta oficială Nibiru spre care poți cere drumul.
enum Destination: String, CaseIterable, Identifiable, Hashable {
    case stageA, stageB, stageD, bar, wc, entrance, medical

    var id: Self { self }

    var name: String {
        switch self {
        case .stageA: "Scena A"
        case .stageB: "Scena B"
        case .stageD: "Scena D"
        case .bar: "Bar"
        case .wc: "WC"
        case .entrance: "Intrare"
        case .medical: "Punct medical"
        }
    }

    var symbol: String {
        switch self {
        case .stageA, .stageB, .stageD: "music.mic"
        case .bar: "wineglass"
        case .wc: "toilet"
        case .entrance: "door.left.hand.open"
        case .medical: "cross.case"
        }
    }
}

/// Meniul „Drum spre…”: alegi un loc din festival și primești săgeata spre el.
struct DestinationsSheet: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List(Destination.allCases) { destination in
                NavigationLink(value: destination) {
                    Label(destination.name, systemImage: destination.symbol)
                        .foregroundStyle(Color.ppPaper)
                }
                .listRowBackground(Color.ppNight800)
            }
            .scrollContentBackground(.hidden)
            .background(Color.ppNight950)
            .navigationTitle("Drum spre…")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(Color.ppNight950, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Gata") { dismiss() }
                }
            }
            .navigationDestination(for: Destination.self) { destination in
                DestinationArrow(destination: destination)
            }
        }
        .preferredColorScheme(.dark)
    }
}

/// Pentru demo: săgeata arată o direcție aleasă la întâmplare, nu drumul real.
private struct DestinationArrow: View {
    let destination: Destination

    @State private var degrees = Double.random(in: 0..<360)

    var body: some View {
        VStack(spacing: Brand.Space.xl) {
            Spacer()
            ZStack {
                Circle()
                    .stroke(Color.ppNight700, lineWidth: 1.5)
                Image(systemName: "location.north.fill")
                    .font(.system(size: 120))
                    .foregroundStyle(Color.ppLime)
                    .rotationEffect(.degrees(degrees))
            }
            .frame(width: 260, height: 260)
            .accessibilityElement()
            .accessibilityLabel("Săgeată spre \(destination.name)")
            Label(destination.name, systemImage: destination.symbol)
                .font(.display(22, relativeTo: .title2))
                .foregroundStyle(Color.ppPaper)
            Text("Urmează săgeata.")
                .font(.subheadline)
                .foregroundStyle(Color.ppMist300)
            Spacer()
        }
        .padding(.horizontal, 20)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.ppNight950)
        .navigationTitle(destination.name)
        .navigationBarTitleDisplayMode(.inline)
    }
}
