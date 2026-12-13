import Foundation

public enum ProgramSearch {
    /// Programs matching `query` (every word must appear somewhere in the title, summary,
    /// domain, subsection, skill types or targets) and, if given, `domain`.
    /// Title matches come first; ties are sorted by title.
    /// `design` is a short study-design label ("single-case", "randomized trial", …; see
    /// `StudyDesign`): only programs with at least one study of that design are kept.
    public static func results(in programs: [Program], query: String, domain: Domain? = nil,
                               design: String? = nil) -> [Program] {
        let inDomain = programs.filter {
            (domain == nil || $0.domain == domain) && (design == nil || $0.studyDesigns.contains(design!))
        }
        let words = normalize(query).split(whereSeparator: \.isWhitespace).map(String.init)
        guard !words.isEmpty else { return inDomain.sorted(by: byTitle) }

        let scored: [(Program, Int)] = inDomain.compactMap { program in
            let haystack = normalize(searchableText(of: program))
            guard words.allSatisfy({ haystack.contains($0) }) else { return nil }
            let title = normalize(program.title)
            var score = 0
            if title.contains(words.joined(separator: " ")) { score += 2 }
            if words.allSatisfy({ title.contains($0) }) { score += 1 }
            return (program, score)
        }
        return scored
            .sorted { $0.1 != $1.1 ? $0.1 > $1.1 : byTitle($0.0, $1.0) }
            .map(\.0)
    }

    static func searchableText(of p: Program) -> String {
        ([p.title, p.summary, p.domain.name, p.subsection] + p.skillType + p.targets).joined(separator: " \n ")
    }

    /// Lowercased, accents removed, so "Préposition" finds "preposition".
    static func normalize(_ s: String) -> String {
        s.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "en_US_POSIX"))
    }

    static func byTitle(_ a: Program, _ b: Program) -> Bool {
        a.title.localizedStandardCompare(b.title) == .orderedAscending
    }
}
