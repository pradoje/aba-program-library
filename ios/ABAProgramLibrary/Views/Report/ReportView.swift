import SwiftUI
import ProgramKit

/// The Program Sets tab: put several programs together, such as every program in a progress report,
/// and read all their protocols on one page. (Named "Report" at first; the code and the stored list
/// keep that name so saved lists still work.)
/// Only program ids are kept on the device; nothing about the client is stored.
struct ReportView: View {
    var body: some View {
        NavigationStack {
            ReportScreen()
                .programDestinations()
        }
    }
}

/// iPhone (and narrow iPad): contents list and every protocol in one scroll.
struct ReportScreen: View {
    @Environment(ProgramStore.self) private var store
    @State private var jumpTo: String?

    var body: some View {
        Group {
            if store.reportPrograms.isEmpty {
                ReportEmptyView()
            } else {
                ReportProtocolsScroll(programs: store.reportPrograms, showContents: true, jumpTo: $jumpTo)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Program Sets")
        .reportActions()
    }
}

/// Every protocol in the report, one after another, in the user's order.
struct ReportProtocolsScroll: View {
    let programs: [Program]
    let showContents: Bool
    @Binding var jumpTo: String?

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 28) {
                    if showContents {
                        ReportContentsCard(programs: programs) { jumpTo = $0.id }
                            .id(ReportContentsCard.anchorID)
                    }
                    ForEach(Array(programs.enumerated()), id: \.element.id) { index, program in
                        ReportProgramSection(program: program, number: index + 1, total: programs.count,
                                             showsBackToTop: showContents) {
                            jumpTo = ReportContentsCard.anchorID
                        }
                        .id(program.id)
                    }
                }
                .padding(16)
                .frame(maxWidth: 820)
                .frame(maxWidth: .infinity)
            }
            .onChange(of: jumpTo) { _, target in
                guard let target else { return }
                withAnimation { proxy.scrollTo(target, anchor: .top) }
                jumpTo = nil
            }
        }
    }
}

/// Numbered list of the report's programs; tapping one scrolls to its protocol.
struct ReportContentsCard: View {
    static let anchorID = "report-contents"
    let programs: [Program]
    let onSelect: (Program) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(programs.count == 1 ? "1 program in this set" : "\(programs.count) programs in this set")
                .font(.headline)
                .accessibilityAddTraits(.isHeader)
            ForEach(Array(programs.enumerated()), id: \.element.id) { index, program in
                Button { onSelect(program) } label: {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text("\(index + 1).").monospacedDigit().foregroundStyle(.secondary)
                        Text(program.title).foregroundStyle(Theme.accent)
                        Spacer(minLength: 0)
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityHint("Scrolls to this protocol")
            }
            Label(Program.supervisionDisclaimer, systemImage: "exclamationmark.shield.fill")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(Theme.accent)
                .padding(.top, 4)
        }
        .card()
    }
}

/// One program in the report: the same header and protocol as the program page, sources folded away.
struct ReportProgramSection: View {
    @Environment(ProgramStore.self) private var store
    let program: Program
    let number: Int
    let total: Int
    let showsBackToTop: Bool
    let backToTop: () -> Void
    @State private var showSources = false

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack {
                Text("Program \(number) of \(total)")
                    .font(.footnote.weight(.semibold))
                    .textCase(.uppercase)
                    .foregroundStyle(.secondary)
                Spacer()
                if showsBackToTop {
                    Button("Contents", systemImage: "arrow.up", action: backToTop)
                        .labelStyle(.iconOnly)
                        .frame(minWidth: 44, minHeight: 44)
                        .accessibilityLabel("Back to contents")
                }
                Menu {
                    Button(role: .destructive) { store.toggleInReport(program) } label: {
                        Label("Remove from set", systemImage: "minus.circle")
                    }
                } label: {
                    Image(systemName: "ellipsis.circle")
                        .imageScale(.large)
                        .frame(minWidth: 44, minHeight: 44)
                }
                .accessibilityLabel("Options for \(program.title)")
            }
            .padding(.bottom, -8)

