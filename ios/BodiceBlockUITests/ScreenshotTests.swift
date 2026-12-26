// Screenshots of every tab for a skirt, a bodice, a blazer and a collar style, in portrait and in landscape (story 9.6d),
// and of the 3D tab and Match my face (story 9.7).
// CI exports them from the result bundle (artifact BodiceBlock-screenshots) to be checked by eye. The tests check that
// each style can be chosen, that each screen opens, and the landscape layout itself (the window, the tab bar along its
// bottom, the navigation bar inside it), since the simulator's landscape captures can come out rotated. One test per
// style, each with a fresh launch, so a stuck simulator costs one style (CI retries it), not the whole run.
import XCTest

final class ScreenshotTests: XCTestCase {
    override func setUp() { continueAfterFailure = true }

    @MainActor func testSkirtPencil() throws { try run("skirt-pencil", "skirt-pencil", stylesShot: true) }
    @MainActor func testBodicePrincess() throws { try run("bodice-princess-armhole", "bodice-princess") }
    @MainActor func testBlazerThreePanel() throws { try run("blazer-three-panel", "blazer-three-panel") }
    @MainActor func testCollarNotch() throws { try run("collar-notch", "collar-notch") }

    @MainActor
    private func run(_ id: String, _ name: String, stylesShot: Bool = false) throws {
        XCUIDevice.shared.orientation = .portrait
        let app = XCUIApplication()
        app.launchEnvironment["UITEST_NO_LOCK"] = "1"
        app.launch()
        choose(app, id, shoot: stylesShot)
        for orientation in [UIDeviceOrientation.portrait, .landscapeLeft] {
            XCUIDevice.shared.orientation = orientation
            let o = orientation == .portrait ? "portrait" : "landscape"
            // the Draft tab holds the steps and the pattern (story 9.7), shown one at a time
            for (tab, part) in [("Measure", ""), ("Draft", "Steps"), ("Draft", "Pattern"), ("Export", "")] {
                let button = app.tabBars.buttons[tab]
                XCTAssertTrue(button.waitForExistence(timeout: 20), "the \(tab) tab (\(o))")
                button.tap()
                if !part.isEmpty {
                    let segment = app.segmentedControls["draft-part"].buttons[part]
                    XCTAssertTrue(segment.waitForExistence(timeout: 20), "Draft › \(part) (\(o))")
                    segment.tap()
                }
                let screen = (part.isEmpty ? tab : part).lowercased()
                checkLayout(app, landscape: orientation != .portrait, "\(name) \(screen) \(o)")
                shot(app, "\(name)-\(screen)-\(o)")
                if orientation != .portrait { shotScreen("\(name)-\(screen)-\(o)-screen") }
            }
        }
        XCUIDevice.shared.orientation = .portrait
    }

    /// The 3D tab and Match my face (story 9.7): the face rendered from the avatar by the web's own code (CI's
    /// WEB_FACE_DIR) is matched by the app itself (its DEBUG-only UITEST_FACE hook), then used.
    @MainActor func testPersonAndFaceMatch() throws {
        XCUIDevice.shared.orientation = .portrait
        let dir = try XCTUnwrap(ProcessInfo.processInfo.environment["WEB_FACE_DIR"], "WEB_FACE_DIR: the web's test face folder (CI)")
        let app = XCUIApplication()
        app.launchEnvironment["UITEST_NO_LOCK"] = "1"
        app.launchEnvironment["UITEST_FACE"] = dir + "/test-face.png"
        app.launch()
        let tab = app.tabBars.buttons["3D"]
        XCTAssertTrue(tab.waitForExistence(timeout: 30), "the 3D tab")
        tab.tap()
        let verdict = app.staticTexts["face-verdict"]
        let deadline = Date().addingTimeInterval(900) // the 2048 face bake in a debug build on an Intel simulator
        while !verdict.exists && app.state == .runningForeground && Date() < deadline { sleep(2) } // a stopped app fails at once
        XCTAssertEqual(app.state, .runningForeground, "the app is still running")
        XCTAssertTrue(verdict.waitForExistence(timeout: 5), "the match finished: \(app.staticTexts["face-status"].label)")
        XCTAssertEqual(verdict.label, "Good match")
        shot(app, "face-match-portrait")
        for id in ["landmarks", "flipped", "outline", "smooth", "neck"] {
            let check = app.staticTexts["face-check-\(id)"]
            var tries = 0
            while !check.isHittable && tries < 8 { app.swipeUp(); tries += 1 }
            XCTAssertTrue(check.label.hasPrefix("✓"), check.label)
        }
        shot(app, "face-match-checks-portrait")
        let use = app.buttons["face-use"]
        var tries = 0
        while !use.isHittable && tries < 8 { app.swipeUp(); tries += 1 }
        use.tap()
        sleep(12) // the person is made again, wearing the face
        checkLayout(app, landscape: false, "3D portrait")
        shot(app, "3d-face-portrait")
        for side in ["Side", "Back"] {
            let segment = app.segmentedControls["turn-to"].buttons[side]
            if segment.waitForExistence(timeout: 10) { segment.tap(); sleep(3); shot(app, "3d-\(side.lowercased())-portrait") }
        }
        // Customize › Face (story 9.8): a slider moves the person
        let faceGroup = app.buttons["Face"]
        tries = 0
        while !faceGroup.isHittable && tries < 10 { app.swipeUp(); tries += 1 }
        if faceGroup.isHittable {
            faceGroup.tap()
            let slider = app.sliders["face-slider-nose-trans-forward"]
            tries = 0
            while !slider.isHittable && tries < 10 { app.swipeUp(); tries += 1 }
            XCTAssertTrue(slider.isHittable, "the face sliders")
            slider.adjust(toNormalizedSliderPosition: 0.95)
            sleep(8)
            shot(app, "3d-face-slider-portrait")
        } else {
            XCTFail("Customize › Face")
        }
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(4)
        app.segmentedControls["turn-to"].buttons["Front"].tap()
        sleep(3)
        checkLayout(app, landscape: true, "3D landscape")
        shot(app, "3d-face-landscape")
        shotScreen("3d-face-landscape-screen")
        XCUIDevice.shared.orientation = .portrait
    }

