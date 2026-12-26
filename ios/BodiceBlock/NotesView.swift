// The Notes tab (story 9.2): register this app (a request code to approve on the web), then open the class notes with
// Face ID. The notes are dropped as soon as the app leaves the foreground.
import SwiftUI
import UIKit
import NotesKit

struct NotesView: View {
    @State private var store = NotesStore()
    @State private var name = ""
    @State private var owner = ""
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        List {
            switch store.phase {
            case .new:
                register
            case .asked, .closed:
                waiting
            case .open:
                notes
            case .failed(let why):
                Section { Text(why).foregroundStyle(.red) }
                waiting
            }
        }
        .navigationTitle("Class notes")
        .toolbar {
            if store.phase == .open { Button("Close") { store.close() } }
        }
        .onChange(of: scenePhase) { _, phase in if phase != .active { store.close() } }
    }

    private var register: some View {
        Section {
            TextField("Name (e.g. Bea's iPhone app)", text: $name)
            TextField("Owner (optional)", text: $owner)
            Button("Register this app") { Task { await store.register(name: name.isEmpty ? "iPhone app" : name, owner: owner) } }
        } header: { Text("Register this app") } footer: {
            Text("This app makes its own key, which only Face ID on this iPhone can use. Its request code is approved on a device that already opens the notes, like any new device.")
        }
    }

    @ViewBuilder private var waiting: some View {
        if let code = store.code {
            Section {
                Text(code).font(.footnote.monospaced()).textSelection(.enabled).lineLimit(4)
                Text("Safety code \(Vault.safetyCode(code)): the approving device must show the same code.")
                    .font(.subheadline.weight(.semibold)).accessibilityIdentifier("request-safety")
                if let exp = Vault.requestExpiry(code), exp < Date().addingTimeInterval(24 * 3600) {
                    Text(exp < Date() ? "This request has expired (requests last 7 days): renewing it…" : "This request expires soon: renewing it…")
                        .foregroundStyle(.orange)
                        .task { await store.renew() } // the same key, new dates: one tap less
                }
                Button("Renew the request") { Task { await store.renew() } }
                ShareLink(item: code) { Label("Share the request code", systemImage: "square.and.arrow.up") }
                Button { UIPasteboard.general.string = code } label: { Label("Copy", systemImage: "doc.on.doc") }
            } header: { Text("Request code") } footer: {
                Text("On an approved device: Class notes › Approve a registration, paste it, approve, and publish. Then open the notes here.")
            }
        }
        Section {
            Button { Task { await store.open() } } label: { Label("Open the notes with Face ID", systemImage: "faceid") }
                .disabled(store.busy)
            Button("Register again (a new key)", role: .destructive) { Task { await store.register(name: name.isEmpty ? "iPhone app" : name, owner: owner) } }
        }
    }

    @ViewBuilder private var notes: some View {
        ForEach(Array(store.items.enumerated()), id: \.offset) { _, item in
            Section {
                if item.type == "text/markdown" {
                    MarkdownText(text: String(decoding: item.data, as: UTF8.self))
                } else if let image = UIImage(data: item.data) {
                    Image(uiImage: image).resizable().scaledToFit().accessibilityLabel(item.caption)
                }
            } footer: { Text(item.caption) }
        }
    }
}

/// The typed notes' Markdown, drawn simply: headings, bullets and paragraphs, with inline bold and italics.
struct MarkdownText: View {
    let text: String

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            ForEach(Array(text.components(separatedBy: "\n").enumerated()), id: \.offset) { _, line in
                if line.hasPrefix("# ") {
                    Text(inline(line.dropFirst(2))).font(.title2.bold())
                } else if line.hasPrefix("## ") {
                    Text(inline(line.dropFirst(3))).font(.headline)
                } else if line.hasPrefix("### ") {
                    Text(inline(line.dropFirst(4))).font(.subheadline.bold())
                } else if line.hasPrefix("- ") || line.hasPrefix("* ") {
                    HStack(alignment: .firstTextBaseline, spacing: 6) { Text("•"); Text(inline(line.dropFirst(2))) }
                } else if !line.trimmingCharacters(in: .whitespaces).isEmpty {
                    Text(inline(line[...]))
                }
            }
        }
    }

    private func inline(_ s: Substring) -> AttributedString {
        (try? AttributedString(markdown: String(s))) ?? AttributedString(String(s))
    }
}
