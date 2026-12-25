// Measure › Advanced (native 1.5.0), as the web's: the curve settings, the measurement table, and Reset to Size 8.
import SwiftUI
import BodiceKit

struct AdvancedView: View {
    @Environment(DraftModel.self) private var model
    @State private var typed: [String: String] = [:]
    @State private var asking = false

    var body: some View {
        Form {
            Section {
                // the skirt has no armhole or neckline
                ForEach(CURVE_FIELDS.filter { model.garment != .skirt || $0.key == "hip" }, id: \.key) { f in curve(f) }
                Button("Use standard curves") { typed = [:]; model.options.curves = Curves(); model.redraft() }
            } header: { Text("Curves") } footer: {
                Text("The notes say only “connect by curve”. These are the standard drafting rules, which you can change.")
            }
            if let b = model.block { Section("Measurement table") { TableView(block: b, den: model.options.den) } }
            Section { Button("Reset to Size 8", role: .destructive) { asking = true } }
        }
        .navigationTitle("Advanced")
        .confirmationDialog("Put the class sample's values back for \(model.client.name)?", isPresented: $asking, titleVisibility: .visible) {
            Button("Reset to Size 8", role: .destructive) { model.resetToSample() }
        }
    }

    private func curve(_ f: CurveField) -> some View {
        let kept = jsString(jsRound(model.options.curves[f.key] * 1000) / 1000)
        let text = typed[f.key], bad = text != nil && number(text ?? "", f) == nil
        return VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(f.label + (f.inches ? " (in)" : ""))
                Spacer()
                TextField(kept, text: Binding(get: { text ?? kept }, set: { t in
                    typed[f.key] = t
                    if let v = number(t, f) { model.options.curves[f.key] = v; model.redraft() }
                }))
                .multilineTextAlignment(.trailing).keyboardType(.decimalPad).frame(maxWidth: 90)
                .foregroundStyle(bad ? Color.red : Color.primary).accessibilityLabel(f.label).accessibilityIdentifier("curve-\(f.key)")
            }
            if bad { Text("Enter \(jsString(f.range.lowerBound)) to \(jsString(f.range.upperBound)). Kept \(kept).").font(.caption).foregroundStyle(.red) }
        }
    }
    private func number(_ s: String, _ f: CurveField) -> Double? {
        Double(s.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")).flatMap { f.range.contains($0) ? $0 : nil }
    }
}

/// The notes' table: exact, + ease, half, quarter, and front and back.
struct TableView: View {
    let block: Block
    let den: Int

    private func cell(_ row: String, _ column: String) -> String { block.table[row]?[column].map { fmt($0, den) } ?? "" }
    private var rows: [[String]] {
        var out: [[String]] = []
        if block.garment == .skirt {
            out.append(["", "Exact", "+1", "½", "¼"])
            for (label, k) in [("Waist", "waist"), ("Hip", "hip"), ("Bust Distance", "bustDistance"), ("Skirt Length", "skirtLength")] {
                out.append([label] + ["exact", "plus1", "half", "quarter"].map { cell(k, $0) })
            }
            return out
        }
        out.append(["", "Exact", block.garment == .blazer ? "+3" : "+1", "½", "¼", "F (2/8)", "B (2/8)"])
        for (label, k) in [("Bust", "bust"), ("Waist", "waist"), ("Hip (H2)", "hip")] {
            let front = k == "hip" ? "−" : "+", back = k == "hip" ? "+" : "−"
            out.append([label] + ["exact", "plus1", "half", "quarter"].map { cell(k, $0) } + [front + cell(k, "F"), back + cell(k, "B")])
        }
        return out
    }

    var body: some View {
        ScrollView(.horizontal) {
            Grid(alignment: .trailing, horizontalSpacing: 14, verticalSpacing: 6) {
                ForEach(Array(rows.enumerated()), id: \.offset) { i, row in
                    GridRow { ForEach(Array(row.enumerated()), id: \.offset) { j, cell in Text(cell).font(i == 0 || j == 0 ? .caption.bold() : .callout.monospacedDigit()) } }
                }
            }
        }
        .accessibilityIdentifier("measure-table")
    }
}
