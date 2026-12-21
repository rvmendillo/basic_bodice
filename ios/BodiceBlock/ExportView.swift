// Export: PDF (1:1 tiles), PNG and DXF-AAMA, shared with the system share sheet or printed.
import SwiftUI
import UIKit
import BodiceKit

struct ExportView: View {
    @Environment(DraftModel.self) private var model
    @State private var files: [URL] = []
    @State private var failure: String?

    var body: some View {
        Form {
            if let b = model.block {
                Section {
                    Button("Make PDF, PNG and DXF") { make(b) }
                    ForEach(files, id: \.self) { url in
                        ShareLink(item: url) { Label(url.lastPathComponent, systemImage: "doc") }
                    }
                } footer: {
                    Text("Print the PDF at 100% (Actual size) and check the 1 inch square before cutting.")
                }
                Section {
                    Button("Print") { printPDF(b) }
                }
                if let f = failure { Section { Text(f).foregroundStyle(.red) } }
            } else {
                Text(model.error ?? "No draft").foregroundStyle(.red)
            }
        }
        .navigationTitle("Export")
        .onChange(of: model.block?.steps) { files = [] }
    }

    private var title: String { "\(model.garment == .skirt ? "Basic Skirt Block" : "Basic Bodice Block") - \(model.profileName)" }

    private func make(_ b: Block) {
        do {
            files = [
                try Exporter.file(Exporter.pdf(b, title: title), name: model.fileStem + ".pdf"),
                try Exporter.file(Exporter.png(b), name: model.fileStem + ".png"),
                try Exporter.file(Exporter.dxf(b, size: ""), name: model.fileStem + ".dxf"),
            ]
            failure = nil
        } catch {
            failure = "Could not write the files: \(error.localizedDescription)"
        }
    }

    private func printPDF(_ b: Block) {
        let info = UIPrintInfo(dictionary: nil)
        info.outputType = .general
        info.jobName = title
        let pc = UIPrintInteractionController.shared
        pc.printInfo = info
        pc.printingItem = Exporter.pdf(b, title: title)
        pc.present(animated: true)
    }
}
