// The clients and the share links equal the web's (js/profiles.js, clients.json).
import XCTest
@testable import BodiceKit

final class ClientsTests: XCTestCase {
    func file() throws -> [String: Any] { try XCTUnwrap(golden("clients") as? [String: Any]) }
    func rows(_ v: Any?) -> [[Any]] { (v as? [[Any]]) ?? [] }

    func testNamesFittingsAndTheOrderAreTheWebs() throws {
        let g = try file()
        for r in rows(g["names"]) { XCTAssertEqual(cleanName(r[0] as! String), r[1] as? String) }
        for r in rows(g["unique"]) { XCTAssertEqual(uniqueName(r[0] as! String, r[1] as! [String]), r[2] as? String) }
        for r in rows(g["clients"]) {
            let c = ClientInfo(fitting: r[0] as! String, notes: String(repeating: "n", count: 1200)).cleaned()
            XCTAssertEqual(c.fitting, r[1] as? String); XCTAssertEqual(c.notes.count, 1000)
        }
        let today = g["today"] as! String
        for r in rows(g["days"]) { XCTAssertEqual(daysTo(r[0] as! String, today), num(r[1]).map { Int($0) }, "\(r[0])") }
        let order = g["order"] as! [String: Any], people = rows(order["people"]).map { (name: $0[0] as! String, fitting: $0[1] as! String) }
        XCTAssertEqual(clientOrder(people, today: today).map { people[$0].name }, order["names"] as? [String])
        XCTAssertNil(dayNumber("2026-02-30")); XCTAssertNil(dayNumber("2026-13-01")); XCTAssertEqual(dayNumber("1970-01-01"), 0)
        XCTAssertEqual(STYLE_KEYS, g["styleKeys"] as? [String])
    }

    func testAShareLinkIsTheWebsBothWays() throws {
        let g = try file()
        for c in (g["share"] as! [[String: Any]]) {
            let i = c["in"] as! [String: Any], o = c["out"] as! [String: Any], query = c["query"] as! String
            var curves = Curves()
            for (k, v) in (i["curves"] as! [String: Any]) { curves[k] = num(v)! }
            let mine = SharedProfile(name: i["name"] as! String, measurements: measurements(i["m"]), den: Int(num(i["den"])!), removeSecondDart: i["removeSecondDart"] as! Bool,
                                     skirt: i["garment"] as? String == "skirt", style: i["style"] as! String, curves: curves)
            XCTAssertEqual(MeasureLink.query(mine), query)
            for text in [query, WEB_APP + "?" + query, "  " + WEB_APP + "?" + query + "#x\n"] {
                let p = try XCTUnwrap(MeasureLink.read(text))
                XCTAssertEqual(p.name, o["name"] as? String); XCTAssertEqual(p.measurements, measurements(o["m"]))
                XCTAssertEqual(p.den, Int(num(o["den"])!)); XCTAssertEqual(p.removeSecondDart, o["removeSecondDart"] as? Bool)
                XCTAssertEqual(p.skirt, o["garment"] as? String == "skirt"); XCTAssertEqual(p.style, o["style"] as? String)
                for (k, v) in (o["curves"] as! [String: Any]) { XCTAssertEqual(p.curves[k], num(v)!, accuracy: 1e-12, k) }
            }
            XCTAssertNotNil(MeasureLink.url(mine))
        }
        XCTAssertNil(try MeasureLink.read("https://example.com/?a=1")); XCTAssertNil(try MeasureLink.read(""))
        let refused = g["refused"] as! [String: Any]
        XCTAssertThrowsError(try MeasureLink.read(refused["query"] as! String)) { XCTAssertEqual(($0 as? DraftError)?.message, refused["error"] as? String) }
    }
}
