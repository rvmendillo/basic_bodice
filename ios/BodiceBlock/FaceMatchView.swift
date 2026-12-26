// Match my face (story 9.7), as the web's sheet: the status, the photo with the face points found (green) and the
// matched face (orange), the verdict and numbers, the face geometry check, the hints and limits, "Wear my face from the
// photo", "Use this face, hairstyle and colours" (not for a Poor match) and "Try another photo". Closing it lets the
// photo go.
import SwiftUI
import FaceKit

@MainActor @Observable
final class FaceSession {
    var status = ""
    var busy = false
    var wear = true
    private(set) var outcome: MatchOutcome?
    /// Counts the sheet's closings: a match still running when it closed is dropped, never kept.
    @ObservationIgnored private(set) var generation = 0

    func match(_ image: UIImage, files: PersonFiles, measurements: [String: Double], look: Look) async {
        guard !busy else { return } // one photo at a time
        busy = true
        let mine = generation
        defer { if generation == mine { busy = false } }
        outcome = nil
        status = "Finding your face and hair…"
        guard let cg = image.upright(maxSide: 1920) else { status = "Your face could not be matched: the photo could not be read."; return }
        do {
            let o = try await FaceMatching.run(photo: SendableImage(cg: cg), files: files, measurements: measurements, look: look)
            guard generation == mine else { return } // the sheet closed meanwhile: the photo is let go
            outcome = o
            status = "Matched on this phone. Nothing was uploaded."
        } catch let refused as MatchRefused {
            if generation == mine { status = refused.message }
        } catch {
            if generation == mine { status = "Your face could not be matched: \(error.localizedDescription)" }
        }
    }

    /// Match a TrueDepth scan (story 9.8): its frames are let go once matched.
    func matchScan(_ frames: [ScanFrame], files: PersonFiles, measurements: [String: Double], look: Look) async {
        guard !busy else { return }
        busy = true
        let mine = generation
        defer { if generation == mine { busy = false } }
        outcome = nil
        status = "Reading your scan…"
        do {
            let o = try await FaceMatching.runScan(frames: frames, files: files, measurements: measurements, look: look)
            guard generation == mine else { return }
            outcome = o
            status = "Scanned on this iPhone. Nothing was uploaded."
        } catch let refused as MatchRefused {
            if generation == mine { status = refused.message }
        } catch {
            if generation == mine { status = "Your scan could not be matched: \(error.localizedDescription)" }
        }
    }

    /// The sheet closed: the photo's match and pixels are let go, and a match still running is dropped.
    func clear() { generation += 1; outcome = nil; status = ""; busy = false }
}

struct FaceMatchView: View {
    @Environment(\.dismiss) private var dismiss
    @Bindable var session: FaceSession
    let use: (MatchOutcome, Bool) -> Void
    let again: () -> Void

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    Text(session.status).accessibilityIdentifier("face-status")
                    if session.busy { ProgressView().frame(maxWidth: .infinity) }
                    if let o = session.outcome {
                        if let cg = o.overlay.cgImage {
                            Image(uiImage: UIImage(cgImage: cg)).resizable().scaledToFit().frame(maxHeight: 360)
                                .accessibilityLabel("Your photo with the face points found (green) and the matched face (orange)")
                        }
                        Text("\(o.verdict) match").font(.title2.bold())
                            .foregroundStyle(o.verdict == "Good" ? Color.green : o.verdict == "Fair" ? Color.orange : Color.red)
                            .accessibilityIdentifier("face-verdict")
                        ForEach(o.numbers, id: \.self) { Text($0).font(.subheadline) }
                        Text("Face geometry check").font(.headline)
                        ForEach(o.checks, id: \.id) { c in
                            Text("\(c.ok ? "✓" : "✗") \(c.label): \(c.detail)").font(.subheadline)
                                .foregroundStyle(c.ok ? Color.green : Color.red).accessibilityIdentifier("face-check-\(c.id)")
                        }
                        Text(o.hints).font(.footnote).foregroundStyle(.secondary)
                        if FaceScanner.isSupported && !o.numbers.contains(where: { $0.hasPrefix("Scan:") }) {
                            Text("A photo gives the face's outline, not its depth: for the closest face shape, use Scan with the Face ID camera.")
                                .font(.footnote).foregroundStyle(.secondary).accessibilityIdentifier("face-shape-note")
                        }
                        Toggle("Wear my face from the photo (kept encrypted on this phone only)", isOn: $session.wear)
                        Button("Use this face, hairstyle and colours") { use(o, session.wear) }
                            .buttonStyle(.borderedProminent).disabled(!o.canUse).accessibilityIdentifier("face-use")
                    }
                    Button("Try another photo") { again() }.buttonStyle(.bordered).disabled(session.busy)
                }
                .padding()
            }
            .navigationTitle("Match my face")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
        .onDisappear { session.clear() }
    }
}
