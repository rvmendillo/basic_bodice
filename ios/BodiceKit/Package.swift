// swift-tools-version:6.2
// BodiceKit: the drafting engine of the native app, ported from js/calc.js and js/skirt.js, in pure Swift (Foundation
// only). NotesKit: the class notes vault (story 9.2), with CryptoKit (Apple platforms).
import PackageDescription

let package = Package(
    name: "BodiceKit",
    platforms: [.iOS(.v26), .macOS(.v15)],
    products: [
        .library(name: "BodiceKit", targets: ["BodiceKit"]),
        .library(name: "NotesKit", targets: ["NotesKit"]),
    ],
    targets: [
        .target(name: "BodiceKit"),
        .target(name: "NotesKit"),
        .testTarget(name: "BodiceKitTests", dependencies: ["BodiceKit"], resources: [.copy("Golden")]),
        .testTarget(name: "NotesKitTests", dependencies: ["NotesKit"], resources: [.copy("Vault")]),
    ]
)
