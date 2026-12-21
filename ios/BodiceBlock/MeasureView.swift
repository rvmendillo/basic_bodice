// Measure: the notes' measurements, typed as fractions ("35 4/8"), decimals or cm, and the drafting options.
import SwiftUI
import BodiceKit

struct MeasureView: View {
    @Environment(DraftModel.self) private var model

    var body: some View {
        @Bindable var model = model
        Form {
            Section("Profile") {
                TextField("Name", text: $model.profileName)
                Picker("Block", selection: $model.garment) {
                    Text("Bodice").tag(Garment.bodice)
                    Text("Skirt").tag(Garment.skirt)
                }
                .pickerStyle(.segmented)
            }
            Section("Measurements (inches, e.g. 35 4/8, or cm)") {
                ForEach(fieldsFor(model.garment), id: \.key) { f in
                    MeasureRow(key: f.key, label: f.label)
                }
            }
            Section("Options") {
                Picker("Pattern", selection: $model.options.pattern) {
                    Text("1: two front darts").tag(1)
                    Text("2: one front dart").tag(2)
                }
                Picker("Fractions", selection: $model.options.den) {
                    Text("Eighths").tag(8)
                    Text("Sixteenths").tag(16)
                }
                Picker("Seam allowance", selection: $model.options.seam) {
                    ForEach(SEAMS, id: \.self) { s in Text(s == 0 ? "None (net)" : fmt(s, 8) + "\"").tag(s) }
                }
            }
            if let e = model.error {
                Section { Text(e).foregroundStyle(.red).accessibilityLabel("Error: \(e)") }
            }
        }
        .navigationTitle("Measure")
        .onChange(of: model.text) { model.redraft() }
        .onChange(of: model.garment) { model.redraft() }
        .onChange(of: model.options) { model.redraft() }
        .onChange(of: model.profileName) { model.redraft() }
    }
}

struct MeasureRow: View {
    @Environment(DraftModel.self) private var model
    let key: String
    let label: String

    var body: some View {
        let binding = Binding(get: { model.text[key] ?? "" }, set: { model.text[key] = $0 })
        let v = model.value(key)
        HStack {
            Text(label)
            Spacer()
            TextField("0", text: binding)
                .multilineTextAlignment(.trailing)
                .keyboardType(.numbersAndPunctuation)
                .autocorrectionDisabled()
                .frame(maxWidth: 140)
                .foregroundStyle(v == nil ? Color.red : Color.primary)
                .accessibilityLabel(label)
                .accessibilityValue(v == nil ? "invalid" : fmt(v!, model.options.den) + " inches")
            if v == nil { Text("invalid").font(.caption).foregroundStyle(.red) }
        }
    }
}
