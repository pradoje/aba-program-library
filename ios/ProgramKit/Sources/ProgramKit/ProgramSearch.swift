import Foundation

/// One entry of search-terms.yml, carried in programs.json (`searchTerms`): everyday names and
/// abbreviations, and the programs they mean. The website reads the same file.
public struct SearchTerm: Codable, Hashable, Sendable {
    public var terms: [String]
    /// Slugs of programs the term names exactly.
    public var programs: [String]
    /// Slugs of programs that are relevant but are not all of what the term means.
    public var related: [String]
    public var note: String
    /// A topic the library doesn't have yet; empty otherwise.
    public var planned: String

    public init(terms: [String], programs: [String] = [], related: [String] = [], note: String = "", planned: String = "") {
        self.terms = terms
        self.programs = programs
        self.related = related
        self.note = note
        self.planned = planned
    }
}

/// The search used by Search, the report's program picker and "Paste a list".
/// Port of website/assets/search.js; keep the two in step (same rules and scores).
///
/// Matching is by whole words, so "mand" never finds "command". Case, accents, punctuation,
/// spacing and common plurals are ignored. While typing, an unfinished last word still finds titles.
public struct ProgramSearch: Sendable {
    public struct Result: Sendable {
        /// Ranked matches.
        public var matches: [Program] = []
        /// Curated related programs that are not already in `matches`.
        public var related: [Program] = []
        /// What the related programs are, and are not.
        public var note = ""
        /// Set when the query is a topic the library doesn't have yet.
        public var planned = ""
    }

    /// What one pasted line means.
    public enum LineMatch: Equatable, Sendable {
        case exact(Program)
        /// Possible programs: the user must choose one.
        case suggest([Program], note: String)
        case planned(String)
        case none
        case empty
    }

    private struct Entry: Sendable {
        var program: Program
        var names: Set<String>
        var compactNames: Set<String>
        var titleWords: Set<String>
        var words: Set<String>
        var aliasWords: Set<String> = []
    }

    private struct Term: Sendable {
        var keys: Set<String>
        var compactKeys: Set<String>
        var exact: [Program]
        var related: [Program]
        var note: String
        var planned: String
    }

    private var entries: [Entry]
    private let terms: [Term]

