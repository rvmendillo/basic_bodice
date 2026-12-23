// Exact lengths of path data, as js/geometry.js `exactLength` measures them: a FreeSewing Path's length, lines by their
// distance and cubics by bezier-js (24-point Legendre-Gauss quadrature of the derivative's norm), in the same order, so
// the sleeves' armhole and the collars' neckline match the web to 1e-9".
import Foundation

enum ArcLength {
    /// bezier-js `Tvalues` and `Cvalues` (as in vendor/freesewing/core.js).
    static let T: [Double] = [-0.06405689286260563, 0.06405689286260563, -0.1911188674736163, 0.1911188674736163, -0.3150426796961634, 0.3150426796961634,
                              -0.4337935076260451, 0.4337935076260451, -0.5454214713888396, 0.5454214713888396, -0.6480936519369755, 0.6480936519369755,
                              -0.7401241915785544, 0.7401241915785544, -0.820001985973903, 0.820001985973903, -0.8864155270044011, 0.8864155270044011,
                              -0.9382745520027328, 0.9382745520027328, -0.9747285559713095, 0.9747285559713095, -0.9951872199970213, 0.9951872199970213]
    static let C: [Double] = [0.12793819534675216, 0.12793819534675216, 0.1258374563468283, 0.1258374563468283, 0.12167047292780339, 0.12167047292780339,
                              0.1155056680537256, 0.1155056680537256, 0.10744427011596563, 0.10744427011596563, 0.09761865210411388, 0.09761865210411388,
                              0.08619016153195327, 0.08619016153195327, 0.0733464814110803, 0.0733464814110803, 0.05929858491543678, 0.05929858491543678,
                              0.04427743881741981, 0.04427743881741981, 0.028531388628933663, 0.028531388628933663, 0.0123412297999872, 0.0123412297999872]

    /// A cubic's length (bezier-js `length`): its derivative is the quadratic of 3·(p[j+1] − p[j]).
    static func cubic(_ p0: Pt, _ p1: Pt, _ p2: Pt, _ p3: Pt) -> Double {
        let d0 = P(3 * (p1.x - p0.x), 3 * (p1.y - p0.y)), d1 = P(3 * (p2.x - p1.x), 3 * (p2.y - p1.y)), d2 = P(3 * (p3.x - p2.x), 3 * (p3.y - p2.y))
        var sum = 0.0
        for i in T.indices {
            let t = 0.5 * T[i] + 0.5, s = 1 - t
            let a = s * s, b = s * t * 2, c = t * t
            let x = a * d0.x + b * d1.x + c * d2.x + 0, y = a * d0.y + b * d1.y + c * d2.y + 0
            sum += C[i] * (x * x + y * y).squareRoot()
        }
        return 0.5 * sum
    }

    /// One path's length (FreeSewing `Path.length`): each line and curve from the point before it, in order.
    static func path(_ d: [Seg]) -> Double {
        var cur = P(0, 0), total = 0.0
        for s in d {
            switch s {
            case let .M(p): cur = p
            case let .L(p): total += hypot(cur.x - p.x, cur.y - p.y); cur = p
            case let .C(c1, c2, b): total += cubic(cur, c1, c2, b); cur = b
            }
        }
        return total
    }
}

/// The length of path data (js `exactLength(...ds)`): curves measured as curves, not as straight steps.
func exactLength(_ ds: [Seg]...) -> Double { ds.reduce(0) { $0 + ArcLength.path($1) } }
