// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "PingPackKit",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [
        .library(name: "PingPackKit", targets: ["PingPackKit"])
    ],
    targets: [
        .target(name: "PingPackKit"),
        .testTarget(name: "PingPackKitTests", dependencies: ["PingPackKit"])
    ]
)
