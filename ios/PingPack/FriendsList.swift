import PingPackKit
import SwiftUI

struct FriendsList: View {
    let book: FriendBook
    let lastSeen: [String: Message]
    let me: Coordinate
    let heading: Double?
    let ranging: NearbyRanging

    var body: some View {
        TimelineView(.periodic(from: .now, by: 0.5)) { context in
            List {
                ForEach(book.ids, id: \.self) { id in
                    FriendRow(name: book.name(of: id), color: book.color(of: id), message: lastSeen[id], fix: lastSeen[id].map { FriendFix(friend: $0, me: me, heading: heading, uwb: ranging.reading(for: id, at: context.date)) }, now: context.date)
                        .background { NavigationLink(value: id) { EmptyView() }.opacity(0) }
                        .listRowBackground(Color.clear)
                        .listRowSeparator(.hidden)
                        .listRowInsets(EdgeInsets(top: 4, leading: 20, bottom: 4, trailing: 20))
                }
                .onDelete { offsets in
                    offsets.map { book.ids[$0] }.forEach(book.remove)
                }
            }
            .listStyle(.plain)
            .scrollContentBackground(.hidden)
        }
    }
}

private struct FriendRow: View {
    let name: String
    let color: Color
    let message: Message?
    let fix: FriendFix?
    let now: Date

    var body: some View {
        let stale = message?.isStale(at: now) ?? true
        HStack(spacing: 12) {
            FriendAvatar(name: name, color: color, stale: stale)
            VStack(alignment: .leading, spacing: 2) {
                Text(name)
                    .font(.headline)
                    .foregroundStyle(Color.ppPaper)
                Text(detail(stale: stale))
                    .font(.footnote.weight(.medium))
                    .foregroundStyle(Color.ppMist300)
                    .monospacedDigit()
            }
            Spacer(minLength: 8)
            if let fix {
                distanceLabel(fix.text, size: 20, relativeTo: .title3)
                    .foregroundStyle(stale ? Color.ppMist400 : Color.ppPaper)
                    .contentTransition(.numericText())
            }
            if let rotation = fix?.rotation, !stale {
                FriendArrow(rotation: rotation)
                    .font(.title3)
                    .foregroundStyle(color)
            }
        }
        .frame(minHeight: 56)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }

    private func detail(stale: Bool) -> String {
        guard let message, let fix else { return "nu l-am văzut încă" }
        if stale { return "văzut \(message.age(at: now))" }
        return fix.source == .uwb ? "măsurat precis, de aproape" : "\(message.age(at: now)) · \(message.via)"
    }
}

struct FriendArrow: View {
    let rotation: Double
    @State private var angle = ContinuousAngle()

    var body: some View {
        Image(systemName: "location.north.fill")
            .rotationEffect(.degrees(angle.degrees))
            .onChange(of: rotation, initial: true) {
                withAnimation(.spring(response: 0.4, dampingFraction: 0.8)) {
                    angle.turn(toward: rotation)
                }
            }
            .accessibilityHidden(true)
    }
}

func distanceText(_ meters: Double) -> String {
    meters < 1000 ? "\(Int(meters)) m" : "\((meters / 1000).formatted(.number.precision(.fractionLength(1)))) km"
}

/// Distanța în mono, cu un spațiu îngust înaintea unității: spațiul din JetBrains Mono e cât o cifră.
func distanceLabel(_ text: String, size: CGFloat, unitScale: CGFloat = 1, relativeTo style: Font.TextStyle) -> Text {
    let parts = text.split(separator: " ", maxSplits: 1)
    guard parts.count == 2 else { return Text(text).font(.mono(size, relativeTo: style)) }
    return Text(parts[0]).font(.mono(size, relativeTo: style))
        + Text(" ").font(.system(size: size * 0.6))
        + Text(parts[1]).font(.mono(size * unitScale, relativeTo: style))
}

extension Message {
    var coordinate: Coordinate {
        Coordinate(latitude: latitude, longitude: longitude)
    }

    func age(at date: Date) -> String {
        let seconds = max(0, Int(date.timeIntervalSince1970) - timestamp)
        return seconds < 60 ? "acum \(seconds) s" : "acum \(seconds / 60) min"
    }

    /// Prin câte telefoane a trecut până la noi: `path` e [origine, …, noi].
    var via: String {
        switch path.count - 2 {
        case ...0: "direct"
        case 1: "prin 1 telefon"
        case let relays: "prin \(relays) telefoane"
        }
    }

    func isStale(at date: Date) -> Bool {
        Int(date.timeIntervalSince1970) - timestamp > 60
    }
}
