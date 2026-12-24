import SwiftUI
import ProgramKit

/// The Protocol tab: every section of the program, in the order of the program template.
struct ProtocolView: View {
    let program: Program

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            ProtocolSection("Goal") { GoalText(program: program) }
            if let text = program.whenNotToUse {
                ProtocolSection("When not to use this") { MarkdownBlocksView(text) }
            }
            ProtocolSection("Prerequisites") { BulletList(items: program.prerequisites) }
            ProtocolSection("Materials") { BulletList(items: program.materials) }
            ProtocolSection("Teaching procedure") { MarkdownBlocksView(program.teachingProcedure) }
            ProtocolSection("Prompting strategy") { MarkdownBlocksView(program.promptingStrategy) }
            ProtocolSection("Error correction") { MarkdownBlocksView(program.errorCorrection) }
            if let text = program.assentAndStopping {
                ProtocolSection("Assent and stopping") { MarkdownBlocksView(text) }
            }
            ProtocolSection("Reinforcement") { MarkdownBlocksView(program.reinforcement) }
            ProtocolSection("Mastery criteria") { MarkdownText(program.masteryCriteria) }
            ProtocolSection("Generalization") { MarkdownBlocksView(program.generalization) }
            ProtocolSection("Example targets") {
                FlowLayout { ForEach(program.targets, id: \.self) { Chip(text: $0) } }
            }
            if !program.bcbaParts.isEmpty { BCBASections(parts: program.bcbaParts, summary: program.bcbaSummary) }
            ReviewedLine(program: program)
        }
    }
}

/// "Teach first" and "Teach next": links to other programs in a suggested order. Not in the PDF, as on
/// the website. Programs that are not published are listed without a link.
struct TeachingOrderCard: View {
    @Environment(ProgramStore.self) private var store
    let program: Program

    var body: some View {
        ProtocolSection("What to teach first and next") {
            Text(TeachingOrderLink.note).font(.footnote).foregroundStyle(.secondary)
            list("Teach first", program.teachFirst)
            list("Teach next", program.teachNext)
        }
    }

    @ViewBuilder
    private func list(_ heading: String, _ links: [TeachingOrderLink]) -> some View {
        if !links.isEmpty {
            Text(heading).font(.subheadline.weight(.semibold)).accessibilityAddTraits(.isHeader)
            ForEach(links, id: \.self) { link in
                VStack(alignment: .leading, spacing: 2) {
                    if let slug = link.slug, let target = store.programs.first(where: { $0.slug == slug }) {
                        ProgramLink(program: target) { Text(link.displayTitle).multilineTextAlignment(.leading) }
                    } else {
                        Text(link.displayTitle)
                    }
                    Text(link.detail).font(.footnote).foregroundStyle(.secondary)
                }
            }
        }
    }
}

/// The optional "For the BCBA" sections, closed until someone opens them.
struct BCBASections: View {
    let parts: [SimplifiedProtocol.Part]
    let summary: String

    var body: some View {
        DisclosureGroup {
            VStack(alignment: .leading, spacing: 16) {
                ForEach(Array(parts.enumerated()), id: \.offset) { _, part in
                    VStack(alignment: .leading, spacing: 8) {
                        if !part.title.isEmpty {
                            Text(part.title)
                                .font(.headline)
                                .accessibilityAddTraits(.isHeader)
                        }
                        MarkdownBlocksView(part.markdown)
                    }
                }
            }
            .font(.body)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, 10)
        } label: {
            VStack(alignment: .leading, spacing: 4) {
                Text("For the BCBA").font(.headline)
                Text(summary)
                    .font(.footnote)
                    .foregroundStyle(Color.secondary)   // .secondary here is a pale tint, hard to read
            }
        }
        .card()
    }
}

/// The goal, with its "How this fits the research" note collapsed (same words) so the teaching steps
/// are closer to the top.
struct GoalText: View {
    let program: Program

    var body: some View {
        let parts = program.goalParts
        MarkdownBlocksView(parts.goal)
        if let note = parts.researchNote {
            DisclosureGroup("How this fits the research") {
                MarkdownBlocksView(note).padding(.top, 6)
            }
            .font(.subheadline)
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
        VStack(alignment: .leading, spacing: 8) {
            Text("Review status: " + program.reviewStatusLine)
            if !program.reviewHistory.isEmpty {
                DisclosureGroup("Review history (\(program.reviewHistory.count) earlier)") {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Earlier reviews covered earlier versions only.")
                        Link("About the December 2026 approvals", destination: LibrarySettings.page("how-programs-are-made.html"))
                        ForEach(program.reviewHistory, id: \.self) { review in
                            Text(historyLine(review))
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.top, 6)
                }
            }
        }
        .font(.footnote)
        .foregroundStyle(.secondary)
        .padding(.horizontal, 4)
    }

    private func historyLine(_ review: EarlierReview) -> String {
        var line = "Version \(review.version), reviewed by \(review.reviewedBy) on \(review.reviewedDate)."
        if let note = review.note { line += " Note recorded with that review: “\(note)”" }
        if let after = program.followUp(to: review) { line += " \(after)" }
        return line
    }
}

#Preview {
    ScrollView {
        ProtocolView(program: ProgramStore.previewProgram).padding()
    }
    .background(Color(.systemGroupedBackground))
}
