import SwiftUI

struct ServerStatusView: View {
    let server: DashboardServer

    var body: some View {
        Section("Dashboard") {
            LabeledContent("Server WebSocket", value: statusText)
            LabeledContent("Clienți conectați", value: "\(server.clientCount)")
        }
    }

    private var statusText: String {
        switch server.status {
        case .starting: "pornește…"
        case .listening: "ascultă pe localhost:\(server.port.rawValue)"
        case .failed(let error): "eroare: \(error.localizedDescription)"
        }
    }
}
