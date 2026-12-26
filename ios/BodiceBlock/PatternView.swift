// Pattern: the drafted block or style laid out as the web's Pattern screen (story 9.10): a white sheet with a 1" grid,
// back pieces blue and front pieces red, the legend, the zoom bar (− / % / + / Fit / Full screen), the Labels and Grid
// switches, and View in 3D. Pinch to zoom; portrait and landscape.
import SwiftUI
import BodiceKit

struct PatternView: View {
    @Environment(DraftModel.self) private var model
    @State private var zoom: CGFloat = 1
    @State private var full = false
    @GestureState private var pinch: CGFloat = 1
    @AppStorage("patternLabels") private var labels = true
    @AppStorage("patternGrid") private var grid = true

    var body: some View {
        Group {
            if let b = model.block {
                let d = BlockDrawing(block: b, styled: model.styled)
                VStack(spacing: 8) { // fits the screen in portrait and landscape: the sheet takes what the rest leaves
                    HStack {
                        legend
                        Menu { // the web's Labels and Grid switches
                            Toggle("Labels", isOn: $labels).accessibilityIdentifier("opt-labels")
                            Toggle("Grid (1\")", isOn: $grid).accessibilityIdentifier("opt-grid")
                        } label: { Label("Show", systemImage: "slider.horizontal.3") }
                        .accessibilityIdentifier("pattern-show")
                    }
                    sheet(d, b).frame(maxHeight: .infinity)
                        .clipShape(.rect(cornerRadius: 12))
                        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color(.separator), lineWidth: 0.5))
                    zoomBar.padding(.bottom, 6)
                }
                .padding(.horizontal)
                .background(Color(.systemGroupedBackground))
                .fullScreenCover(isPresented: $full) {
                    NavigationStack {
                        sheet(d, b).ignoresSafeArea(edges: .bottom)
                            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Close") { full = false } } }
                    }
                }
            } else {
                ContentUnavailableView("No draft", systemImage: "exclamationmark.triangle", description: Text(model.error ?? ""))
            }
        }
        .navigationTitle(model.style.block ? (model.block?.garment == .skirt ? "Skirt pattern" : "Bodice pattern") : model.style.name)
    }

    private var legend: some View {
        HStack(spacing: 14) {
            swatch(BlockDrawing.back, "Back"); swatch(BlockDrawing.front, "Front"); swatch(BlockDrawing.guide, "Guide", dash: true)
            Spacer()
        }
        .font(.footnote).foregroundStyle(.secondary)
    }
    private func swatch(_ c: CGColor, _ label: String, dash: Bool = false) -> some View {
        HStack(spacing: 6) {
            Capsule().fill(Color(cgColor: c)).frame(width: 18, height: 3).opacity(dash ? 0.8 : 1)
            Text(label)
        }
    }

    private var zoomBar: some View {
        HStack(spacing: 16) {
            Button { zoom = max(zoom / 1.25, 1) } label: { Image(systemName: "minus") }.accessibilityLabel("Zoom out")
            Text("\(Int((zoom * 100).rounded()))%").monospacedDigit().frame(minWidth: 52).accessibilityIdentifier("zoom-v")
            Button { zoom = min(zoom * 1.25, 8) } label: { Image(systemName: "plus") }.accessibilityLabel("Zoom in")
            Button("Fit") { zoom = 1 }
            Button("Full screen") { full = true }
        }
        .buttonStyle(.bordered)
    }

    private func sheet(_ d: BlockDrawing, _ b: Block) -> some View {
        GeometryReader { geo in
            let fit = min(geo.size.width / d.bounds.width, geo.size.height / d.bounds.height)
            let scale = fit * zoom * pinch
            let size = CGSize(width: d.bounds.width * scale, height: d.bounds.height * scale)
            ScrollView([.horizontal, .vertical]) {
                Canvas { ctx, _ in
                    let t = d.transform(scale: scale, origin: .zero)
                    let w = max(scale / 40, 0.9) // the web's stroke scale
                    if grid { ctx.stroke(d.gridPath.applying(t), with: .color(Color(cgColor: BlockDrawing.grid)), lineWidth: max(0.5, 0.5 * w)) }
                    for (path, colour) in d.sewPaths {
                        let c = Color(cgColor: colour)
                        ctx.stroke(path.applying(t), with: .color(c),
                                   style: StrokeStyle(lineWidth: (b.seam > 0 ? 1.2 : 2) * w, lineCap: .round, lineJoin: .round, dash: b.seam > 0 ? [4 * w, 3 * w] : []))
                    }
                    if let cut = d.cutPath { ctx.stroke(cut.applying(t), with: .color(Color(cgColor: BlockDrawing.ink)), style: StrokeStyle(lineWidth: 2 * w, lineJoin: .round)) }
                    ctx.stroke(d.dartPath.applying(t), with: .color(Color(cgColor: BlockDrawing.ink)), style: StrokeStyle(lineWidth: 1.2 * w, lineJoin: .round))
                    ctx.stroke(d.notchPath.applying(t), with: .color(Color(cgColor: BlockDrawing.ink)), lineWidth: 1.2 * w)
                    ctx.stroke(d.linePath.applying(t), with: .color(Color(cgColor: BlockDrawing.guide)), style: StrokeStyle(lineWidth: w, dash: [4 * w, 3 * w]))
                    if labels {
                        for l in d.labels {
                            ctx.draw(Text(l.text).font(.system(size: max(9, 0.26 * scale * 0.6))).foregroundStyle(Color(cgColor: BlockDrawing.ink)), at: l.at.applying(t))
                        }
                    }
                }
                .frame(width: size.width, height: size.height)
                .background(Color.white)
                .accessibilityLabel(model.style.block ? "\(b.garment == .skirt ? "Skirt" : "Bodice") block pattern" : "\(model.style.name) pattern pieces")
            }
            .background(Color.white)
            .gesture(MagnifyGesture()
                .updating($pinch) { v, s, _ in s = v.magnification }
                .onEnded { v in zoom = min(max(zoom * v.magnification, 1), 8) })
        }
    }
}
