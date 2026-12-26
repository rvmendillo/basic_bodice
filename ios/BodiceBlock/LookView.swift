// Customize the 3D person (story 9.7), as the web's look panel: body, hairstyle, and the colours of skin, hair and
// eyes (sRGB with alpha); Match my face from a photo or the camera; Delete face.
import SwiftUI
import PhotosUI
import FaceKit

struct LookView: View {
    @Environment(DraftModel.self) private var model
    @Environment(PersonModel.self) private var person
    /// A photo to match (from the library or the camera).
    let onPhoto: (UIImage) -> Void
    /// A photo picked from the library: read by the match sheet, which says what went wrong.
    let onPicked: (PhotosPickerItem) -> Void
    /// A TrueDepth scan to match (story 9.8).
    var onScan: ([ScanFrame]) -> Void = { _ in }
    @State private var scanning = false
    @State private var target = "skin"
    @State private var picked: PhotosPickerItem?
    @State private var camera = false

    private var look: Look { model.look }
    private func set(_ change: (inout Look) -> Void) { var l = model.look; change(&l); model.setLook(l) }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            row("Body") {
                Picker("Body", selection: Binding(get: { look.sex }, set: { v in set { $0.sex = v } })) {
                    Text("Female").tag("female"); Text("Male").tag("male")
                }.pickerStyle(.segmented)
            }
            Text("Hair").font(.subheadline.weight(.semibold))
            ScrollView(.horizontal, showsIndicators: false) {
                HStack {
                    ForEach([("", "None")] + HAIRSTYLES.map { ($0.id, $0.name) }, id: \.0) { id, name in
                        Button(name) { set { $0.hair = id } }
                            .buttonStyle(.bordered).tint(look.hair == id ? .accentColor : .secondary)
                            .accessibilityAddTraits(look.hair == id ? .isSelected : [])
                    }
                }
            }
            row("Colour of") {
                Picker("Colour of", selection: $target) {
                    Text("Skin").tag("skin"); Text("Hair").tag("hairColor"); Text("Eyes").tag("eyes")
                }.pickerStyle(.segmented)
            }
            HStack {
                ColorPicker("\(["skin": "Skin", "hairColor": "Hair", "eyes": "Eye"][target] ?? "") colour", selection: colour, supportsOpacity: true)
                ForEach(PRESETS[target] ?? [], id: \.self) { hex in
                    Button { set { l in apply(hex, to: &l) } } label: { Circle().fill(Color(UIColor(hex: hex))).frame(width: 28, height: 28) }
                        .accessibilityLabel(hex)
                }
            }
            HStack {
                PhotosPicker(selection: $picked, matching: .images) { Label("Match my face from a photo", systemImage: "face.smiling") }
                    .buttonStyle(.borderedProminent).accessibilityIdentifier("face-pick")
                if UIImagePickerController.isSourceTypeAvailable(.camera) {
                    Button { camera = true } label: { Label("Camera", systemImage: "camera") }.buttonStyle(.bordered)
                }
            }
            if FaceScanner.isSupported {
                Button { scanning = true } label: { Label("Scan with the Face ID camera", systemImage: "faceid") }
                    .buttonStyle(.borderedProminent).accessibilityIdentifier("face-scan")
                Text("The closest match: the Face ID camera measures your face's depth while you turn your head slowly, and the face is taken from three sides.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            if person.face != nil {
                Button("Delete face", role: .destructive) { person.forget() }.accessibilityIdentifier("face-delete")
            }
            FaceSliders()
            Text("The photo stays on this phone: it is read here, never uploaded or saved, and let go once matched. Kept: the face shape, hairstyle and colours, and, if you choose, the face made from it, with the hair and eyes from the photo and, after a scan, the scanned face shape (about 1,200 points, no picture), encrypted on this phone only (Delete face removes them).")
                .font(.footnote).foregroundStyle(.secondary)
        }
        .onChange(of: picked) { _, item in
            guard let item else { return }
            picked = nil
            onPicked(item)
        }
        .sheet(isPresented: $camera) { CameraPicker { image in camera = false; if let image { onPhoto(image) } }.ignoresSafeArea() }
        .fullScreenCover(isPresented: $scanning) { FaceScanView { frames in scanning = false; if !frames.isEmpty { onScan(frames) } } }
    }

    private func row(_ label: String, @ViewBuilder _ content: () -> some View) -> some View {
        HStack { Text(label).font(.subheadline.weight(.semibold)).frame(width: 86, alignment: .leading); content() }
    }
    private func apply(_ hex: String, to l: inout Look) {
        switch target { case "skin": l.skin = hex; case "hairColor": l.hairColor = hex; default: l.eyes = hex }
    }
    private var colour: Binding<Color> {
        Binding(get: {
            let hex = target == "skin" ? look.skin : target == "hairColor" ? look.hairColor : look.eyes
            return Color(UIColor(hex: hex))
        }, set: { c in let hex = UIColor(c).hexRGBA; set { l in apply(hex, to: &l) } })
    }
}

