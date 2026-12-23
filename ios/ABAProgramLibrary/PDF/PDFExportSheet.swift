import SwiftUI
import PDFKit
import ProgramKit

/// Preview of the exported PDF with Done and Share (share sheet: Files, AirDrop, Mail, Print…).
/// A picker at the top switches between the regular protocol and the simplified one for behavior technicians.
struct PDFExportSheet: View {
    /// One program (program page) or several (Program Sets tab, one combined PDF).
    let programs: [Program]
    @Environment(\.dismiss) private var dismiss
    @State private var version: ProtocolVersion
    @State private var fileURL: URL?
    @State private var failed = false

    init(program: Program, version: ProtocolVersion = .regular) {
        programs = [program]
        _version = State(initialValue: version)
    }

    init(programs: [Program], version: ProtocolVersion = .regular) {
        self.programs = programs
        _version = State(initialValue: version)
    }

    private var fileName: String { ProtocolPDFRenderer.fileName(for: programs, version: version) }

    /// Programs that would fall back to the regular protocol in the simplified PDF or handout.
    private var missingSimplified: Int { programs.filter { !$0.hasSimplifiedProtocol }.count }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                VersionPicker(version: $version, missingSimplified: missingSimplified, total: programs.count)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 10)
                Divider()
                preview
            }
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
        .task(id: version) {
            fileURL = nil
            failed = false
            do { fileURL = try ProtocolPDFRenderer.render(programs, version: version) } catch { failed = true }
        }
    }

    private var preview: some View {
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
    }
}

/// Regular / Simplified / Handout choice for an export, with a line saying what each one contains.
struct VersionPicker: View {
    @Binding var version: ProtocolVersion
    var missingSimplified = 0
    var total = 1

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Picker("Protocol version", selection: $version) {
                Text("Regular").tag(ProtocolVersion.regular)
                Text("Simplified").tag(ProtocolVersion.simplified)
                Text("Handout").tag(ProtocolVersion.handout)
            }
            .pickerStyle(.segmented)
            Text(note)
                .font(.footnote)
                .foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private var note: String {
        guard version != .regular, missingSimplified > 0 else { return version.detail }
        if total == 1 { return "This program has no simplified version yet, so the regular protocol is used." }
        return "\(missingSimplified) of \(total) programs have no simplified version yet; their regular protocol is used."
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
