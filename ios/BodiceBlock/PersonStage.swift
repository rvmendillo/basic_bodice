// The 3D person on screen (story 9.7): RealityKit (ARView without the camera) with the web's camera (30°) and lights,
// turned by dragging and zoomed by pinching; Front, Side, Back and Face. Points move from the avatar's frame (Z up,
// front −Y) to RealityKit's (Y up, front +Z) as (x, z, −y). Without Metal (some simulators) the CPU render is shown.
import SwiftUI
import RealityKit
import Metal
import FaceKit

struct PersonStage: View {
    /// RealityKit needs an Apple GPU: a simulator on an Intel Mac has Metal but not that GPU, and RealityKit stops
    /// the app there, so it gets the CPU render.
    static let realityKitRuns: Bool = {
        guard let device = MTLCreateSystemDefaultDevice() else { return false }
        #if targetEnvironment(simulator)
        return device.supportsFamily(.apple7)
        #else
        return true
        #endif
    }()

    let scene: PersonScene?
    let side: String
    /// The face copied live (ARKit's 52 shape weights from the Face ID camera), or nil.
    var live: [String: Double]? = nil
    var shapes: [Target] = []

    var body: some View {
        if Self.realityKitRuns {
            RealityStage(scene: scene, side: side, live: live, shapes: shapes)
        } else {
            CPUStage(scene: scene, side: side)
        }
    }
}

/// The CPU render of the person, for devices without Metal.
struct CPUStage: View {
    let scene: PersonScene?
    let side: String
    @State private var image: UIImage?
    var body: some View {
        Group {
            if let image { Image(uiImage: image).resizable().scaledToFit() } else { ProgressView() }
        }
        .task(id: "\(scene?.id ?? -1)-\(side)") {
            guard let scene else { return }
            let side = side
            let rgba = await Task.detached(priority: .userInitiated) { scene.cpuRender(side: side, size: 640) }.value
            image = rgba.cgImage.map { UIImage(cgImage: $0) }
        }
        .accessibilityLabel("The person shaped to the measurements, in 3D")
    }
}

struct RealityStage: UIViewRepresentable {
    let scene: PersonScene?
    let side: String
    var live: [String: Double]? = nil
    var shapes: [Target] = []

    func makeCoordinator() -> StageCoordinator { StageCoordinator() }
    func makeUIView(context: Context) -> ARView {
        let view = ARView(frame: .zero, cameraMode: .nonAR, automaticallyConfigureSession: false)
        view.environment.background = .color(UIColor.secondarySystemBackground)
        context.coordinator.attach(view)
        view.isAccessibilityElement = true
        view.accessibilityLabel = "The person shaped to the measurements, in 3D"
        return view
    }
    func updateUIView(_ view: ARView, context: Context) {
        context.coordinator.turn(to: side)
        if let scene { context.coordinator.show(scene) }
        if let live, let scene { context.coordinator.live(live, scene: scene, shapes: shapes) }
    }
}

@MainActor
final class StageCoordinator: NSObject {
    private let anchor = AnchorEntity(world: .zero), root = Entity(), camera = PerspectiveCamera()
    private var yaw: Float = 0, distance: Float = 1.1, head = SIMD3<Float>(0, 0.7, 0)
    private var shown = -1, side = ""

