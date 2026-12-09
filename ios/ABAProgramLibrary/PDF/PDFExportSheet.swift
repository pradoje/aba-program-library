import SwiftUI
import PDFKit
import ProgramKit

/// Preview of the exported PDF with Done and Share (share sheet: Files, AirDrop, Mail, Print…).
struct PDFExportSheet: View {
    /// One program (program page) or several (Report tab, one combined PDF).
    let programs: [Program]
    @Environment(\.dismiss) private var dismiss
    @State private var fileURL: URL?
    @State private var failed = false

    init(program: Program) { programs = [program] }
    init(programs: [Program]) { self.programs = programs }

    private var fileName: String { ProtocolPDFRenderer.fileName(for: programs) }

    var body: some View {
        NavigationStack {
            Group {
                if let fileURL {
                    PDFKitView(url: fileURL)
                        .accessibilityLabel("Preview of \(fileName)")
                } else if failed {
                    ContentUnavailableView("Couldn't make the PDF", systemImage: "exclamationmark.triangle",
                                           description: Text("Please try again."))
                } else {
                    ProgressView("Preparing PDF…")
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color(.systemGroupedBackground))
            .navigationTitle("Export PDF")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Done") { dismiss() }
                }
                ToolbarItem(placement: .primaryAction) {
                    if let fileURL {
                        ShareLink(item: fileURL) { Text("Share") }
                    }
                }
            }
        }
        .task {
            do { fileURL = try ProtocolPDFRenderer.render(programs) } catch { failed = true }
        }
    }
}

struct PDFKitView: UIViewRepresentable {
    let url: URL

    func makeUIView(context: Context) -> PDFView {
        let view = PDFView()
        view.autoScales = true
        view.displayMode = .singlePageContinuous
        view.backgroundColor = .systemGroupedBackground
        view.document = PDFDocument(url: url)
        return view
    }

    func updateUIView(_ view: PDFView, context: Context) {
        if view.document?.documentURL != url { view.document = PDFDocument(url: url) }
    }
}

#Preview {
    PDFExportSheet(program: ProgramStore.previewProgram)
}
