import SwiftUI
import ProgramKit

/// The Simplified tab: the plain-language version of the protocol for behavior technicians.
struct SimplifiedProtocolView: View {
    let program: Program

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if program.hasSimplifiedProtocol {
                Label("Plain-language steps for behavior technicians. Ask your BCBA before changing any step.",
                      systemImage: "person.fill.checkmark")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 4)
                ForEach(Array(program.simplifiedParts.enumerated()), id: \.offset) { _, part in
                    if part.title.isEmpty {
                        MarkdownBlocksView(part.markdown).card()
                    } else {
                        ProtocolSection(part.title) { MarkdownBlocksView(part.markdown) }
                    }
                }
                ReviewedLine(program: program)
            } else {
                ContentUnavailableView {
                    Label("No simplified version yet", systemImage: "text.badge.checkmark")
                } description: {
                    Text("Use the Protocol tab for now. A plain-language version for behavior technicians is on the way.")
                }
                .card()
            }
        }
    }
}

#Preview {
    ScrollView {
        SimplifiedProtocolView(program: ProgramStore.previewProgram).padding()
    }
    .background(Color(.systemGroupedBackground))
}
