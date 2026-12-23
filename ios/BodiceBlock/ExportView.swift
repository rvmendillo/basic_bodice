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
        .onChange(of: model.styleId) { files = [] }
    }

    private var title: String { model.title }

    private func make(_ b: Block) {
        let d = BlockDrawing(block: b, styled: model.styled)
        do {
            files = [
                try Exporter.file(Exporter.pdf(d, title: title), name: model.fileStem + ".pdf"),
                try Exporter.file(Exporter.png(d), name: model.fileStem + ".png"),
                try Exporter.file(Exporter.dxf(b, styled: model.styled, size: ""), name: model.fileStem + ".dxf"),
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
        pc.printingItem = Exporter.pdf(BlockDrawing(block: b, styled: model.styled), title: title)
        pc.present(animated: true)
    }
}
