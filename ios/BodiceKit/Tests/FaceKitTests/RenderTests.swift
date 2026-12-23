// The CPU render of the head for the pixel-likeness check (story 9.7): what faces the camera is drawn, nearer surfaces
// hide farther ones, the background stays transparent, the web's face view frames the head, and a render compared with
// itself is 100% alike.
import XCTest
import Foundation
import FaceKit

final class RenderTests: XCTestCase {
    func quad(_ y: Float, _ colour: [UInt8], back: Bool = false) -> RenderMesh {
        // a square in the x–z plane at depth y, facing −Y (the camera), counter-clockwise seen from the front
        let pos: [Float] = [-0.1, y, -0.1, 0.1, y, -0.1, 0.1, y, 0.1, -0.1, y, 0.1]
        let tri: [UInt32] = back ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]
        var tex = RGBAImage(w: 2, h: 2)
        for i in 0..<4 { tex.data.replaceSubrange((i * 4)..<(i * 4 + 4), with: colour + [255]) }
        return RenderMesh(positions: pos, normals: [Float](repeating: 0, count: 12).enumerated().map { $0.offset % 3 == 1 ? -1 : 0 }, uv: [0, 0, 1, 0, 1, 1, 0, 1], tri: tri, texture: tex)
    }
    let camera = Camera(eye: V3(0, -1, 0), target: V3(0, 0, 0))

    func testFrontFacesAreDrawnNearerOnesWinTheBackgroundStaysClear() {
        let img = renderMeshes([quad(0.2, [200, 50, 50]), quad(0, [50, 200, 50])], camera: camera, w: 64, h: 64)
        let centre = (32 * 64 + 32) * 4, corner = 0
        XCTAssertEqual(img.data[centre + 3], 255)
        XCTAssertGreaterThan(img.data[centre + 1], img.data[centre], "the nearer (green) square hides the farther (red) one")
        XCTAssertEqual(img.data[corner + 3], 0, "a transparent background")
        let away = renderMeshes([quad(0, [50, 200, 50], back: true)], camera: camera, w: 64, h: 64)
        XCTAssertEqual(away.data[centre + 3], 0, "a face turned away is not drawn")
        var two = quad(0, [50, 200, 50], back: true)
        two.doubleSided = true
        XCTAssertEqual(renderMeshes([two], camera: camera, w: 64, h: 64).data[centre + 3], 255, "unless it is two-sided")
        var cut = quad(0, [50, 200, 50])
        cut.texture.data = cut.texture.data.enumerated().map { $0.offset % 4 == 3 ? 40 : $0.element }
        cut.alphaTest = 0.3; cut.blend = true
        XCTAssertEqual(renderMeshes([cut], camera: camera, w: 64, h: 64).data[centre + 3], 0, "below the alpha test: nothing")
    }

    func testTheFaceViewFramesTheHeadAndARenderIsAlikeToItself() {
        let body = morph(sharedAvatar, [], sex: "female"), cam = faceCamera(body)
        XCTAssertLessThan(cam.eye.y, cam.target.y, "the camera is in front (−Y)")
        var skin = RGBAImage(w: 4, h: 4)
        for i in 0..<16 { skin.data.replaceSubrange((i * 4)..<(i * 4 + 4), with: [200, 160, 140, 255]) }
        let mesh = RenderMesh(positions: renderPositions(sharedAvatar, body), normals: renderPositions(sharedAvatar, normals(body, sharedAvatar.indices)),
                              uv: sharedAvatar.renderUV, tri: sharedAvatar.renderTri, texture: skin)
        let n = 160, img = renderMeshes([mesh], camera: cam, w: n, h: n)
        var left = 0, right = 0
        for y in 0..<n { for x in 0..<n where img.data[(y * n + x) * 4 + 3] == 255 { if x < n / 2 { left += 1 } else { right += 1 } } }
        XCTAssertGreaterThan(left + right, n * n / 5, "the head fills the view")
        XCTAssertLessThan(abs(left - right), (left + right) / 10, "and is centred")
        let pts = projectPoints(faceIds.map { V3(Double(body[$0 * 3]), Double(body[$0 * 3 + 1]), Double(body[$0 * 3 + 2])) }, camera: cam, w: n, h: n)
        XCTAssert(pts.allSatisfy { $0.x > 0 && $0.x < Double(n) && $0.y > 0 && $0.y < Double(n) }, "every face point is in the picture")
        close(pixelLikeness(render: img, renderPoints: pts, photo: img, pts: pts, tris: faceTriangles(pts)), 1, 1e-9, "the same picture")
    }
}
