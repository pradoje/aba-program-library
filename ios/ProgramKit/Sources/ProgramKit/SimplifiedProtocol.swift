import Foundation

/// Which version of a protocol to show or export.
public enum ProtocolVersion: String, CaseIterable, Identifiable, Sendable {
    /// The full protocol, as written for the supervising BCBA.
    case regular
    /// The plain-language version for behavior technicians (RBTs).
    case simplified
    /// The simplified protocol on one or two pages: no full source list, but with "When not to use
    /// this", every stopping rule, the version, the review status, the credit and a link to the sources.
    case handout

    public var id: String { rawValue }

    /// "Regular protocol" / "Simplified protocol" / "Short handout"
    public var label: String {
        switch self {
        case .regular: "Regular protocol"
        case .simplified: "Simplified protocol"
        case .handout: "Short handout"
        }
    }

    /// One line under the choice in the export sheet.
    public var detail: String {
        switch self {
        case .regular: "Every section of the protocol, for the supervising BCBA."
        case .simplified: "Short, plain-language steps for behavior technicians."
        case .handout: "The simplified steps on one or two pages, with a link in place of the source list."
        }
    }
}

/// The plain-language version of a protocol ("## Simplified protocol" in the program file).
/// Its Markdown is split into parts by "### " headings, for example "What you're teaching",
/// "Get ready", "Steps", "If they get it wrong or don't respond", "When to stop and tell your BCBA",
/// "Rewards", "When it's learned". Parts are shown in the order written, so a part the app doesn't
/// know yet still appears.
public enum SimplifiedProtocol {
    /// The parts a launch program has, in order (validate.js checks the same list).
    /// "When to stop and tell your BCBA" is optional for backlog programs.
    public static let partTitles = [
        "What you're teaching", "Get ready", "Steps", "If they get it wrong or don't respond",
        "When to stop and tell your BCBA", "Rewards", "When it's learned",
    ]
    /// The safety part, so views can make it easy to find.
    public static let stopPartTitle = "When to stop and tell your BCBA"

    public struct Part: Hashable, Sendable {
        public var title: String
        /// Markdown for `MarkdownBlocks.parse`.
        public var markdown: String

        public init(title: String, markdown: String) {
            self.title = title
            self.markdown = markdown
        }
    }

    /// Splits the simplified Markdown on "### " headings. Text before the first heading becomes
    /// an untitled part, so nothing written is lost.
    public static func parts(_ markdown: String) -> [Part] {
        var parts: [Part] = []
        var title = ""
        var lines: [String] = []

        func flush() {
            let body = lines.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
            if !body.isEmpty || !title.isEmpty { parts.append(Part(title: title, markdown: body)) }
            lines = []
        }

        for line in markdown.replacingOccurrences(of: "\r\n", with: "\n").components(separatedBy: "\n") {
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            if trimmed.hasPrefix("### ") {
                flush()
                title = String(trimmed.dropFirst(4)).trimmingCharacters(in: .whitespaces)
            } else {
                lines.append(line)
            }
        }
        flush()
        return parts
    }
}
