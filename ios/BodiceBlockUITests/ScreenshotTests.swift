// Screenshots of every tab for a skirt, a bodice, a blazer and a collar style, in portrait and in landscape (story 9.6d).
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
            for tab in ["Measure", "Steps", "Pattern", "Export"] {
                let button = app.tabBars.buttons[tab]
                XCTAssertTrue(button.waitForExistence(timeout: 20), "the \(tab) tab (\(o))")
                button.tap()
                checkLayout(app, landscape: orientation != .portrait, "\(name) \(tab) \(o)")
                shot(app, "\(name)-\(tab.lowercased())-\(o)")
                if orientation != .portrait { shotScreen("\(name)-\(tab.lowercased())-\(o)-screen") }
            }
        }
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
}
