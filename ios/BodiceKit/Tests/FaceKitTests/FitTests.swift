// The face fit, the checker and its maths equal the web's (js/facefit.js) on faces made from the avatar (story 9.7).
import XCTest
import Foundation
import FaceKit

final class FitTests: XCTestCase {
    let base = frontOf(sharedAvatar.female, faceIds), deltas = faceDeltas(sharedAvatar, faceIds)

    func testEveryFitCaseGivesTheWebsAnswer() throws {
        let g = try Golden.object("fit"), cases = try XCTUnwrap(g["cases"] as? [String: [String: Any]])
        XCTAssertEqual(Set(cases.keys), ["other", "same", "fair", "poor", "turned"])
        for (name, c) in cases {
            let r = fitFace(points: points(c["points"]), matrix: (c["matrix"] as? [Any]).map(nums), base: base, deltas: deltas)
            let e = try XCTUnwrap(c["result"] as? [String: Any])
            let w = nums(e["weights"])
            XCTAssertEqual(r.weights.count, w.count, name)
            for (k, (x, y)) in zip(r.weights, w).enumerated() { close(x, y, 1e-9, "\(name) weight \(k)") }
            close(r.before, num(e["before"])!, 1e-9, "\(name) before"); close(r.after, num(e["after"])!, 1e-9, "\(name) after")
            let regions = try XCTUnwrap(e["regions"] as? [String: Any])
            XCTAssertEqual(r.regions.map(\.name), ["jaw", "eyes", "brows", "nose", "mouth"])
            for (k, v) in r.regions { close(v, num(regions[k])!, 1e-9, "\(name) \(k)") }
            let pose = try XCTUnwrap(e["pose"] as? [String: Any])
            close(r.pose.yaw, num(pose["yaw"])!, 1e-9, "\(name) yaw"); close(r.pose.pitch, num(pose["pitch"])!, 1e-9, "\(name) pitch"); close(r.pose.roll, num(pose["roll"])!, 1e-9, "\(name) roll")
            XCTAssertEqual(r.verdict, e["verdict"] as? String, name)
            XCTAssertEqual(r.hints, strs(e["hints"]), name)
            for (k, (p, q)) in zip(r.model, points(e["model"])).enumerated() { close(p.x, q.x, 1e-9, "\(name) model \(k)"); close(p.y, q.y, 1e-9) }
            for (k, (p, q)) in zip(r.aligned, points(e["aligned"])).enumerated() { close(p.x, q.x, 1e-9, "\(name) aligned \(k)"); close(p.y, q.y, 1e-9) }
        }
    }

    func testTheMathsGiveTheWebsNumbers() throws {
        let m = try XCTUnwrap((try Golden.object("fit"))["maths"] as? [String: Any])
        let sim = similarity([P2(0, 0), P2(1, 0), P2(0, 1), P2(0.3, 0.7)], [P2(5, -1), P2(5, 1), P2(3, -1), P2(3.6, -0.4)]).apply(P2(1, 1))
        let want = nums(m["similarity"])
        close(sim.x, want[0]); close(sim.y, want[1])
        close(similarity([P2(0, 0), P2(1, 0), P2(0, 1)], [P2(5, -1), P2(5, 1), P2(3, -1)]).s, num(m["similarityScale"])!)
        let solves = (m["solve"] as! [Any]).map(nums)
        let got = [solve([[2, 1], [1, 3]], [3, 5]), solve([[0, 1], [1, 0]], [2, 3]), solve([[4, 1, 0], [1, 3, 1], [0, 1, 2]], [1, 2, 3], 0.1)]
        for (g, w) in zip(got, solves) { for (x, y) in zip(g, w) { close(x, y) } }
        let pose = try XCTUnwrap(m["pose"] as? [String: Any])
        for (key, p) in [("flat", headPose(points(pose["sparse"]), nil)), ("off", headPose(points(pose["offPoints"]), nil)), ("turned", headPose(points(pose["sparse"]), nums(pose["matrix"])))] {
            let e = try XCTUnwrap(pose[key] as? [String: Any])
            close(p.yaw, num(e["yaw"])!, 1e-9, "\(key) yaw"); close(p.pitch, num(e["pitch"])!, 1e-9, "\(key) pitch"); close(p.roll, num(e["roll"])!, 1e-9, "\(key) roll")
        }
    }
}
