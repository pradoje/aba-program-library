import SwiftUI
import ProgramKit

/// The Protocol tab: every section of the program, in the order of the program template.
struct ProtocolView: View {
    let program: Program

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            ProtocolSection("Goal") { MarkdownBlocksView(program.goal) }
            ProtocolSection("Prerequisites") { BulletList(items: program.prerequisites) }
            ProtocolSection("Materials") { BulletList(items: program.materials) }
            ProtocolSection("Teaching procedure") { MarkdownBlocksView(program.teachingProcedure) }
            ProtocolSection("Prompting strategy") { MarkdownBlocksView(program.promptingStrategy) }
            ProtocolSection("Error correction") { MarkdownBlocksView(program.errorCorrection) }
            ProtocolSection("Reinforcement") { MarkdownBlocksView(program.reinforcement) }
            ProtocolSection("Mastery criteria") { MarkdownText(program.masteryCriteria) }
            ProtocolSection("Generalization") { MarkdownBlocksView(program.generalization) }
            ProtocolSection("Example targets") {
                FlowLayout { ForEach(program.targets, id: \.self) { Chip(text: $0) } }
            }
            ReviewedLine(program: program)
        }
    }
}

struct ProtocolSection<Content: View>: View {
    let title: String
    let content: Content

    init(_ title: String, @ViewBuilder content: () -> Content) {
        self.title = title
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title)
                .font(.headline)
                .accessibilityAddTraits(.isHeader)
            content
                .font(.body)
        }
        .card()
    }
}

struct ReviewedLine: View {
    let program: Program

    var body: some View {
        // A pending review shows its status, never "Reviewed by pending".
        Text(program.status == .reviewed
             ? "Review status: reviewed by \(program.reviewedBy) on \(program.reviewedDate). Covers version \(program.version)."
             : "Review status: BCBA review pending. Version \(program.version).")
            .font(.footnote)
            .foregroundStyle(.secondary)
            .padding(.horizontal, 4)
    }
}

#Preview {
    ScrollView {
        ProtocolView(program: ProgramStore.previewProgram).padding()
    }
    .background(Color(.systemGroupedBackground))
}
