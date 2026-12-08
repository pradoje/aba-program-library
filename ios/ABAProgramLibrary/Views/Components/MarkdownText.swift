import SwiftUI
import ProgramKit

/// Text with inline Markdown (**bold**, *italic*, `code`) and review markers
/// ("[PLACEHOLDER…]", "[REVIEW…]") highlighted in yellow, as in the mockup.
struct MarkdownText: View {
    let source: String

    init(_ source: String) {
        self.source = source
    }

    var body: some View {
        Text(Self.attributed(source))
    }

    static func attributed(_ source: String) -> AttributedString {
        var text = (try? AttributedString(
            markdown: source,
            options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace)
        )) ?? AttributedString(source)

        let plain = String(text.characters)
        for range in ReviewMarkers.ranges(in: plain) {
            let offset = plain.distance(from: plain.startIndex, to: range.lowerBound)
            let length = plain.distance(from: range.lowerBound, to: range.upperBound)
            let start = text.index(text.startIndex, offsetByCharacters: offset)
            let end = text.index(start, offsetByCharacters: length)
            text[start..<end].backgroundColor = Theme.placeholderHighlight
            text[start..<end].foregroundColor = .black
        }
        return text
    }
}

/// A body section split into paragraphs, numbered steps and bullets.
struct MarkdownBlocksView: View {
    let blocks: [MarkdownBlock]

    init(_ markdown: String) {
        blocks = MarkdownBlocks.parse(markdown)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(Array(blocks.enumerated()), id: \.offset) { _, block in
                switch block {
                case .paragraph(let text):
                    MarkdownText(text)
                case .bullets(let items):
                    BulletList(items: items)
                case .numbered(let items):
                    VStack(alignment: .leading, spacing: 10) {
                        ForEach(items, id: \.self) { item in
                            NumberedRow(number: item.number, text: item.text)
                        }
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct BulletList: View {
    let items: [String]

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text("•").foregroundStyle(.secondary).accessibilityHidden(true)
                    MarkdownText(item)
                }
            }
        }
    }
}

struct NumberedRow: View {
    let number: Int
    let text: String
    @ScaledMetric private var badge: CGFloat = 24

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            Text("\(number)")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(Color.accentColor)
                .frame(width: badge, height: badge)
                .background(Color.accentColor.opacity(0.12), in: Circle())
                .accessibilityLabel("Step \(number)")
            MarkdownText(text)
        }
    }
}

#Preview {
    ScrollView {
        MarkdownBlocksView(ProgramStore.previewProgram.errorCorrection)
            .padding()
    }
}
