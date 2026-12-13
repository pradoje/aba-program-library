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

    @State private var tab: Tab = .protocolSteps
    @State private var showingPDF = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                ProgramHeader(program: program)

                Picker("Section", selection: $tab) {
                    ForEach(Tab.allCases) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)

                switch tab {
                case .protocolSteps: ProtocolView(program: program)
                case .simplified: SimplifiedProtocolView(program: program)
                case .sources: SourcesView(sources: program.sources)
                }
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
                .accessibilityHint("Choose the regular or simplified protocol")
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
                .foregroundStyle(Color.accentColor)

            if showTags && !program.assessmentTags.isEmpty {
                AssessmentTagsCard(tags: program.assessmentTags)
            }

            HStack(spacing: 10) {
                ReviewBadge(status: program.status)
                Text("v\(program.version)").font(.caption).foregroundStyle(.secondary)
                StudiesLabel(program: program)
            }

            MarkdownText(program.summary)
                .font(.body)

            Label(program.disclaimer, systemImage: "exclamationmark.shield.fill")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Theme.reviewedForeground)
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Theme.reviewedBackground, in: RoundedRectangle(cornerRadius: 10, style: .continuous))

            if let note = program.pendingDefaultsNote {
                Label(note, systemImage: "clock")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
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
