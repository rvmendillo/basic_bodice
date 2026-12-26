// The 3D tab (story 9.7): the person shaped to the measurements and the look, wearing the matched face if one is kept;
// Front, Side, Back and Face; Customize; Match my face. Portrait: the view above the controls; landscape: beside them.
import SwiftUI
import PhotosUI
import FaceKit

struct PersonView: View {
    @Environment(DraftModel.self) private var model
    @Environment(PersonModel.self) private var person
    @State private var side = "front"
    @State private var scene: PersonScene?
    @State private var session = FaceSession()
    @State private var matching = false
    @State private var picker = false
    @State private var problem: String?
    @State private var expression = "neutral"
    /// The face's ARKit shape weights: the expression's, or the face controls' (story 10.5).
    @State private var shapes: [String: Double] = [:]
    @State private var controls = false
    @State private var liveFace = LiveFace()

    @State private var builds = 0
    /// The matched photo's own expression (story 10.9), if a face was matched with one.
    private var photoExpression: [String: Double]? { person.face?.extras?.expression }

    /// What the person depends on: rebuilt when any of it changes.
    struct SceneKey: Equatable { let version: Int; let look: Look; let measurements: [String: Double]; let shapes: [String: Double]; let live: Bool; let photo: Bool }
    private var sceneKey: SceneKey { SceneKey(version: person.version, look: model.look, measurements: model.bodyMeasurements, shapes: shapes, live: liveFace.on, photo: expression == "photo") }

    var body: some View {
        GeometryReader { geo in
            let wide = geo.size.width > geo.size.height
            let layout = wide ? AnyLayout(HStackLayout(spacing: 0)) : AnyLayout(VStackLayout(spacing: 0))
            layout {
                ZStack {
                    PersonStage(scene: scene, side: side, live: liveFace.on ? liveFace.weights : nil, shapes: person.files?.shapes ?? [])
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
                        HStack {
                            Picker("Expression", selection: $expression) {
                                ForEach(EXPRESSIONS, id: \.id) { Text($0.name).tag($0.id) }
                                if photoExpression != nil { Text("As in the photo").tag("photo") }
                                Text("Custom").tag("custom")
                            }
                            .pickerStyle(.menu).accessibilityIdentifier("expression")
                            .onChange(of: expression) { _, id in
                                if id == "photo", let x = photoExpression { shapes = x }
                                else if let e = EXPRESSIONS.first(where: { $0.id == id }) { shapes = e.weights }
                            }
                            Button("Face controls") { controls = true }.buttonStyle(.bordered).accessibilityIdentifier("face-controls")
                        }
                        if LiveFace.isSupported {
                            Toggle("Copy my face live (Face ID camera)", isOn: Binding(get: { liveFace.on }, set: { on in
                                if on { Task { await liveFace.start() } } else { liveFace.stop() }
                            }))
                            .accessibilityIdentifier("face-live")
                            if let p = liveFace.problem { Text(p).font(.footnote).foregroundStyle(.red) }
                        }
                        LookView(onPhoto: start, onPicked: read, onScan: startScan)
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
        .task { await person.load() }
        .task(id: sceneKey) { await rebuild() }
        .sheet(isPresented: $controls, onDismiss: {
            expression = EXPRESSIONS.first(where: { $0.weights == shapes })?.id ?? "custom"
        }) { FaceControlsView(shapes: $shapes) }
        .onDisappear { liveFace.stop() }
        .sheet(isPresented: $matching) {
            FaceMatchView(session: session, use: use, again: { matching = false; picker = true })
        }
        .photosPicker(isPresented: $picker, selection: Binding(get: { nil }, set: { item in
            guard let item else { return }
            read(item)
        }), matching: .images)
        #if DEBUG
        .task { await uiTestFace() }
        #endif
    }

    private func rebuild() async {
        guard let files = person.files else { return }
        builds += 1
        let measurements = model.bodyMeasurements, look = model.look, face = person.face, id = builds, shown = shapes, refine = !liveFace.on, photo = expression == "photo"
        let made = await Task.detached(priority: .userInitiated) { PersonScene.make(files, measurements: measurements, look: look, face: face, id: id, shapes: shown, refine: refine, photo: photo) }.value
        if id == builds { scene = made } // a newer change was made meanwhile: its scene comes next
    }

    /// A library photo: the sheet opens at once and says if the photo cannot be read (an iCloud photo not on the
    /// phone, a format iOS cannot open), instead of nothing happening.
    private func read(_ item: PhotosPickerItem) {
        read { try await item.loadTransferable(type: Data.self) }
    }

    /// The photo's bytes loaded, then matched; any failure is said in the sheet. The sheet opens once the photo
    /// picker has gone (a sheet asked for while another closes can be dropped), and a sheet closed meanwhile stays
    /// closed.
    private func read(_ load: @escaping @MainActor () async throws -> Data?) {
        problem = nil
        if session.busy { session.status = "A match is already running: wait for it, or close this and try again."; matching = true; return }
        let mine = session.generation
        session.status = "Reading your photo…"
        Task {
            try? await Task.sleep(for: .milliseconds(450))
            guard session.generation == mine else { return }
            matching = true
            do {
                guard let data = try await load() else { throw CocoaError(.fileReadNoSuchFile) }
                guard let image = UIImage(data: data) else { throw CocoaError(.fileReadCorruptFile) }
                guard session.generation == mine else { return }
                start(image)
            } catch {
                if session.generation == mine {
                    session.status = "This photo could not be read (\(error.localizedDescription)). Try another photo, or save it to this iPhone first."
                }
            }
        }
    }

    private func start(_ image: UIImage) {
        guard let files = person.files else {
            let why = person.loadError ?? "The 3D person is still loading: try again in a moment."
            problem = why; session.status = why; matching = true
            return
        }
        matching = true
        let measurements = model.bodyMeasurements, look = model.look
        Task { await session.match(image, files: files, measurements: measurements, look: look) }
    }

    private func startScan(_ frames: [ScanFrame]) {
        guard let files = person.files else {
            let why = person.loadError ?? "The 3D person is still loading: try again in a moment."
            problem = why; session.status = why; matching = true
            return
        }
        matching = true
        let measurements = model.bodyMeasurements, look = model.look
        Task { await session.matchScan(frames, files: files, measurements: measurements, look: look) }
    }

    /// Use this face: an older face never stays on with a new match; the face is kept only if worn.
    private func use(_ o: MatchOutcome, _ wear: Bool) {
        person.forget()
        if wear {
            do { try person.keep(layer: o.layer, exact: o.exact, extras: o.extras) } catch { problem = "Your face could not be kept on this phone: \(error.localizedDescription)" }
        }
        model.setLook(o.look)
        matching = false
        side = "face"
    }

    #if DEBUG
    /// UI tests: match the face rendered from the avatar at UITEST_FACE (CI makes it with the web's own code).
    private func uiTestFace() async {
        if ProcessInfo.processInfo.environment["UITEST_BAD_PHOTO"] != nil { // the library path with a photo that cannot be read
            while person.files == nil && person.loadError == nil { try? await Task.sleep(for: .milliseconds(200)) }
            read { Data([0, 1, 2, 3]) }
            return
        }
        guard let path = ProcessInfo.processInfo.environment["UITEST_FACE"], let image = UIImage(contentsOfFile: path) else { return }
        while person.files == nil && person.loadError == nil { try? await Task.sleep(for: .milliseconds(200)) }
        start(image)
    }
    #endif
}
