// Story 9.10: the app lock's timing, and the scan's camera image read with Accelerate (a made-up grey frame).
import XCTest
import CoreVideo
@testable import BodiceBlock

@MainActor final class LockAndScanTests: XCTestCase {
    private func defaults() -> UserDefaults {
        let d = UserDefaults(suiteName: "lock-test-\(UUID())")!
        return d
    }

    func testLocksAtLaunchAndAgainAfterLeaving() {
        let d = defaults(), lock = AppLock(defaults: d, available: true)
        XCTAssertEqual(lock.after, 0, "Immediately by default")
        let t = Date()
        lock.cameBack(at: t)
        XCTAssertTrue(lock.available); XCTAssertTrue(lock.locked, "the lock is the first view")
        lock.after = 60
        XCTAssertEqual(d.integer(forKey: AppLock.afterKey), 60)
    }

    func testNoPasscodeMeansNoLock() {
        let lock = AppLock(defaults: defaults(), available: false)
        XCTAssertFalse(lock.locked); XCTAssertFalse(lock.available)
        lock.wentAway(); lock.cameBack()
        XCTAssertFalse(lock.locked, "never locked without a passcode")
    }

    func testCameraImageReadAsRGBA() throws {
        var buf: CVPixelBuffer?
        XCTAssertEqual(CVPixelBufferCreate(nil, 8, 4, kCVPixelFormatType_420YpCbCr8BiPlanarFullRange, nil, &buf), kCVReturnSuccess)
        let b = try XCTUnwrap(buf)
        CVPixelBufferLockBaseAddress(b, [])
        memset(CVPixelBufferGetBaseAddressOfPlane(b, 0), 200, CVPixelBufferGetBytesPerRowOfPlane(b, 0) * 4)
        memset(CVPixelBufferGetBaseAddressOfPlane(b, 1), 128, CVPixelBufferGetBytesPerRowOfPlane(b, 1) * 2)
        CVPixelBufferUnlockBaseAddress(b, [])
        let img = try XCTUnwrap(FaceScanner.rgba(b))
        XCTAssertEqual(img.w, 8); XCTAssertEqual(img.h, 4)
        for c in 0..<3 { XCTAssertEqual(Int(img.data[c]), 200, accuracy: 2, "grey stays grey") }
        XCTAssertEqual(img.data[3], 255)
        var bgra: CVPixelBuffer?
        CVPixelBufferCreate(nil, 4, 4, kCVPixelFormatType_32BGRA, nil, &bgra)
        XCTAssertNil(FaceScanner.rgba(try XCTUnwrap(bgra)), "not a camera frame")
    }
}
