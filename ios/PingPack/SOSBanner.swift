import PingPackKit
import SwiftUI

struct SOSBanner: View {
    let alerts: [Message]
    let book: FriendBook
    @State private var dismissedCount = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let alert = alerts.count > dismissedCount ? alerts.last : nil
        Group {
            if let alert {
                VStack(alignment: .leading, spacing: 6) {
                    Text("SOS de la \(book.name(of: alert.origin))")
                        .font(.display(20, relativeTo: .title2))
                    // traseul real prin rețea; ultimul din `path` suntem noi
                    Text(alert.path.enumerated().map { $0.offset == alert.path.count - 1 ? "tu" : book.name(of: $0.element) }.joined(separator: " → "))
                        .font(.mono(15, relativeTo: .subheadline))
                    Text("Atinge ca să închizi")
                        .font(.footnote.weight(.medium))
                        .opacity(0.75)
                }
                .foregroundStyle(Color.ppNight950)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(Brand.Space.l)
                .background(Color.ppSOS, in: .rect(cornerRadius: Brand.Radius.panel))
                .padding(.horizontal, Brand.Space.m)
                .onTapGesture { dismissedCount = alerts.count }
                .accessibilityElement(children: .combine)
                .accessibilityAddTraits(.isButton)
                .transition(reduceMotion ? .opacity : .move(edge: .top).combined(with: .opacity))
            }
        }
        .animation(Brand.Motion.sheet, value: alert?.messageID)
    }
}
