// The clients (native 1.5.0), as the web's: each one's measurements, next fitting and notes, the next fitting first; a new
// client, a copy, a shared link opened, and delete with Undo. Everything stays on this iPhone.
import SwiftUI
import BodiceKit

/// Today, and a fitting in words, as the web says them.
enum Fittings {
    static func day(_ d: Date) -> String {
        let c = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year ?? 1970, c.month ?? 1, c.day ?? 1)
    }
    static func date(_ s: String) -> Date? {
        guard dayNumber(s) != nil else { return nil }
        let p = s.split(separator: "-").compactMap { Int($0) }
        return Calendar(identifier: .gregorian).date(from: DateComponents(year: p[0], month: p[1], day: p[2], hour: 12))
    }
    static func text(_ d: String, today: String) -> String {
        guard let n = daysTo(d, today), let date = date(d) else { return "No fitting set" }
        let day = date.formatted(.dateTime.weekday(.abbreviated).day().month(.abbreviated))
        if n == 0 { return "Fitting today (\(day))" }
        return n > 0 ? "Fitting \(day) (in \(n) day\(n == 1 ? "" : "s"))" : "Last fitting \(day)"
    }
}

struct ClientsView: View {
    @Environment(DraftModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var shared: SharedProfile?
    @State private var problem: String?
    /// The client whose fitting and notes are open.
    @State private var detail: String?

    var body: some View {
        let today = Fittings.day(Date())
        List {
            if let gone = model.deleted {
                Section {
                    HStack {
                        Text("Deleted “\(gone.profile.name)”")
                        Spacer()
                        Button("Undo") { model.undoDelete() }.buttonStyle(.bordered).accessibilityIdentifier("client-undo")
                    }
                }
            }
            Section {
                ForEach(model.ordered(today: today)) { p in row(p, today) }
            }
            Section {
                Button("New client with Size 8 values") { model.addNew(); dismiss() }.accessibilityIdentifier("client-new")
                Button("Duplicate “\(model.client.name)”") { model.duplicate(); dismiss() }
                if let url = model.shareURL {
                    // with a preview of its own: without one the share sheet opens the link to make one, and the link holds the measurements
                    ShareLink("Share \(model.client.name)'s measurements", item: url, preview: SharePreview("\(model.client.name)'s measurements"))
                }
                PasteButton(payloadType: String.self) { texts in read(texts.first ?? "") }.accessibilityLabel("Paste a shared link")
            } footer: {
                Text(problem ?? "Paste a link someone shared to see its measurements first. A link carries the measurements in the link itself, so send it only to people who should see them.")
                    .foregroundStyle(problem == nil ? Color.secondary : Color.red)
            }
        }
        .navigationTitle("Clients")
        .navigationDestination(item: $detail) { ClientDetailView(id: $0) }
        .sheet(item: Binding(get: { shared.map(SharedItem.init) }, set: { shared = $0?.profile })) { item in
            SharedView(profile: item.profile) { model.add(item.profile); shared = nil; dismiss() }
        }
        .onDisappear { model.forgetDeleted() }
    }

    private func read(_ link: String) {
        do {
            guard let p = try MeasureLink.read(link) else { problem = "That is not a shared measurements link."; return }
            problem = nil
            shared = p
        } catch { problem = (error as? DraftError)?.message ?? error.localizedDescription }
    }

    private func row(_ p: Profile, _ today: String) -> some View {
        HStack {
            Button {
                model.switchTo(p.id)
                dismiss()
            } label: {
                VStack(alignment: .leading, spacing: 2) {
                    Text(p.name).font(.headline).foregroundStyle(.primary)
                    Text(Fittings.text(p.client.fitting, today: today)).font(.subheadline).foregroundStyle(daysTo(p.client.fitting, today).map { $0 >= 0 } == true ? Color.accentColor : Color.secondary)
                    Text(summary(p)).font(.caption).foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(p.id == model.current ? .isSelected : [])
            .accessibilityIdentifier("client-\(p.name)")
            if p.id == model.current { Image(systemName: "checkmark").foregroundStyle(.tint).accessibilityHidden(true) }
            Button("Fitting and notes") { detail = p.id }.font(.caption).buttonStyle(.borderless).fixedSize()
        }
        .swipeActions { if model.profiles.count > 1 { Button("Delete", role: .destructive) { model.delete(p.id) } } }
    }

    private func summary(_ p: Profile) -> String {
        let m = p.measurements
        return p.garment == .skirt ? "Skirt · Waist \(fmt(m.waist, 16)) · Hip \(fmt(m.hip, 16)) · Length \(fmt(m.skirtLength, 16))"
            : "Bust \(fmt(m.bust, 16)) · Waist \(fmt(m.waist, 16)) · Hip \(fmt(m.hip, 16))"
    }
}

private struct SharedItem: Identifiable {
    let profile: SharedProfile
    var id: String { profile.name }
}

/// A client's next fitting and notes.
struct ClientDetailView: View {
    @Environment(DraftModel.self) private var model
    let id: String

    var body: some View {
        let info = model.profiles.first { $0.id == id }?.client ?? ClientInfo()
        Form {
            Section("Next fitting") {
                Toggle("A fitting is set", isOn: Binding(get: { !info.fitting.isEmpty }, set: { on in
                    model.setClient(id, ClientInfo(fitting: on ? Fittings.day(Date()) : "", notes: info.notes))
                }))
                if let date = Fittings.date(info.fitting) {
                    DatePicker("Date", selection: Binding(get: { date }, set: { model.setClient(id, ClientInfo(fitting: Fittings.day($0), notes: info.notes)) }), displayedComponents: .date)
                }
            }
            Section {
                TextField("Notes", text: Binding(get: { info.notes }, set: { model.setClient(id, ClientInfo(fitting: info.fitting, notes: $0)) }), axis: .vertical).lineLimit(5...14)
            } header: { Text("Notes") } footer: { Text("Up to \(NOTES_MAX) characters, kept on this iPhone only.") }
        }
        .navigationTitle(model.profiles.first { $0.id == id }?.name ?? "Client")
    }
}

/// A shared link's measurements, shown before anything is added.
struct SharedView: View {
    @Environment(\.dismiss) private var dismiss
    let profile: SharedProfile
    let add: () -> Void

    var body: some View {
        NavigationStack {
            Form {
                Section("Shared measurements") {
                    LabeledContent("Garment", value: profile.skirt ? "Skirt" : "Bodice")
                    ForEach(fieldsFor(profile.skirt ? .skirt : .bodice), id: \.key) { f in LabeledContent(f.label, value: fmt(profile.measurements[f.key], 16) + "\"") }
                    LabeledContent("Round to", value: "1/\(profile.den)\"")
                    LabeledContent("Front darts", value: profile.removeSecondDart ? "Pattern 2 · one" : "Pattern 1 · two")
                }
                Button("Add as a new client") { add() }.accessibilityIdentifier("share-add")
            }
            .navigationTitle(profile.name)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        }
    }
}