/// The camera, for a photo of the face (the photo stays in memory and is let go once matched).
struct CameraPicker: UIViewControllerRepresentable {
    let done: (UIImage?) -> Void
    func makeCoordinator() -> Coordinator { Coordinator(done) }
    func makeUIViewController(context: Context) -> UIImagePickerController {
        let c = UIImagePickerController()
        c.sourceType = .camera
        c.cameraDevice = .front
        c.delegate = context.coordinator
        return c
    }
    func updateUIViewController(_ c: UIImagePickerController, context: Context) {}
    @MainActor final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let done: (UIImage?) -> Void
        init(_ done: @escaping (UIImage?) -> Void) { self.done = done }
        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            done(info[.originalImage] as? UIImage)
        }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { done(nil) }
    }
}

/// Customize › Face (story 9.8): each of the 30 face changes from −1 to 1, by part of the face, as Create-a-Sim's
/// sliders. A slider shows its value while dragged and changes the person when let go.
struct FaceSliders: View {
    @Environment(DraftModel.self) private var model
    @Environment(PersonModel.self) private var person
    @State private var open = false
    @State private var dragging: [String: Double] = [:]
    @State private var editing: Set<String> = []

    static let labels: [String: String] = [
        "head-trans-up": "Up or down", "head-trans-forward": "Forward or back", "head-scale-depth-incr": "Depth",
        "head-angle-out": "Tilt", "head-trans-out": "Sideways", "head-scale-vert-incr": "Length", "head-scale-horiz-incr": "Width",
        "head-back-scale-depth-incr": "Back of the head", "chin-height-incr": "Height", "chin-bones-incr": "Jaw",
        "chin-prognathism-incr": "Forward", "mouth-trans-forward": "Forward", "mouth-trans-out": "Sideways", "mouth-trans-up": "Height",
        "mouth-angles-up": "Corners", "mouth-scale-horiz-incr": "Width", "mouth-upperlip-width-incr": "Upper lip",
        "eye-trans-up": "Height", "eye-trans-out": "Spacing", "eye-scale-incr": "Size", "eye-push1-out": "Shape",
        "eyebrows-trans-up": "Height", "eyebrows-trans-forward": "Forward", "nose-trans-up": "Height", "nose-trans-out": "Sideways",
        "nose-trans-forward": "Forward", "nose-hump-incr": "Bridge", "nose-scale-depth-incr": "Depth", "nose-scale-vert-incr": "Length",
        "nose-base-up": "Tip",
    ]
    static let groups: [(title: String, prefix: String)] = [("Head", "head-"), ("Eyes", "eye-"), ("Brows", "eyebrows-"), ("Nose", "nose-"), ("Cheeks", "cheek-"), ("Mouth", "mouth-"), ("Chin", "chin-")]
    /// A face change's name read as words ("nose-nostrils-width-incr" → "Nostrils width, more"), for those with no label.
    static func label(_ name: String) -> String {
        if let l = labels[name] { return l }
        var w = name.split(separator: "-").map(String.init)
        if w.count > 1 { w.removeFirst() }
        let end = w.last.map { ["incr": ", more", "decr": ", less", "up": ", up", "out": ", out"][$0] } ?? nil
        if end != nil { w.removeLast() }
        let t = w.joined(separator: " ") + (end ?? "")
        return t.prefix(1).uppercased() + t.dropFirst()
    }

    var body: some View {
        DisclosureGroup("Face", isExpanded: $open) {
            VStack(alignment: .leading, spacing: 6) {
                if person.face != nil {
                    Text("Moving a slider changes your matched face from its 1:1 shape. Match my face again for 1:1.").font(.footnote).foregroundStyle(.secondary)
                }
                let names = ((person.files?.avatar.face ?? []) + (person.files?.faceExtra ?? [])).map(\.name) // all 81 (story 10.6)
                ForEach(Self.groups, id: \.title) { group in
                    Text(group.title).font(.subheadline.weight(.semibold)).padding(.top, 4)
                    ForEach(names.filter { $0.hasPrefix(group.prefix) }, id: \.self) { name in
                        HStack {
                            Text(Self.label(name)).font(.subheadline).frame(width: 118, alignment: .leading)
                            Slider(value: value(name), in: -1...1, onEditingChanged: { on in if on { editing.insert(name) } else { editing.remove(name); commit(name) } })
                                .accessibilityIdentifier("face-slider-\(name)")
                                .accessibilityLabel("\(group.title): \(Self.label(name))")
                        }
                    }
                }
                Button("Reset the face") { dragging = [:]; var l = model.look; l.face = person.face?.extras?.face ?? [:]; model.setLook(l) } // back to the match, or to none
                    .buttonStyle(.bordered).accessibilityIdentifier("face-reset")
            }
        }
        .accessibilityIdentifier("face-sliders")
    }

    private func value(_ name: String) -> Binding<Double> {
        Binding(get: { dragging[name] ?? model.look.face[name] ?? 0 }, set: { v in
            dragging[name] = v
            if !editing.contains(name) { commit(name) } // VoiceOver's adjust has no drag: it changes the person at once
        })
    }
    private func commit(_ name: String) {
        guard let v = dragging.removeValue(forKey: name) else { return }
        var l = model.look
        l.face[name] = (v * 1000).rounded() / 1000
        model.setLook(l)
    }
}
