import PingPackKit
import SwiftUI

struct DeliveriesList: View {
    let deliveries: [Message]

    var body: some View {
        Section("Ultimele mesaje livrate") {
            if deliveries.isEmpty {
                Text("niciun mesaj încă")
                    .foregroundStyle(.secondary)
            }
            ForEach(deliveries, id: \.messageID) { message in
                LabeledContent {
                    Text(message.path.joined(separator: " → "))
                } label: {
                    Text("\(message.kind.rawValue.uppercased()) de la \(message.origin)")
                        .foregroundStyle(message.kind == .sos ? .red : .primary)
                        .bold(message.kind == .sos)
                }
            }
        }
    }
}
