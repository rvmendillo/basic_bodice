// Face controls (story 10.5): the 52 ARKit face shapes made in Blender (assets/arkit.bin), as sliders, and the face copied
// live from the Face ID camera (ARKit's own 52 shape weights). Nothing is recorded: ARKit's weights drive the person and
// are let go; no camera image is read here.
import SwiftUI
import ARKit
import FaceKit

/// The face copied live: ARKit face tracking with no view, its shape weights a few times a second.
@MainActor @Observable
final class LiveFace: NSObject, @preconcurrency ARSessionDelegate {
    private(set) var on = false
    private(set) var weights: [String: Double] = [:]
    private(set) var problem: String?
    @ObservationIgnored private var session: ARSession?
    @ObservationIgnored private var last = Date.distantPast

    static var isSupported: Bool { ARFaceTrackingConfiguration.isSupported }

    func start() async {
        problem = nil
        guard await FaceScanner.cameraAllowed() else {
            problem = "Camera access is off for this app: turn it on in Settings › Apps, this app, Camera."
            return
        }
        let s = ARSession()
        s.delegate = self
        s.run(ARFaceTrackingConfiguration(), options: [.resetTracking, .removeExistingAnchors])
        session = s; on = true
    }

    func stop() {
        session?.pause(); session = nil
        on = false; weights = [:]
    }

    func session(_ session: ARSession, didUpdate anchors: [ARAnchor]) {
        guard Date().timeIntervalSince(last) > 0.1, let face = anchors.compactMap({ $0 as? ARFaceAnchor }).first else { return }
        last = Date()
        var w: [String: Double] = [:]
        for (k, v) in face.blendShapes { w[arkitName(k.rawValue)] = v.doubleValue }
        weights = w
    }
    func session(_ session: ARSession, didFailWithError error: any Error) {
        problem = "The camera stopped (\(error.localizedDescription))."; stop()
    }
}

/// The 52 sliders, grouped as on the web.
struct FaceControlsView: View {
    @Binding var shapes: [String: Double]
    @Environment(\.dismiss) private var dismiss
    private let groups: [(String, String)] = [("Eyes", "eye"), ("Brows", "brow"), ("Jaw", "jaw"), ("Mouth", "mouth"), ("Cheeks and nose", "")]

    var body: some View {
        NavigationStack {
            Form {
                ForEach(groups, id: \.0) { g in
                    Section(g.0) {
                        ForEach(names(g.1), id: \.self) { k in
                            VStack(alignment: .leading) {
                                Text(label(k)).font(.subheadline)
                                Slider(value: Binding(get: { shapes[k] ?? 0 }, set: { shapes[k] = $0 > 0.001 ? (($0 * 20).rounded() / 20) : nil }), in: 0...1)
                                    .accessibilityLabel(label(k)).accessibilityIdentifier("shape-\(k)")
                            }
                        }
                    }
                }
                Button("Reset the face", role: .destructive) { shapes = [:] }.accessibilityIdentifier("shapes-reset")
            }
            .navigationTitle("Face controls")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }

    private func names(_ prefix: String) -> [String] {
        prefix.isEmpty ? ARKIT.filter { $0.hasPrefix("cheek") || $0.hasPrefix("nose") || $0.hasPrefix("tongue") } : ARKIT.filter { $0.hasPrefix(prefix) }
    }
    private func label(_ k: String) -> String {
        let spaced = k.reduce(into: "") { s, c in if c.isUppercase { s += " " }; s.append(c) }.lowercased()
        return spaced.prefix(1).uppercased() + spaced.dropFirst()
    }
}