    public init(programs: [Program], terms: [SearchTerm] = []) {
        entries = programs.map { p in
            var names = [p.title, p.title.replacingOccurrences(of: #"\([^)]*\)"#, with: "", options: .regularExpression)]
            names += p.formerTitles
            if let open = p.title.firstIndex(of: "("), let close = p.title[open...].firstIndex(of: ")") {
                names.append(String(p.title[p.title.index(after: open)..<close]))
            }
            names.append(p.slug.replacingOccurrences(of: "-", with: " "))
            let text = ([p.summary, p.domain.name, p.subsection] + p.skillType + p.targets).joined(separator: " \n ")
            return Entry(program: p,
                         names: Set(names.map(Self.key)).subtracting([""]),
                         compactNames: Set(names.map(Self.compact)).subtracting([""]),
                         titleWords: Set(Self.tokens(names.joined(separator: " "))),
                         words: Set(Self.tokens(text)))
        }
        let bySlug = Dictionary(programs.map { ($0.slug, $0) }, uniquingKeysWith: { a, _ in a })
        self.terms = terms.map { t in
            Term(keys: Set(t.terms.map(Self.key)), compactKeys: Set(t.terms.map(Self.compact)),
                 exact: t.programs.compactMap { bySlug[$0] },
                 related: t.related.filter { !t.programs.contains($0) }.compactMap { bySlug[$0] },
                 note: t.note, planned: t.planned)
        }
        for t in terms {
            let words = Self.tokens(t.terms.joined(separator: " "))
            for i in entries.indices where t.programs.contains(entries[i].program.slug) {
                entries[i].aliasWords.formUnion(words)
            }
        }
    }

    /// `design` is a short study-design label (see `StudyDesign`): only programs with at least one
    /// study of that design are kept. The filters apply to related programs too.
    public func search(_ query: String, domain: Domain? = nil, design: String? = nil) -> Result {
        let passes: (Program) -> Bool = {
            (domain == nil || $0.domain == domain) && (design == nil || $0.studyDesigns.contains(design!))
        }
        let scored = scores(query)
        let term = term(for: query)
        let matched = Set(scored.map(\.program.id))
        return Result(matches: scored.map(\.program).filter(passes),
                      related: (term?.related ?? []).filter { !matched.contains($0.id) && passes($0) },
                      note: term?.note ?? "", planned: term?.planned ?? "")
    }

    /// Reads one line of a pasted list. List markers ("1.", "-", "•") are ignored.
    public func matchLine(_ line: String) -> LineMatch {
        let text = Self.stripListMarker(line)
        let k = Self.key(text), c = Self.compact(text)
        guard !k.isEmpty else { return .empty }
        let named = entries.filter { $0.names.contains(k) || $0.compactNames.contains(c) }
        if named.count == 1 { return .exact(named[0].program) }
        let term = term(for: text)
        if let term {
            if term.exact.count == 1, term.related.isEmpty { return .exact(term.exact[0]) }
            if term.exact.isEmpty, term.related.isEmpty, !term.planned.isEmpty { return .planned(term.planned) }
        }
        var options = (term?.exact ?? []) + (term?.related ?? [])
        if options.isEmpty { options = scores(text).filter { $0.score >= 50 }.map(\.program) }
        return options.isEmpty ? .none : .suggest(Array(options.prefix(6)), note: term?.note ?? "")
    }

    private func scores(_ query: String) -> [(program: Program, score: Int)] {
        let words = Self.tokens(query)
        let k = Self.key(query), c = Self.compact(query)
        let exact = Set((term(for: query)?.exact ?? []).map(\.id))
        return entries.compactMap { e -> (program: Program, score: Int)? in
            if words.isEmpty { return (e.program, 0) }
            if e.names.contains(k) || e.compactNames.contains(c) { return (e.program, 100) }
            if exact.contains(e.program.id) { return (e.program, 90) }
            if Self.hasAll(e.titleWords, words, prefixLast: true) { return (e.program, 60) }
            if Self.hasAll(e.aliasWords, words, prefixLast: true) { return (e.program, 50) }
            let all = e.titleWords.union(e.aliasWords).union(e.words)
            return Self.hasAll(all, words, prefixLast: false) ? (e.program, 20) : nil
        }
        .sorted { $0.score != $1.score ? $0.score > $1.score : Self.byTitle($0.program, $1.program) }
    }

    private func term(for query: String) -> Term? {
        let k = Self.key(query), c = Self.compact(query)
        return k.isEmpty ? nil : terms.first { $0.keys.contains(k) || $0.compactKeys.contains(c) }
    }

    private static func hasAll(_ haystack: Set<String>, _ words: [String], prefixLast: Bool) -> Bool {
        words.enumerated().allSatisfy { i, w in
            haystack.contains(w)
                || (prefixLast && i == words.count - 1 && w.count >= 3 && haystack.contains { $0.hasPrefix(w) })
        }
    }

    // MARK: Words

    /// Lowercased, accents removed, so "Préposition" finds "preposition".
    static func normalize(_ s: String) -> String {
        s.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "en_US_POSIX"))
    }

    static func tokens(_ s: String) -> [String] {
        normalize(s)
            .replacingOccurrences(of: #"['’]s\b"#, with: "", options: .regularExpression)
            .split { !($0.isASCII && ($0.isLetter || $0.isNumber)) }
            .map { stem(String($0)) }
    }

    /// Simple plural folding, applied to both sides. Short words (acronyms such as "aac") are kept.
    private static func stem(_ w: String) -> String {
        if w.count <= 3 { return w }
        if w.hasSuffix("ies"), w.count > 4 { return w.dropLast(3) + "y" }
        if ["ss", "us", "is"].contains(where: w.hasSuffix) { return w }
        if ["ches", "shes", "xes", "sses"].contains(where: w.hasSuffix) { return String(w.dropLast(2)) }
        return w.hasSuffix("s") ? String(w.dropLast()) : w
    }

    private static func key(_ s: String) -> String { tokens(s).joined(separator: " ") }
    private static func compact(_ s: String) -> String { tokens(s).joined() }

    private static func stripListMarker(_ line: String) -> String {
        line.replacingOccurrences(of: #"^\s*(?:\(?\d+[.)]|\(?[A-Za-z][.)]|[-*•‣◦⁃∙>–]+)\s*"#, with: "", options: .regularExpression)
    }

    static func byTitle(_ a: Program, _ b: Program) -> Bool {
        a.title.localizedStandardCompare(b.title) == .orderedAscending
    }
}
