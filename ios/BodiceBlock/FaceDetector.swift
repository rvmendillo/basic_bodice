// The photo's face points and hair, found with MediaPipe's own models, the web's face_landmarker.task and
// hair_segmenter.task, on this iPhone's CPU, as the web's face worker does (story 9.7). The photo is handed in and let
// go: never stored, sent or logged.
import UIKit
import MediaPipeTasksVision

/// One face: its 478 points (x and y 0…1 across and down the image, z depth) and MediaPipe's face matrix, as the web has them.
struct FoundFace: Sendable { let points: [[Double]]; let matrix: [Double]? }
struct HairMask: Sendable { let mask: [UInt8]; let w: Int; let h: Int }
struct Detection: Sendable { let faces: [FoundFace]; let hair: HairMask? }

enum FaceDetectorError: LocalizedError {
    case missingModel(String)
    var errorDescription: String? { if case let .missingModel(m) = self { return "The face model \(m) is missing from the app." }; return nil }
}

/// MediaPipe's tasks, made once and used on one queue only.
final class FaceDetector: @unchecked Sendable {
    static let shared = FaceDetector()
    private let queue = DispatchQueue(label: "app.basicbodice.face-detector")
    private var landmarker: FaceLandmarker?
    private var segmenter: ImageSegmenter?

    func detect(_ image: SendableImage, hair: Bool) async throws -> Detection {
        try await withCheckedThrowingContinuation { (cont: CheckedContinuation<Detection, Error>) in
            queue.async {
                do { cont.resume(returning: try self.detectNow(image.cg, hair: hair)) } catch { cont.resume(throwing: error) }
            }
        }
    }

    private func model(_ name: String) throws -> String {
        guard let path = Bundle.main.path(forResource: name, ofType: "task") else { throw FaceDetectorError.missingModel(name) }
        return path
    }

    private func detectNow(_ cg: CGImage, hair: Bool) throws -> Detection {
        if landmarker == nil {
            let o = FaceLandmarkerOptions()
            o.baseOptions.modelAssetPath = try model("face_landmarker")
            o.baseOptions.delegate = .CPU
            o.runningMode = .image
            o.numFaces = 2
            o.outputFacialTransformationMatrixes = true
            landmarker = try FaceLandmarker(options: o)
        }
        let image = try MPImage(uiImage: UIImage(cgImage: cg))
        let r = try landmarker!.detect(image: image)
        let faces = r.faceLandmarks.enumerated().map { i, list in
            FoundFace(points: list.map { [Double($0.x), Double($0.y), Double($0.z)] },
                      matrix: i < r.facialTransformationMatrixes.count ? values(r.facialTransformationMatrixes[i]) : nil)
        }
        var mask: HairMask? = nil
        if hair && faces.count == 1 {
            if segmenter == nil {
                let o = ImageSegmenterOptions()
                o.baseOptions.modelAssetPath = try model("hair_segmenter")
                o.baseOptions.delegate = .CPU
                o.runningMode = .image
                o.shouldOutputCategoryMask = true
                o.shouldOutputConfidenceMasks = false
                segmenter = try ImageSegmenter(options: o)
            }
            if let m = try segmenter!.segment(image: image).categoryMask {
                let n = m.width * m.height
                mask = HairMask(mask: Array(UnsafeBufferPointer(start: m.uint8Data, count: n)), w: m.width, h: m.height)
            }
        }
        return Detection(faces: faces, hair: mask)
    }

    /// The matrix's values in MediaPipe's own order (the web reads the same packed data).
    private func values(_ m: TransformMatrix) -> [Double] { (0..<(Int(m.rows) * Int(m.columns))).map { Double(m.data[$0]) } }
}
