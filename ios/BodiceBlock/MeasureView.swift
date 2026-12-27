// Measure: the chosen block or style, the notes' measurements (typed as fractions "35 4/8", decimals or cm), a style's
// own measurements (empty: its default), and the drafting options.
import SwiftUI
import BodiceKit

struct MeasureView: View {
    @Environment(DraftModel.self) private var model
    @Environment(AppLock.self) private var lock
    @AppStorage(AppLock.afterKey) private var lockAfter = 0

    var body: some View {
        @Bindable var model = model
        Form {
            // the web's brand card (index.html .brand-card), in SwiftUI: the logo, the name and the tagline
            Section {
                HStack(spacing: 12) {
                    Image("Logo").resizable().frame(width: 44, height: 44).clipShape(.rect(cornerRadius: 10)).accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Basic Bodice Block").font(.headline)
                        Text("Draft your bodice block, step by step.").font(.subheadline).foregroundStyle(.secondary)
                    }
                }
                .accessibilityElement(children: .combine).accessibilityIdentifier("brand-card")
            }
            Section("Profile") {
                TextField("Name", text: $model.profileName)
                NavigationLink { StylesView() } label: {
                    LabeledContent("Style", value: model.style.name)
                }
                .accessibilityIdentifier("style-row")
            }
            Section("Measurements (inches, e.g. 35 4/8, or cm)") {
                ForEach(fieldsFor(model.garment, both: model.style.bodice), id: \.key) { f in
                    MeasureRow(key: f.key, label: f.label)
                }
            }
            if !model.style.fields.isEmpty {
                Section {
                    ForEach(model.style.fields, id: \.key) { f in
                        MeasureRow(key: f.key, label: f.label, fallback: f.value)
                    }
                } header: { Text("This style's measurements") } footer: {
                    Text("Leave a field empty to use the value shown (standard practice for Size 8).")
                }
            }
            Section("Options") {
                if model.styleId == "bodice-basic" {
                    Picker("Pattern", selection: $model.options.pattern) {
                        Text("1: two front darts").tag(1)
                        Text("2: one front dart").tag(2)
                    }
                }
                Picker("Fractions", selection: $model.options.den) {
                    Text("Eighths").tag(8)
                    Text("Sixteenths").tag(16)
                }
                Picker("Seam allowance", selection: $model.options.seam) {
                    ForEach(SEAMS, id: \.self) { s in Text(s == 0 ? "None (net)" : fmt(s, 8) + "\"").tag(s) }
                }
            }
            Section {
                Picker("Lock after", selection: $lockAfter) {
                    Text("Immediately").tag(0); Text("1 minute").tag(60); Text("5 minutes").tag(300)
                }
                .disabled(!lock.available).accessibilityIdentifier("lock-after")
            } header: { Text("App lock") } footer: {
                Text(lock.available ? "The app asks for Face ID, or this iPhone's passcode, when it opens and after you leave it."
                     : "Set a passcode for this iPhone (Settings › Face ID & Passcode) to lock this app.")
            }
            if let e = model.error {
                Section { Text(e).foregroundStyle(.red).accessibilityLabel("Error: \(e)") }
            }
        }
        .navigationTitle("Measure")
        .onChange(of: model.text) { model.redraft() }
        .onChange(of: model.options) { model.redraft() }
        .onChange(of: model.profileName) { model.redraft() }
    }
}

struct MeasureRow: View {
    @Environment(DraftModel.self) private var model
    let key: String
    let label: String
    /// A style's own measurement: empty is allowed, and this value is used.
    var fallback: Double? = nil

    var body: some View {
        let binding = Binding(get: { model.text[key] ?? "" }, set: { model.text[key] = $0 })
        let v = model.value(key), empty = model.isEmpty(key)
        let invalid = v == nil && !(fallback != nil && empty)
        HStack {
            Text(label)
            Spacer()
            TextField(fallback.map { fmt($0, 8) } ?? "0", text: binding)
                .multilineTextAlignment(.trailing)
                .keyboardType(.numbersAndPunctuation)
                .autocorrectionDisabled()
                .frame(maxWidth: 140)
                .foregroundStyle(invalid ? Color.red : Color.primary)
                .accessibilityLabel(label)
                .accessibilityValue(invalid ? "invalid" : v.map { fmt($0, model.options.den) + " inches" } ?? "default " + fmt(fallback ?? 0, 8) + " inches")
            if invalid { Text("invalid").font(.caption).foregroundStyle(.red) }
        }
    }
}