            ProgramHeader(program: program)
            ProtocolView(program: program)

            DisclosureGroup(isExpanded: $showSources) {
                SourcesView(program: program).padding(.top, 8)
            } label: {
                Text("Sources (\(program.sources.count))").font(.headline)
            }
            .card()
        }
        .padding(.top, number == 1 ? 0 : 8)
        .overlay(alignment: .top) {
            if number > 1 {
                Rectangle().fill(Theme.accent.opacity(0.35)).frame(height: 2).offset(y: -14)
            }
        }
    }
}

struct ReportEmptyView: View {
    @Environment(ProgramStore.self) private var store
    @Environment(ReportSheets.self) private var sheets

    var body: some View {
        ContentUnavailableView {
            Label("No programs yet", systemImage: "list.bullet.clipboard")
        } description: {
            Text("Put several programs together, such as every program in a progress report, to see all their protocols on one page.")
        } actions: {
            Button("Add programs") { sheets.showingPicker = true }
                .buttonStyle(.borderedProminent)
                .foregroundStyle(Theme.onAccent)
            Button("Paste a list of program names") { sheets.showingPaste = true }
            if !store.savedPrograms.isEmpty {
                Button("Add saved programs") { store.addToReport(store.savedPrograms) }
            }
        }
    }
}

/// Which report sheet is open. Shared by the toolbar and the empty-state buttons.
@MainActor
@Observable
final class ReportSheets {
    var showingPicker = false
    var showingPaste = false
    var showingPDF = false
    var confirmingClear = false
    var share: ShareFile?
    var shareFailed = false
}

/// A file to hand to the system share sheet.
struct ShareFile: Identifiable {
    let url: URL
    var id: URL { url }
}

/// The system share sheet (Mail, Messages, AirDrop, Files, Print…).
struct ActivityView: UIViewControllerRepresentable {
    let items: [Any]

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

/// Toolbar (Add, Paste, Export PDF, Clear) and the sheets behind it.
struct ReportActions: ViewModifier {
    @Environment(ProgramStore.self) private var store
    @State private var sheets = ReportSheets()

    func body(content: Content) -> some View {
        @Bindable var bound = sheets
        content
            .environment(sheets)
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Menu {
                        Button("Paste a list of program names", systemImage: "doc.on.clipboard") { sheets.showingPaste = true }
                        Button("Add saved programs", systemImage: "bookmark") { store.addToReport(store.savedPrograms) }
                            .disabled(store.savedPrograms.isEmpty)
                        Button("Preview PDF", systemImage: "doc.richtext") { sheets.showingPDF = true }
                            .disabled(store.reportPrograms.isEmpty)
                        Button("Clear set", systemImage: "trash", role: .destructive) { sheets.confirmingClear = true }
                            .disabled(store.reportPrograms.isEmpty)
                    } label: {
                        Image(systemName: "ellipsis.circle")
                    }
                    .accessibilityLabel("More program set options")
                    Menu {
                        Section("Share as one PDF") {
                            Button("Regular protocols", systemImage: "doc.text") { share(.regular) }
                            Button("Simplified protocols", systemImage: "list.number") { share(.simplified) }
                            Button("Short handouts", systemImage: "doc.plaintext") { share(.handout) }
                        }
                    } label: {
                        Image(systemName: "square.and.arrow.up")
                    }
                    .disabled(store.reportPrograms.isEmpty)
                    .accessibilityLabel("Share program set")
                    .accessibilityHint("Shares every protocol in the set as one PDF: regular, simplified or short handouts")
                    Button { sheets.showingPicker = true } label: { Image(systemName: "plus") }
                        .accessibilityLabel("Add programs")
                }
            }
            .sheet(isPresented: $bound.showingPicker) { ReportPickerSheet() }
            .sheet(isPresented: $bound.showingPaste) { ReportPasteSheet() }
            .sheet(isPresented: $bound.showingPDF) { PDFExportSheet(programs: store.reportPrograms) }
            .sheet(item: $bound.share) { file in
                ActivityView(items: [file.url])
                    .presentationDetents([.medium, .large])
                    .ignoresSafeArea()
            }
            .alert("Couldn't make the PDF", isPresented: $bound.shareFailed) {
                Button("OK", role: .cancel) {}
            } message: {
                Text("Please try again.")
            }
            .confirmationDialog("Remove every program from this set?", isPresented: $bound.confirmingClear,
                                titleVisibility: .visible) {
                Button("Clear set", role: .destructive) { store.clearReport() }
            }
    }
}

