import SwiftUI

@main
struct PingPackApp: App {
    @AppStorage("demoNode") private var node = DemoNode.a
    @State private var showLaunch = true

    var body: some Scene {
        WindowGroup {
            HomeScreen(node: $node)
                .id(node)
                .preferredColorScheme(.dark)
                .tint(Color.ppPaper)
                .overlayPreferenceValue(YouMarkFrame.self) { frame in
                    if showLaunch {
                        LaunchAnimation(target: frame) { showLaunch = false }
                    }
                }
        }
    }
}
