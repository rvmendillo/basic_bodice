// Steps: the notes' drafting steps with every calculation, in the chosen fractions; a style's steps follow the block's.
import SwiftUI
import BodiceKit

struct StepsView: View {
    @Environment(DraftModel.self) private var model

    var body: some View {
        Group {
            if let b = model.block {
                List {
                    ForEach(Array(b.steps.enumerated()), id: \.offset) { _, s in
                        if let d = model.styled, s.n == d.firstStyleStep {
                            Text("Style: \(d.style.name)").font(.title3.bold()).accessibilityAddTraits(.isHeader)
                        }
                        row(s)
                    }
                }
            } else {
                ContentUnavailableView("No draft", systemImage: "exclamationmark.triangle", description: Text(model.error ?? ""))
            }
        }
        .navigationTitle(model.style.block ? (model.garment == .skirt ? "Skirt steps" : "Bodice steps") : "Steps")
    }

    private func row(_ s: Step) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("\(s.n). \(s.title)").font(.headline)
            if !s.text.isEmpty { Text(s.text).font(.subheadline) }
            ForEach(Array(s.lines.enumerated()), id: \.offset) { _, l in
                HStack(alignment: .firstTextBaseline) {
                    Text(l.label).font(.callout)
                    Spacer()
                    VStack(alignment: .trailing) {
                        Text(l.display).font(.callout.monospacedDigit()).bold()
                        if !l.formula.isEmpty { Text(l.formula).font(.caption).foregroundStyle(.secondary) }
                        if let x = l.extra, !x.isEmpty { Text(x).font(.caption).foregroundStyle(.secondary) }
                    }
                }
            }
        }
        .accessibilityElement(children: .combine)
    }
}
