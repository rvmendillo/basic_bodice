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
                Text(scanner.message).font(.title3.weight(.semibold)).multilineTextAlignment(.center)
                    .padding().background(.thinMaterial, in: .rect(cornerRadius: 14)).accessibilityIdentifier("scan-message")
                HStack(spacing: 18) {
                    tick("Front", scanner.front != nil); tick("One side", scanner.left != nil || scanner.right != nil); tick("Both sides", scanner.left != nil && scanner.right != nil)
                }
                .padding(10).background(.thinMaterial, in: .capsule)
                Button("Cancel") { scanner.stop(); _ = scanner.take(); done([]) }.buttonStyle(.bordered).padding(.bottom, 24)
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
        let view = ARView(frame: .zero, cameraMode: .ar, automaticallyConfigureSession: false)
        scanner.start(view)
        return view
    }
    func updateUIView(_ view: ARView, context: Context) {}
    static func dismantleUIView(_ view: ARView, coordinator: ()) { view.session.pause() }
}
