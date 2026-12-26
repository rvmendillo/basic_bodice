// Styles (story 9.6): the blocks and every style of the library, by family, as on the web. Choosing one drafts it; its
// own measurements then show on Measure, its steps after the block's, and its pieces on Pattern and in the exports.
import SwiftUI
import BodiceKit

struct StylesView: View {
    @Environment(DraftModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    static let families = [("skirt", "Skirts"), ("bodice", "Bodice"), ("blazer", "Blazer"), ("sleeve", "Sleeves"), ("collar", "Collars"), ("pants", "Pants"), ("bustier", "Bustier"), ("stretch", "Stretch"), ("kids", "Kids"), ("neckline", "Neckline")] // story 10.8: more families as their Swift ports land

    var body: some View {
        List {
            Section("Blocks") {
                ForEach(Styles.all.filter(\.block), id: \.id) { row($0) }
            }
            ForEach(Self.families, id: \.0) { family, title in
                Section(title) {
                    ForEach(Styles.all.filter { !$0.block && $0.family == family }, id: \.id) { row($0) }
                }
            }
        }
        .navigationTitle("Styles")
    }

    private func row(_ s: StyleInfo) -> some View {
        Button {
            model.choose(s.id)
            dismiss()
        } label: {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(s.name).foregroundStyle(.primary)
                    Text(s.fromNotes == "notes" ? "From the class notes" : s.fromNotes == "none" ? "Not from class notes" : "Standard practice").font(.caption).foregroundStyle(.secondary)
                }
                Spacer()
                if s.id == model.styleId { Image(systemName: "checkmark").foregroundStyle(.tint) }
            }
            .contentShape(Rectangle())
        }
        .accessibilityIdentifier("style-\(s.id)")
        .accessibilityAddTraits(s.id == model.styleId ? .isSelected : [])
    }
}
