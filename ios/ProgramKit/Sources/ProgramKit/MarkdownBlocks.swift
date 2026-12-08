import Foundation

/// A block of a body section. Inline Markdown (**bold**, *italic*, `code`) stays in the text;
/// the app renders it with AttributedString and the PDF with `InlineMarkdown.html`.
public enum MarkdownBlock: Hashable, Sendable {
    case paragraph(String)
    case bullets([String])
    case numbered([NumberedItem])
}

public struct NumberedItem: Hashable, Sendable {
    public var number: Int
    public var text: String
    public init(number: Int, text: String) {
        self.number = number
        self.text = text
    }
}

public enum MarkdownBlocks {
    /// Splits section Markdown into paragraphs, bullet lists and numbered lists.
    /// Covers what program files use: blank-line paragraphs, "- " / "* " bullets and "1. " steps,
    /// with wrapped lines joined to the item or paragraph above.
    public static func parse(_ markdown: String) -> [MarkdownBlock] {
        var blocks: [MarkdownBlock] = []
        var paragraph: [String] = []
        var bullets: [String] = []
        var numbered: [NumberedItem] = []

        func flush() {
            if !paragraph.isEmpty { blocks.append(.paragraph(paragraph.joined(separator: " "))); paragraph = [] }
            if !bullets.isEmpty { blocks.append(.bullets(bullets)); bullets = [] }
            if !numbered.isEmpty { blocks.append(.numbered(numbered)); numbered = [] }
        }

        for raw in markdown.replacingOccurrences(of: "\r\n", with: "\n").components(separatedBy: "\n") {
            let line = raw.trimmingCharacters(in: .whitespaces)
            if line.isEmpty { flush(); continue }

            if let text = bulletText(line) {
                if bullets.isEmpty { flush() }
                bullets.append(text)
            } else if let item = numberedItem(line) {
                if numbered.isEmpty { flush() }
                numbered.append(item)
            } else if !bullets.isEmpty, raw.first == " " || raw.first == "\t" {
                bullets[bullets.count - 1] += " " + line
            } else if !numbered.isEmpty, raw.first == " " || raw.first == "\t" {
                numbered[numbered.count - 1].text += " " + line
            } else {
                if !bullets.isEmpty || !numbered.isEmpty { flush() }
                paragraph.append(line)
            }
        }
        flush()
        return blocks
    }

    static func bulletText(_ line: String) -> String? {
        for marker in ["- ", "* ", "• "] where line.hasPrefix(marker) {
            return String(line.dropFirst(marker.count)).trimmingCharacters(in: .whitespaces)
        }
        return nil
    }

    static func numberedItem(_ line: String) -> NumberedItem? {
        let digits = line.prefix(while: \.isNumber)
        guard !digits.isEmpty, digits.count <= 3, let n = Int(digits) else { return nil }
        let rest = line.dropFirst(digits.count)
        guard rest.hasPrefix(". ") || rest.hasPrefix(") ") else { return nil }
        return NumberedItem(number: n, text: String(rest.dropFirst(2)).trimmingCharacters(in: .whitespaces))
    }
}

/// Finds review markers ("[PLACEHOLDER…]", "[REVIEW…]") so the app and PDF can highlight them.
public enum ReviewMarkers {
    public static let prefixes = ["[PLACEHOLDER", "[REVIEW"]

    public static func ranges(in text: String) -> [Range<String.Index>] {
        var found: [Range<String.Index>] = []
        var searchStart = text.startIndex
        while searchStart < text.endIndex {
            let hits = prefixes.compactMap { text.range(of: $0, range: searchStart..<text.endIndex) }
            guard let first = hits.min(by: { $0.lowerBound < $1.lowerBound }) else { break }
            let end = text.range(of: "]", range: first.upperBound..<text.endIndex)?.upperBound ?? text.endIndex
            found.append(first.lowerBound..<end)
            searchStart = end
        }
        return found
    }

    public static func contains(_ text: String) -> Bool { prefixes.contains { text.contains($0) } }
}