    /// Measure › Style, then the style's row (scrolled to), which drafts it and goes back.
    @MainActor
    private func choose(_ app: XCUIApplication, _ id: String, shoot: Bool) {
        let measure = app.tabBars.buttons["Measure"]
        XCTAssertTrue(measure.waitForExistence(timeout: 30), "the app opened")
        measure.tap()
        let row = app.buttons["style-row"]
        XCTAssertTrue(row.waitForExistence(timeout: 20), "the Style row on Measure")
        row.tap()
        if shoot { shot(app, "styles-portrait") }
        let item = app.buttons["style-\(id)"]
        var tries = 0
        while !item.isHittable && tries < 30 { app.swipeUp(); tries += 1 }
        XCTAssertTrue(item.isHittable, "style \(id) in the list")
        item.tap()
    }

    /// The layout itself: the window is landscape (or portrait), the tab bar lies along its bottom edge inside it, and
    /// the navigation bar is inside the window.
    @MainActor
    private func checkLayout(_ app: XCUIApplication, landscape: Bool, _ what: String) {
        let win = app.windows.firstMatch.frame, bar = app.tabBars.firstMatch.frame
        XCTAssertEqual(win.width > win.height, landscape, "\(what): window \(win)")
        XCTAssertTrue(win.insetBy(dx: -1, dy: -1).contains(bar), "\(what): tab bar \(bar) inside the window \(win)")
        XCTAssertGreaterThan(bar.midY, win.midY, "\(what): tab bar at the bottom")
        XCTAssertGreaterThan(bar.width, win.width / 3, "\(what): tab bar along the bottom edge")
        let title = app.navigationBars.firstMatch.frame
        if !title.isEmpty { XCTAssertTrue(win.insetBy(dx: -1, dy: -1).contains(title), "\(what): navigation bar \(title) inside the window") }
    }

    /// The whole screen as XCUIScreen captures it (a second view of landscape, for the rotated simulator captures).
    @MainActor
    private func shotScreen(_ name: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }

    @MainActor
    private func shot(_ app: XCUIApplication, _ name: String) {
        let a = XCTAttachment(screenshot: app.screenshot())
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }

    /// The reported bug: a library photo that did nothing. A photo that cannot be read now opens the sheet and says so.
    func testALibraryPhotoThatCannotBeReadSaysSo() {
        let app = XCUIApplication()
        app.launchEnvironment["UITEST_NO_LOCK"] = "1"
        app.launchEnvironment["UITEST_BAD_PHOTO"] = "1"
        app.launch()
        let tab = app.tabBars.buttons["3D"]
        XCTAssertTrue(tab.waitForExistence(timeout: 30), "the 3D tab")
        tab.tap()
        let status = app.staticTexts["face-status"]
        XCTAssertTrue(status.waitForExistence(timeout: 120), "the match sheet opened")
        let deadline = Date().addingTimeInterval(60)
        while !status.label.contains("could not be read") && Date() < deadline { sleep(1) }
        XCTAssertTrue(status.label.contains("could not be read"), "it says why: \(status.label)")
    }
}
