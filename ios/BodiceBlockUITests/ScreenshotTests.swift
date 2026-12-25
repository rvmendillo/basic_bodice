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
        app.launchEnvironment["UITEST_FACE"] = dir + "/test-face.png"
        app.launch()
        let tab = app.tabBars.buttons["3D"]
        XCTAssertTrue(tab.waitForExistence(timeout: 30), "the 3D tab")
        tab.tap()
        let verdict = app.staticTexts["face-verdict"]
        let deadline = Date().addingTimeInterval(420)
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
        // Customize › Face (story 9.8): a slider moves the person, seen from the side (the nose, forward). "Face" is also a
        // part of the turn-to control, so the group is the button of that name outside it.
        let turnTo = app.segmentedControls["turn-to"]
        turnTo.buttons["Side"].tap()
        sleep(3)
        let stage = app.descendants(matching: .any)["person-stage"].firstMatch
        XCTAssertTrue(stage.exists, "the person")
        func faceGroup() -> XCUIElement? {
            let picker = turnTo.exists ? turnTo.frame : .zero
            return app.buttons.matching(NSPredicate(format: "label == %@", "Face")).allElementsBoundByIndex.first { !picker.intersects($0.frame) && $0.isHittable }
        }
        tries = 0
        while faceGroup() == nil && tries < 10 { scrollControls(app, down: true); tries += 1 }
        if let group = faceGroup() {
            group.tap()
            let slider = app.sliders["face-slider-nose-trans-forward"]
            XCTAssertTrue(reach(app, slider), "the face sliders")
            let before = stage.screenshot().pngRepresentation, was = slider.value as? String
            slider.adjust(toNormalizedSliderPosition: 0.95)
            XCTAssertNotEqual(slider.value as? String, was, "the slider moved")
            tries = 0
            while stage.screenshot().pngRepresentation == before && tries < 20 { sleep(2); tries += 1 }
            XCTAssertNotEqual(stage.screenshot().pngRepresentation, before, "the slider moved the person")
            shot(app, "3d-face-slider-portrait")
            // the matched face comes back (story 9.9)
            let back = app.buttons["face-reset"]
            XCTAssertTrue(reach(app, back), "the button under the sliders")
            XCTAssertEqual(back.label, "Back to my matched face")
            back.tap()
            XCTAssertTrue(reach(app, slider), "the face sliders again")
            XCTAssertEqual(slider.value as? String, was, "the matched value is back")
        } else {
            XCTFail("Customize › Face")
        }
        XCTAssertTrue(reach(app, turnTo.buttons["Front"]), "Turn to")
        turnTo.buttons["Front"].tap()
        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(6)
        checkLayout(app, landscape: true, "3D landscape")
        shot(app, "3d-face-landscape")
        shotScreen("3d-face-landscape-screen")
        XCUIDevice.shared.orientation = .portrait
    }

    /// Match my face with a photo chosen from the iPhone's own photos (the simulator's, which show no face): the photo is
    /// read and answered on the sheet. The other test hands its photo in, so it never opens the photos.
    @MainActor func testChoosingAPhoto() throws {
        XCUIDevice.shared.orientation = .portrait
        let app = XCUIApplication()
        app.launch()
        app.tabBars.buttons["3D"].tap()
        let match = app.buttons["face-pick"]
        XCTAssertTrue(match.waitForExistence(timeout: 30), "Match my face from a photo")
        sleep(20) // the person is loading
        XCTAssertTrue(reach(app, match), "Match my face can be tapped")
        match.tap()
        let choose = app.buttons["face-choose"], status = app.staticTexts["face-status"]
        XCTAssertTrue(choose.waitForExistence(timeout: 10), "the sheet")
        shot(app, "face-choose-portrait")
        for round in 1...2 { // again on the same sheet, as Try another photo does
            choose.tap()
            // a photo is named by its kind and day ("Photo, 30 March 2018, …"); the sheet's own buttons have an icon named Photo
            let photos = app.images.matching(NSPredicate(format: "identifier == 'PXGGridLayout-Info' OR label BEGINSWITH 'Photo, '"))
            _ = photos.firstMatch.waitForExistence(timeout: 60)
            if let photo = photos.allElementsBoundByIndex.first(where: { $0.isHittable }) {
                photo.tap()
            } else { // the photos are another app's screen, and may not be named here: the first is at the top left
                print("photos, round \(round): no photo by name\n\(app.debugDescription)")
                shotScreen("face-photos-portrait")
                app.coordinate(withNormalizedOffset: CGVector(dx: 0.17, dy: 0.45)).tap()
            }
            let answered = NSPredicate(format: "label BEGINSWITH 'No face found'")
            XCTAssertEqual(XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: answered, object: status)], timeout: 180), .completed, "round \(round): \(status.label)")
        }
        shot(app, "face-chosen-portrait")
    }

    /// Scroll the 3D tab's controls until `e` can be tapped, back up too when a scroll went past it. The last scrolls are slow
    /// and as long as the way left, so they stop where they should.
    @MainActor
    private func reach(_ app: XCUIApplication, _ e: XCUIElement) -> Bool {
        var last: CGFloat?, still = 0
        for _ in 0..<30 {
            guard e.exists else { scrollControls(app, down: true); continue }
            let y = e.frame.midY / app.frame.height
            if e.isHittable && y > 0.56 && y < 0.84 { return true }
            still = last.map { abs(y - $0) < 0.005 } == true ? still + 1 : 0
            if still == 2 { break } // the end of the controls
            last = y
            if abs(y - 0.7) > 0.5 { scrollControls(app, down: y > 0.7); continue }
            let by = min(max(y - 0.7, -0.2), 0.2)
            app.coordinate(withNormalizedOffset: CGVector(dx: 0.04, dy: 0.72 + by / 2))
                .press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.04, dy: 0.72 - by / 2)), withVelocity: .slow, thenHoldForDuration: 0.2)
        }
        return e.isHittable
    }

    /// Scroll the 3D tab's controls (its lower half in portrait), without turning the person above them.
    @MainActor
    private func scrollControls(_ app: XCUIApplication, down: Bool) {
        let low = app.coordinate(withNormalizedOffset: CGVector(dx: 0.04, dy: 0.84)), high = app.coordinate(withNormalizedOffset: CGVector(dx: 0.04, dy: 0.62))
        (down ? low : high).press(forDuration: 0.05, thenDragTo: down ? high : low)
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
}
