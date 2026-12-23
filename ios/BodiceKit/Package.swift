// swift-tools-version:6.2
// BodiceKit: the drafting engine of the native app, ported from js/calc.js and js/skirt.js, in pure Swift (Foundation
// only). NotesKit: the class notes vault (story 9.2), with CryptoKit (Apple platforms). FaceKit: the 3D person and the
// 1:1 face match (story 9.7), ported from js/avatar.js, js/look.js, js/facefit.js and js/facetex.js (Foundation only).
import PackageDescription

let package = Package(
    name: "BodiceKit",
    platforms: [.iOS(.v26), .macOS(.v15)],
    products: [
        .library(name: "BodiceKit", targets: ["BodiceKit"]),
        .library(name: "NotesKit", targets: ["NotesKit"]),
        .library(name: "FaceKit", targets: ["FaceKit"]),
    ],
    targets: [
        .target(name: "BodiceKit"),
        .target(name: "NotesKit"),
        .target(name: "FaceKit", dependencies: ["BodiceKit"]),
        .testTarget(name: "BodiceKitTests", dependencies: ["BodiceKit"], resources: [.copy("Golden")]),
        .testTarget(name: "NotesKitTests", dependencies: ["NotesKit"], resources: [.copy("Vault")]),
        .testTarget(name: "FaceKitTests", dependencies: ["FaceKit"], resources: [.copy("Golden")]),
    ]
)
