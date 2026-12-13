import SwiftUI
import UIKit
import ProgramKit

/// The Sources tab: one card per cited study, with links and "Copy citation" (APA).
struct SourcesView: View {
    let sources: [Source]

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            ForEach(sources, id: \.self) { SourceCard(source: $0) }
            Text("Summaries are original. Read the full articles on the publisher's site.")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .padding(.horizontal, 4)
        }
    }
}

struct SourceCard: View {
    let source: Source
    @State private var copied = false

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
        Button {
            UIPasteboard.general.string = source.apaCitation
            copied = true
            Task {
                try? await Task.sleep(for: .seconds(1.8))
                copied = false
            }
        } label: {
            Label(copied ? "Copied" : "Copy citation", systemImage: copied ? "checkmark" : "doc.on.doc")
        }
        .buttonStyle(.borderless)
        .sensoryFeedback(.success, trigger: copied) { _, new in new }
        .accessibilityHint("Copies the APA citation")
    }
}

#Preview {
    ScrollView {
        SourcesView(sources: ProgramStore.previewProgram.sources).padding()
    }
    .background(Color(.systemGroupedBackground))
}
