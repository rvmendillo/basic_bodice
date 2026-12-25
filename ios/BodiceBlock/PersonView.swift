// The 3D tab (story 9.7): the person shaped to the measurements and the look, wearing the matched face if one is kept;
// Front, Side, Back and Face; Customize; Match my face. Portrait: the view above the controls; landscape: beside them.
import SwiftUI
import FaceKit

struct PersonView: View {
    @Environment(DraftModel.self) private var model
    @Environment(PersonModel.self) private var person
    @State private var side = "front"
    /// The person made last, and the client it was made for: another client never sees it.
    @State private var made: (client: String, scene: PersonScene)?
    private var scene: PersonScene? { made?.client == model.current ? made?.scene : nil }
    @State private var session = FaceSession()
    @State private var matching = false
    @State private var problem: String?

    @State private var builds = 0

    /// What the person depends on: rebuilt when any of it changes.
    struct SceneKey: Equatable { let client: String; let version: Int; let look: Look; let measurements: [String: Double] }
    private var sceneKey: SceneKey { SceneKey(client: model.current, version: person.version, look: model.look, measurements: model.bodyMeasurements) }

    var body: some View {
        GeometryReader { geo in
            let wide = geo.size.width > geo.size.height
            let layout = wide ? AnyLayout(HStackLayout(spacing: 0)) : AnyLayout(VStackLayout(spacing: 0))
            layout {
                ZStack {
                    PersonStage(scene: scene, side: side)
                    if let message = person.loadError ?? problem { Text(message).padding().background(.thinMaterial, in: .rect(cornerRadius: 12)).padding() }
                    else if scene == nil { ProgressView("Making the person…") }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .accessibilityIdentifier("person-stage")
                ScrollView {
                    VStack(alignment: .leading, spacing: 14) {
                        Picker("Turn to", selection: $side) {
                            Text("Front").tag("front"); Text("Side").tag("side"); Text("Back").tag("back"); Text("Face").tag("face")
                        }
                        .pickerStyle(.segmented).accessibilityIdentifier("turn-to")
                        LookView(onMatch: { matching = true }, onScan: startScan)
                        Text("The body is shaped to your bust, waist, hip and back waist length. Drag to turn, pinch to zoom. Head and shoulders: the garment on the person comes in a later version.")
                            .font(.footnote).foregroundStyle(.secondary)
                        Text("3D person: Anny (NAVER LABS Europe, Apache-2.0); eyes, brows, lashes, hair and skins from MakeHuman (CC0); face points by MediaPipe (Google, Apache-2.0).")
                            .font(.caption2).foregroundStyle(.secondary)
                    }
                    .padding()
                }
                .frame(width: wide ? min(400, geo.size.width * 0.45) : nil)
                .frame(maxHeight: wide ? .infinity : geo.size.height * 0.5)
            }
        }
        .navigationTitle("3D")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: model.current) { await person.load(model.current) }
        .task(id: sceneKey) { await rebuild() }
        .sheet(isPresented: $matching, onDismiss: { session.clear() }) {
            FaceMatchView(session: session, use: use, photo: start)
        }
        #if DEBUG
        .task { await uiTestFace() }
        #endif
    }

    private func rebuild() async {
        guard let files = person.files else { return }
        builds += 1
        // a client chosen a moment ago: no face until theirs is opened
        let client = model.current, face = person.client == client ? person.face : nil
        let measurements = model.bodyMeasurements, look = model.look, faceId = person.version, id = builds
        let next = await Task.detached(priority: .userInitiated) { PersonScene.make(files, measurements: measurements, look: look, face: face, faceId: faceId, id: id) }.value
        if id == builds { made = (client, next) } // a newer change was made meanwhile: its scene comes next
    }

    private func start(_ image: UIImage) {
        ready { files, measurements, look in await session.match(image, files: files, measurements: measurements, look: look) }
    }

    private func startScan(_ frames: [ScanFrame]) {
        ready { files, measurements, look in await session.matchScan(frames, files: files, measurements: measurements, look: look) }
    }

    /// Open the sheet, and match in it: or say there why not (behind it, nobody would see).
    private func ready(_ match: @escaping @MainActor (PersonFiles, [String: Double], Look) async -> Void) {
        problem = nil
        matching = true
        guard let files = person.files else { session.refuse(person.loadError ?? "The 3D person is still loading: try again in a moment."); return }
        let measurements = model.bodyMeasurements, look = model.look
        Task { await match(files, measurements, look) }
    }

    /// Use this face: an older face never stays on with a new match; the face is kept only if worn.
    private func use(_ o: MatchOutcome, _ wear: Bool) {
        person.forget()
        problem = nil
        if wear {
            do { try person.keep(layer: o.layer, exact: o.exact, weights: o.look.face) } catch { problem = "Your face could not be kept on this phone: \(error.localizedDescription)" }
        }
        model.setLook(o.look)
        matching = false
        side = "face"
    }

    #if DEBUG
    /// UI tests: match the face rendered from the avatar at UITEST_FACE (CI makes it with the web's own code).
    private func uiTestFace() async {
        guard let path = ProcessInfo.processInfo.environment["UITEST_FACE"], let image = UIImage(contentsOfFile: path) else { return }
        while person.files == nil && person.loadError == nil { try? await Task.sleep(for: .milliseconds(200)) }
        start(image)
    }
    #endif
}
