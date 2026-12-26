// The scan screen (story 9.8): the Face ID camera's view, a guide, and the three views ticked off as they are kept.
// Nothing is recorded: the kept frames are handed to the match and let go.
import SwiftUI
import RealityKit
import ARKit

struct FaceScanView: View {
    let done: ([ScanFrame]) -> Void
    @State private var scanner = FaceScanner()

    var body: some View {
        ZStack {
            ScanCamera(scanner: scanner).ignoresSafeArea()
            VStack(spacing: 12) {
                Spacer()
                if let yaw = scanner.yaw, scanner.front != nil, !scanner.done {
                    Image(systemName: scanner.left == nil && (scanner.right != nil || yaw <= 0) ? "arrow.left.circle.fill" : "arrow.right.circle.fill")
                        .font(.system(size: 44)).foregroundStyle(.white).shadow(radius: 4).accessibilityHidden(true)
                }
                Text(scanner.message).font(.title3.weight(.semibold)).multilineTextAlignment(.center)
                    .padding().background(.thinMaterial, in: .rect(cornerRadius: 14)).accessibilityIdentifier("scan-message")
                HStack(spacing: 18) {
                    tick("Front", scanner.front != nil); tick("One side", scanner.left != nil || scanner.right != nil); tick("Both sides", scanner.left != nil && scanner.right != nil)
                }
                .padding(10).background(.thinMaterial, in: .capsule)
                HStack {
                    if scanner.failed { Button("Try again") { Task { await scanner.start() } }.buttonStyle(.borderedProminent) }
                    Button("Cancel") { scanner.stop(); _ = scanner.take(); done([]) }.buttonStyle(.bordered)
                }
                .padding(.bottom, 24)
            }
            .padding()
        }
        .onChange(of: scanner.done) { _, finished in
            if finished { scanner.stop(); done(scanner.take()) }
        }
        .onDisappear { scanner.stop() }
    }

    private func tick(_ label: String, _ on: Bool) -> some View {
        Label(label, systemImage: on ? "checkmark.circle.fill" : "circle").foregroundStyle(on ? Color.green : Color.secondary)
    }
}

struct ScanCamera: UIViewRepresentable {
    let scanner: FaceScanner
    func makeUIView(context: Context) -> ARView {
        let view = ScanARView(frame: .zero, cameraMode: .ar, automaticallyConfigureSession: false)
        scanner.attach(view)
        view.onWindow = { [scanner] in Task { await scanner.start() } }
        return view
    }
    func updateUIView(_ view: ARView, context: Context) {}
    static func dismantleUIView(_ view: ARView, coordinator: ()) { view.session.pause() }
}

/// The scan's camera view: the session starts once the view is in a window (a session run before that can stay black).
final class ScanARView: ARView {
    var onWindow: (() -> Void)?
    override func didMoveToWindow() {
        super.didMoveToWindow()
        if window != nil, let start = onWindow { onWindow = nil; start() }
    }
}
