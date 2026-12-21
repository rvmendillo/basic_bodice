// Pattern: the drafted block on a Canvas, pinch to zoom; portrait and landscape.
import SwiftUI
import BodiceKit

struct PatternView: View {
    @Environment(DraftModel.self) private var model
    @State private var zoom: CGFloat = 1
    @GestureState private var pinch: CGFloat = 1

    var body: some View {
        Group {
            if let b = model.block {
                let d = BlockDrawing(block: b)
                GeometryReader { geo in
                    let fit = min(geo.size.width / d.bounds.width, geo.size.height / d.bounds.height)
                    let scale = fit * zoom * pinch
                    let size = CGSize(width: d.bounds.width * scale, height: d.bounds.height * scale)
                    ScrollView([.horizontal, .vertical]) {
                        Canvas { ctx, _ in
                            let t = d.transform(scale: scale, origin: .zero)
                            if let cut = d.cutPath { ctx.stroke(cut.applying(t), with: .color(.primary), lineWidth: 1.5) }
                            ctx.stroke(d.sewPath.applying(t), with: .color(.primary),
                                       style: StrokeStyle(lineWidth: b.seam > 0 ? 1 : 1.5, dash: b.seam > 0 ? [6, 4] : []))
                            ctx.stroke(d.dartPath.applying(t), with: .color(.pink), lineWidth: 1)
                        }
                        .frame(width: size.width, height: size.height)
                        .accessibilityLabel("\(b.garment == .skirt ? "Skirt" : "Bodice") block pattern")
                    }
                    .gesture(MagnifyGesture()
                        .updating($pinch) { v, s, _ in s = v.magnification }
                        .onEnded { v in zoom = min(max(zoom * v.magnification, 1), 8) })
                }
            } else {
                ContentUnavailableView("No draft", systemImage: "exclamationmark.triangle", description: Text(model.error ?? ""))
            }
        }
        .navigationTitle("Pattern")
        .toolbar {
            ToolbarItem { Button("Fit") { zoom = 1 } }
        }
    }
}