extension ReportActions {
    /// Makes the combined PDF (same as Preview PDF) in the chosen version and opens the share sheet with it.
    /// Programs without a simplified version use their regular protocol in the simplified PDF.
    @MainActor
    private func share(_ version: ProtocolVersion) {
        do {
            sheets.share = ShareFile(url: try ProtocolPDFRenderer.render(store.reportPrograms, version: version))
        } catch {
            sheets.shareFailed = true
        }
    }
}

extension View {
    func reportActions() -> some View { modifier(ReportActions()) }
}

#Preview("Empty") {
    ReportView()
        .environment(ProgramStore.preview)
}

/// Program page toolbar button: adds the program to (or removes it from) the report.
struct ReportToggleButton: View {
    @Environment(ProgramStore.self) private var store
    let program: Program

    var body: some View {
        let inReport = store.isInReport(program)
        Button { store.toggleInReport(program) } label: {
            Image(systemName: inReport ? "list.bullet.clipboard.fill" : "list.bullet.clipboard")
        }
        .accessibilityLabel(inReport ? "Remove from program set" : "Add to program set")
        .sensoryFeedback(.selection, trigger: inReport)
    }
}

// MARK: iPad split view

/// Middle column on iPad: the report's programs in order. Tapping one scrolls the protocols on the right.
struct ReportListPane: View {
    @Environment(ProgramStore.self) private var store
    let onSelect: (Program) -> Void

    var body: some View {
        Group {
            if store.reportPrograms.isEmpty {
                ReportEmptyView()
            } else {
                List {
                    Section {
                        ForEach(Array(store.reportPrograms.enumerated()), id: \.element.id) { index, program in
                            Button { onSelect(program) } label: {
                                HStack(alignment: .firstTextBaseline, spacing: 8) {
                                    Text("\(index + 1).").monospacedDigit().foregroundStyle(.secondary)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(program.title).foregroundStyle(.primary)
                                        Text(program.metaLine).font(.caption).foregroundStyle(.secondary)
                                    }
                                }
                            }
                        }
                        .onMove { store.moveInReport(fromOffsets: $0, toOffset: $1) }
                        .onDelete { store.removeFromReport(atOffsets: $0) }
                    } header: {
                        Text(store.reportPrograms.count == 1 ? "1 program" : "\(store.reportPrograms.count) programs")
                    } footer: {
                        Text(Program.supervisionDisclaimer)
                    }
                }
                .listStyle(.insetGrouped)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Program Sets")
        .reportActions()
    }
}

/// Detail column on iPad: every protocol in the report.
struct ReportDetailPane: View {
    @Environment(ProgramStore.self) private var store
    @Binding var jumpTo: String?

    var body: some View {
        Group {
            if store.reportPrograms.isEmpty {
                ContentUnavailableView("No programs in the set", systemImage: "list.bullet.clipboard",
                                       description: Text("Tap + to add programs."))
            } else {
                ReportProtocolsScroll(programs: store.reportPrograms, showContents: false, jumpTo: $jumpTo)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(.systemGroupedBackground))
        .navigationTitle("All protocols")
        .navigationBarTitleDisplayMode(.inline)
    }
}
