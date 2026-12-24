import SwiftUI
import ProgramKit

struct ProgramDetailView: View {
    let program: Program

    enum Tab: String, CaseIterable, Identifiable {
        case protocolSteps = "Protocol"
        case simplified = "Simplified"
        case sources = "Sources"
        var id: String { rawValue }
    }

    @State private var tab: Tab
    @State private var showingPDF = false

    /// Opens on the version last chosen, Protocol or Simplified.
    init(program: Program) {
        self.program = program
        _tab = State(initialValue: UserDefaults.standard.bool(forKey: SettingsKey.opensSimplified) ? .simplified : .protocolSteps)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                ProgramHeader(program: program)

                Picker("Section", selection: $tab) {
                    ForEach(Tab.allCases) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                .onChange(of: tab) { _, new in
                    if new != .sources { UserDefaults.standard.set(new == .simplified, forKey: SettingsKey.opensSimplified) }
                }

                switch tab {
                case .protocolSteps:
                    ProtocolView(program: program)
                    if !program.teachFirst.isEmpty || !program.teachNext.isEmpty { TeachingOrderCard(program: program) }
                case .simplified: SimplifiedProtocolView(program: program)
                case .sources: SourcesView(program: program)
                }
                ProgramActionsCard(program: program)
            }
            .padding(16)
            .frame(maxWidth: 760)   // readable line length on iPad; no effect on iPhone widths
            .frame(maxWidth: .infinity)
        }
        .background(Color(.systemGroupedBackground))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                Button {
                    showingPDF = true
                } label: {
                    Image(systemName: "square.and.arrow.up")
                }
                .accessibilityLabel("Export protocol as PDF")
                .accessibilityHint("Choose the regular protocol, the simplified protocol or a short handout")
                ReportToggleButton(program: program)
                BookmarkButton(program: program)
            }
        }
        .sheet(isPresented: $showingPDF) {
            PDFExportSheet(program: program, version: tab == .simplified ? .simplified : .regular)
        }
    }
}

struct ProgramHeader: View {
    let program: Program
    @AppStorage(SettingsKey.showAssessmentTags) private var showTags = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(program.title)
                .font(.title2.bold())
                .accessibilityAddTraits(.isHeader)
            Text(program.metaLine)
                .font(.subheadline)
                .foregroundStyle(Theme.accent)

            if showTags && !program.assessmentTags.isEmpty {
                AssessmentTagsCard(tags: program.assessmentTags)
            }

            FlowLayout(spacing: 10) {
                ReviewBadge(program: program)
                Text("v\(program.version)").font(.caption).foregroundStyle(.secondary)
            }

            Label(program.disclaimer, systemImage: "exclamationmark.shield.fill")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Theme.reviewedForeground)
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Theme.reviewedBackground, in: RoundedRectangle(cornerRadius: 10, style: .continuous))

            if let note = program.reReviewNote {
                VStack(alignment: .leading, spacing: 6) {
                    Label(note, systemImage: "clock")
                    Link("Read why", destination: LibrarySettings.page("how-programs-are-made.html"))
                }
                .font(.footnote)
                .foregroundStyle(.secondary)
            }

            if let note = program.pendingDefaultsNote {
                Label(note, systemImage: "clock")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }

            MarkdownText(program.summary)
                .font(.body)

            DisclosureGroup("Review and research details") {
                VStack(alignment: .leading, spacing: 6) {
                    Text(program.reviewExplanation).foregroundStyle(.secondary)
                    Link("How review works", destination: LibrarySettings.page("how-programs-are-made.html"))
                    StudiesLabel(program: program)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.top, 6)
            }
            .font(.footnote)
        }
    }
}

/// Credit and corrections for one program, as on its website page.
struct ProgramActionsCard: View {
    @Environment(ProgramStore.self) private var store
    let program: Program

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            CopyButton(title: "Copy attribution", text: program.attribution)
                .accessibilityHint("Copies a credit line with the program's title, version and licence")
            if let email = AppConfig.contactEmail, let url = program.correctionEmail(to: email) {
                Link(destination: url) { Label("Report a problem by email", systemImage: "envelope") }
            }
            if let url = store.library.correctionURL(for: program) {
                Link(destination: url) { Label("Report a problem on GitHub (public)", systemImage: "arrow.up.right.square") }
            }
            Text("Describe the protocol problem only. Never include client details.")
                .font(.footnote)
                .foregroundStyle(.secondary)
        }
        .font(.subheadline.weight(.medium))
        .card()
    }
}

struct AssessmentTagsCard: View {
    let tags: [AssessmentTag]

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Assessment tags")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.secondary)
            FlowLayout(spacing: 6) {
                ForEach(tags, id: \.self) { Chip(text: $0.label) }
            }
        }
        .card()
    }
}

#Preview {
    NavigationStack {
        ProgramDetailView(program: ProgramStore.previewProgram)
    }
    .environment(ProgramStore.preview)
}
