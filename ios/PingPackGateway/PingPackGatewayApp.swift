import SwiftUI

@main
struct PingPackGatewayApp: App {
    @State private var gateway = Gateway()

    var body: some Scene {
        Window("PingPack Gateway", id: "gateway") {
            GatewayScreen(gateway: gateway)
                .task { await gateway.run() }
        }
    }
}
