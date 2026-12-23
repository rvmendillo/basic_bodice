// Screenshots of every tab for a skirt, a bodice, a blazer and a collar style, in portrait and in landscape (story 9.6d).
// CI exports them from the result bundle (artifact BodiceBlock-screenshots) to be checked by eye; the test itself only
// checks that each screen opens and that each style can be chosen.
import XCTest

final class ScreenshotTests: XCTestCase {
    static let styles = [("skirt-pencil", "skirt-pencil"), ("bodice-princess-armhole", "bodice-princess"), ("blazer-three-panel", "blazer-three-panel"), ("collar-notch", "collar-notch")]

    @MainActor
    func testEveryTabInBothOrientations() throws {
        continueAfterFailure = true
        let app = XCUIApplication()
        app.launch()
        for (id, name) in Self.styles {
            XCUIDevice.shared.orientation = .portrait
            choose(app, id, shoot: id == Self.styles[0].0)
            for orientation in [UIDeviceOrientation.portrait, .landscapeLeft] {
                XCUIDevice.shared.orientation = orientation
                let o = orientation == .portrait ? "portrait" : "landscape"
                for tab in ["Measure", "Steps", "Pattern", "Export"] {
                    let button = app.tabBars.buttons[tab]
                    XCTAssertTrue(button.waitForExistence(timeout: 10), "the \(tab) tab (\(o))")
                    button.tap()
                    shot(app, "\(name)-\(tab.lowercased())-\(o)")
                }
            }
        }
        XCUIDevice.shared.orientation = .portrait
    }

    /// Measure › Style, then the style's row (scrolled to), which drafts it and goes back.
    @MainActor
    private func choose(_ app: XCUIApplication, _ id: String, shoot: Bool) {
        app.tabBars.buttons["Measure"].tap()
        let row = app.buttons["style-row"]
        XCTAssertTrue(row.waitForExistence(timeout: 10), "the Style row on Measure")
        row.tap()
        if shoot { shot(app, "styles-portrait") }
        let item = app.buttons["style-\(id)"]
        var tries = 0
        while !item.isHittable && tries < 30 { app.swipeUp(); tries += 1 }
        XCTAssertTrue(item.isHittable, "style \(id) in the list")
        item.tap()
    }

    @MainActor
    private func shot(_ app: XCUIApplication, _ name: String) {
        let a = XCTAttachment(screenshot: app.screenshot())
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }
}
