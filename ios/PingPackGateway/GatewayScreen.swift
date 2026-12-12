import SwiftUI

struct GatewayScreen: View {
    let gateway: Gateway

    var body: some View {
        Form {
            ServerStatusView(server: gateway.server)
            Section("Mesh") {
                LabeledContent("Vecini direcți", value: neighborsText)
            }
            Section("Harta trimisă la telefoane (la 1 s)") {
                if gateway.groupMap.points.isEmpty {
                    Text("Aștept pozițiile telefoanelor").foregroundStyle(.secondary)
                } else {
                    ForEach(gateway.groupMap.points, id: \.id) { point in
                        LabeledContent(point.id, value: "\(Int(point.x * gateway.groupMap.scale)) m est, \(Int(point.y * gateway.groupMap.scale)) m nord")
                    }
                }
            }
            DeliveriesList(deliveries: gateway.recentDeliveries)
        }
        .formStyle(.grouped)
        .frame(minWidth: 420, minHeight: 480)
    }

    private var neighborsText: String {
        gateway.mesh.neighbors.isEmpty ? "niciunul" : gateway.mesh.neighbors.sorted().joined(separator: ", ")
    }
}
