// swift-tools-version:6.2
// BodiceKit: the drafting engine of the native app, ported from js/calc.js and js/skirt.js.
// Pure Swift (Foundation only), so `swift test` runs on macOS and Linux.
import PackageDescription

let package = Package(
    name: "BodiceKit",
    platforms: [.iOS(.v26), .macOS(.v15)],
    products: [.library(name: "BodiceKit", targets: ["BodiceKit"])],
    targets: [
        .target(name: "BodiceKit"),
        .testTarget(name: "BodiceKitTests", dependencies: ["BodiceKit"], resources: [.copy("Golden")]),
    ]
)