    func attach(_ view: ARView) {
        camera.camera.fieldOfViewInDegrees = 30
        camera.camera.near = 0.05
        camera.camera.far = 20
        anchor.addChild(root)
        anchor.addChild(camera)
        // the web's key and rim lights (from (−1.5, −2.5, 2.5) and (2, 2, 1.5), Z up)
        for (from, lux) in [(SIMD3<Float>(-1.5, 2.5, 2.5), Float(2600)), (SIMD3<Float>(2, 1.5, -2), Float(1000))] {
            let light = DirectionalLight()
            light.light.intensity = lux
            light.look(at: .zero, from: from, relativeTo: nil)
            anchor.addChild(light)
        }
        view.scene.addAnchor(anchor)
        view.addGestureRecognizer(UIPanGestureRecognizer(target: self, action: #selector(pan(_:))))
        view.addGestureRecognizer(UIPinchGestureRecognizer(target: self, action: #selector(pinch(_:))))
        place()
    }

    func turn(to side: String) {
        guard side != self.side else { return }
        self.side = side
        let yaws: [String: Float] = ["front": 0, "side": Float.pi / 2, "back": Float.pi, "face": 0]
        yaw = yaws[side] ?? 0
        distance = side == "face" ? 0.75 : 1.1
        place()
    }

    @objc private func pan(_ g: UIPanGestureRecognizer) {
        yaw -= Float(g.translation(in: g.view).x) * 0.01
        g.setTranslation(.zero, in: g.view)
        place()
    }
    @objc private func pinch(_ g: UIPinchGestureRecognizer) {
        distance = min(1.4, max(0.45, distance / Float(g.scale)))
        g.scale = 1
        place()
    }

    private func place() {
        let eye = head + SIMD3(distance * sin(yaw), 0.02, distance * cos(yaw))
        camera.look(at: head, from: eye, relativeTo: nil)
    }

    static func rk(_ v: SIMD3<Double>) -> SIMD3<Float> { SIMD3(Float(v.x), Float(v.z), Float(-v.y)) }

    private var entities: [ModelEntity] = []
    private var lastLive = Date.distantPast

    /// The face copied live: each mesh that follows the body moved by the shapes' change from what it was made with.
    /// A few times a second; the normals stay as made (the change is small).
    func live(_ weights: [String: Double], scene: PersonScene, shapes: [Target]) {
        guard scene.id == shown, entities.count == scene.meshes.count, Date().timeIntervalSince(lastLive) > 0.08 else { return }
        lastLive = Date()
        var change: [String: Float] = [:]
        for t in shapes { let d = Float((weights[t.name] ?? 0) - (scene.shown[t.name] ?? 0)); if abs(d) > 0.01 { change[t.name] = d } }
        var moved: [Int32: SIMD3<Float>] = [:]
        for t in shapes { guard let w = change[t.name] else { continue }
            for (i, v) in t.ids.enumerated() { moved[v, default: .zero] += SIMD3(t.deltas[i * 3], t.deltas[i * 3 + 1], t.deltas[i * 3 + 2]) * w } }
        for (k, m) in scene.meshes.enumerated() {
            guard let follows = m.follows else { continue }
            var d = MeshDescriptor(name: "person")
            let n = m.positions.count / 3
            d.positions = MeshBuffers.Positions((0..<n).map { i in
                let o = moved[follows[i]] ?? .zero
                return SIMD3(m.positions[i * 3] + o.x, m.positions[i * 3 + 2] + o.z, -(m.positions[i * 3 + 1] + o.y))
            })
            d.normals = MeshBuffers.Normals((0..<n).map { SIMD3(m.normals[$0 * 3], m.normals[$0 * 3 + 2], -m.normals[$0 * 3 + 1]) })
            d.textureCoordinates = MeshBuffers.TextureCoordinates((0..<n).map { SIMD2(m.uv[$0 * 2], m.uv[$0 * 2 + 1]) })
            d.primitives = .triangles(m.tri)
            if let mesh = try? MeshResource.generate(from: [d]) { entities[k].model?.mesh = mesh }
        }
    }

    func show(_ scene: PersonScene) {
        guard scene.id != shown else { return }
        shown = scene.id
        Task { @MainActor in
            var entities: [ModelEntity] = []
            for m in scene.meshes { if let e = try? await Self.entity(m) { entities.append(e) } }
            guard scene.id == shown else { return } // a newer scene arrived meanwhile
            for c in Array(root.children) { c.removeFromParent() }
            for e in entities { root.addChild(e) }
            self.entities = entities
            head = Self.rk(scene.head)
            place()
        }
    }

    /// The skin's own material (Skin.metal); nil where custom materials cannot run, and the usual one is used.
    static func skinMaterial(_ m: PersonMesh) async throws -> CustomMaterial? {
        guard let device = MTLCreateSystemDefaultDevice(), let library = device.makeDefaultLibrary(),
              let cg = m.texture.cgImage else { return nil }
        var material = try CustomMaterial(surfaceShader: CustomMaterial.SurfaceShader(named: "skinSurface", in: library), lightingModel: .lit)
        let texture = try await TextureResource(image: cg, options: .init(semantic: .color))
        material.baseColor = .init(tint: UIColor(hex: m.tint), texture: .init(texture))
        return material
    }

    static func entity(_ m: PersonMesh) async throws -> ModelEntity {
        let n = m.positions.count / 3
        var d = MeshDescriptor(name: "person")
        d.positions = MeshBuffers.Positions((0..<n).map { SIMD3(m.positions[$0 * 3], m.positions[$0 * 3 + 2], -m.positions[$0 * 3 + 1]) })
        d.normals = MeshBuffers.Normals((0..<n).map { SIMD3(m.normals[$0 * 3], m.normals[$0 * 3 + 2], -m.normals[$0 * 3 + 1]) })
        d.textureCoordinates = MeshBuffers.TextureCoordinates((0..<n).map { SIMD2(m.uv[$0 * 2], m.uv[$0 * 2 + 1]) })
        d.primitives = .triangles(m.tri)
        let mesh = try MeshResource.generate(from: [d])
        if m.skin, let skin = try? await skinMaterial(m) { return ModelEntity(mesh: mesh, materials: [skin]) }
        if m.unlit, let cg = m.texture.cgImage { // the photo view (story 10.9): the face's own colours, unlit
            var unlit = UnlitMaterial()
            unlit.color = .init(tint: UIColor(hex: m.tint), texture: .init(try await TextureResource(image: cg, options: .init(semantic: .color))))
            return ModelEntity(mesh: mesh, materials: [unlit])
        }
        var material = PhysicallyBasedMaterial()
        if let cg = m.texture.cgImage {
            let texture = try await TextureResource(image: cg, options: .init(semantic: .color))
            material.baseColor = .init(tint: UIColor(hex: m.tint), texture: .init(texture))
        } else {
            material.baseColor = .init(tint: UIColor(hex: m.tint))
        }
        material.roughness = .init(floatLiteral: 0.62)
        material.metallic = .init(floatLiteral: 0)
        if m.cutout {
            // alpha test only: transparent blending sorted the lash and hair cards wrongly (black eyes, shredded hair)
            material.opacityThreshold = 0.3
        }
        if m.twoSided { material.faceCulling = .none }
        return ModelEntity(mesh: mesh, materials: [material])
    }
}
