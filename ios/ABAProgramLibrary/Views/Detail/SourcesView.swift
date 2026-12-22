import SwiftUI
import UIKit
import ProgramKit

/// The Sources tab: one card per cited source, grouped by kind so primary evidence, reviews and
/// guidance are never mixed up, with links and "Copy citation" (APA).
struct SourcesView: View {
    let program: Program

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            (Text("Evidence at a glance: ").bold() + Text(program.studiesCitedLabel))
                .font(.subheadline)
                .padding(.horizontal, 4)
            ForEach(SourceKind.allCases, id: \.self) { kind in
                let sources = program.sources.filter { $0.kind == kind }
                if !sources.isEmpty {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("\(kind.heading) · \(sources.count)")
                            .font(.headline)
                            .accessibilityAddTraits(.isHeader)
                        Text(kind.note).font(.footnote).foregroundStyle(.secondary)
                    }
                    .padding(.horizontal, 4)
                    .padding(.top, 8)
                    ForEach(sources, id: \.self) { SourceCard(source: $0) }
                }
            }
            Text("Summaries are original. Read the full articles on the publisher's site.")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .padding(.horizontal, 4)
        }
    }
}

struct SourceCard: View {
    let source: Source

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(source.role)
                    .font(.caption.weight(.semibold))
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .foregroundStyle(source.isReview ? Theme.reviewRoleForeground : Theme.reviewedForeground)
                    .background(source.isReview ? Theme.reviewRoleBackground : Theme.reviewedBackground, in: Capsule())
                Spacer()
                MarkdownText(source.year).font(.caption).foregroundStyle(.secondary)
            }

            Text(source.title).font(.headline)

            Text(source.apaCitation)
                .font(.footnote)
                .foregroundStyle(.secondary)
                .textSelection(.enabled)

            if let evidence = source.evidenceLine {
                (Text("Evidence: ").bold() + Text(evidence))
                    .font(.subheadline)
                    .accessibilityElement(children: .combine)
            }
            if let note = source.evidenceNote {
                MarkdownText(note).font(.footnote).foregroundStyle(.secondary)
            }

            MarkdownText(source.summary).font(.subheadline)

            ViewThatFits(in: .horizontal) {
                HStack(spacing: 16) { actions }
                VStack(alignment: .leading, spacing: 10) { actions }
            }
            .font(.subheadline.weight(.medium))
            .padding(.top, 4)

            if let pubMed = source.pubMedURL {
                Link("Also on PubMed ›", destination: pubMed).font(.footnote)
            }
        }
        .card()
    }

    @ViewBuilder private var actions: some View {
        if let url = source.publisherURL {
            Link(destination: url) {
                Label("View on publisher site", systemImage: "arrow.up.right.square")
            }
        }
        CopyButton(title: "Copy citation", text: source.apaCitation)
            .accessibilityHint("Copies the APA citation")
    }
}

/// Copies text and says "Copied" for a moment.
struct CopyButton: View {
    let title: String
    let text: String
    @State private var copied = false

    var body: some View {
        Button {
            UIPasteboard.general.string = text
            copied = true
            Task {
                try? await Task.sleep(for: .seconds(1.8))
                copied = false
            }
        } label: {
            Label(copied ? "Copied" : title, systemImage: copied ? "checkmark" : "doc.on.doc")
        }
        .buttonStyle(.borderless)
        .sensoryFeedback(.success, trigger: copied) { _, new in new }
    }
}

#Preview {
    ScrollView {
        SourcesView(program: ProgramStore.previewProgram).padding()
    }
    .background(Color(.systemGroupedBackground))
}
