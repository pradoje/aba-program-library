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
    /// Shown for something the library has no program for by design, such as a teaching procedure;
    /// empty otherwise. Missing in older files.
    public var message: String
    /// Titles of programs that are written but not published. Named as "in development", never
    /// listed as available. Missing in older files.
    public var development: [String]

    public init(terms: [String], programs: [String] = [], related: [String] = [], note: String = "", planned: String = "",
                message: String = "", development: [String] = []) {
        self.terms = terms
        self.programs = programs
        self.related = related
        self.note = note
        self.planned = planned
        self.message = message
        self.development = development
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        terms = try c.decode([String].self, forKey: .terms)
        programs = try c.decodeIfPresent([String].self, forKey: .programs) ?? []
        related = try c.decodeIfPresent([String].self, forKey: .related) ?? []
        note = try c.decodeIfPresent(String.self, forKey: .note) ?? ""
        planned = try c.decodeIfPresent(String.self, forKey: .planned) ?? ""
        message = try c.decodeIfPresent(String.self, forKey: .message) ?? ""
        development = try c.decodeIfPresent([String].self, forKey: .development) ?? []
    }
}

/// The search used by Search, the report's program picker and "Paste a list".
/// Port of website/assets/search.js; keep the two in step (same rules and scores).
///
/// Matching is by whole words, so "mand" never finds "command". Case, accents, punctuation,
/// spacing and common plurals are ignored. While typing, an unfinished last word still finds titles.
///
/// Small typos ("toothbrsh") are corrected only when nothing else was found; `Result.corrected` says
/// what was searched instead, and a corrected pasted line is always a suggestion.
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
        /// Why there is no program, for something the library doesn't cover by design.
        public var message = ""
        /// Titles of matching programs that are not published yet.
        public var development: [String] = []
        /// What was searched instead of a misspelled query; empty when nothing was corrected.
        public var corrected = ""

        var isEmpty: Bool { matches.isEmpty && related.isEmpty && planned.isEmpty && message.isEmpty && development.isEmpty }
    }

    /// What one pasted line means.
    public enum LineMatch: Equatable, Sendable {
        case exact(Program)
        /// Possible programs: the user must choose one.
        case suggest([Program], note: String, development: [String] = [])
        /// Only programs that are not published yet, by title.
        case development([String])
        case planned(String)
        /// Something the library doesn't cover, and why.
        case message(String)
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
        var message: String
        var development: [String]
    }

    private var entries: [Entry]
    private let terms: [Term]
    /// Words that lead to each program in development, by title.
    private var development: [String: Set<String>] = [:]
    /// Words a typo can be corrected to (titles and curated terms): folded word to the word as written.
    private var vocabulary: [String: String] = [:]
    private var known: Set<String> = []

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
                 note: t.note, planned: t.planned, message: t.message, development: t.development)
        }
        for t in terms {
            let words = Self.tokens(t.terms.joined(separator: " "))
            for i in entries.indices where t.programs.contains(entries[i].program.slug) {
                entries[i].aliasWords.formUnion(words)
            }
            for title in t.development { development[title, default: Set(Self.tokens(title))].formUnion(words) }
        }
        // Procedure names are recognized but never offered as a correction: "shaing" is "sharing".
        for text in programs.map(\.title) + terms.filter({ $0.message.isEmpty }).flatMap(\.terms) {
            for word in Self.rawWords(text) where word.count >= Self.minTypoLength {
                let folded = Self.stem(word)
                if vocabulary[folded] == nil { vocabulary[folded] = word }
            }
        }
        for e in entries { known.formUnion(e.titleWords.union(e.words)) }
        for t in terms { known.formUnion(t.terms.flatMap(Self.tokens)) }
    }

    /// `skill` is one of the programs' own skill tags (see `SkillFilter`): only programs with that
    /// tag are kept. The filters apply to related programs too.
    public func search(_ query: String, domain: Domain? = nil, skill: String? = nil) -> Result {
        var result = found(query)
        let passes: (Program) -> Bool = {
            (domain == nil || $0.domain == domain) && (skill == nil || $0.skillType.contains(skill!))
        }
        result.matches = result.matches.filter(passes)
        result.related = result.related.filter(passes)
        return result
    }

    /// The search without filters: the query as typed, then with its typos corrected.
    private func found(_ query: String) -> Result {
        let first = lookUp(query)
        guard first.isEmpty, let fixed = corrected(query) else { return first }
        var second = lookUp(fixed)
        if second.isEmpty { return first }
        second.corrected = fixed
        return second
    }

    private func lookUp(_ query: String) -> Result {
        let term = term(for: query)
        // For a term with a message, a program that merely mentions the words is not a match.
        let least = (term?.message.isEmpty ?? true) ? 0 : 50
        let scored = scores(query).filter { $0.score >= least }
        let matched = Set(scored.map(\.program.id))
        var result = Result(matches: scored.map(\.program),
                            related: (term?.related ?? []).filter { !matched.contains($0.id) },
                            note: term?.note ?? "", planned: term?.planned ?? "",
                            message: term?.message ?? "",
                            development: term?.development ?? [])
        let words = Self.tokens(query)
        if !words.isEmpty, result.matches.isEmpty, result.related.isEmpty, result.development.isEmpty, result.message.isEmpty {
            result.development = development.filter { Self.hasAll($0.value, words, prefixLast: true) }.keys.sorted()
        }
        return result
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
            if term.exact.count == 1, term.related.isEmpty, term.development.isEmpty { return .exact(term.exact[0]) }
        }
        let result = found(text)
        var options = (term?.exact ?? []) + (term?.related ?? [])
        if options.isEmpty {
            // Weaker matches need a word in the title or curated terms (score over 20), not just anywhere.
            let scored = scores(result.corrected.isEmpty ? text : result.corrected)
            let strong = scored.filter { $0.score >= 50 }
            options = (strong.isEmpty && result.message.isEmpty ? scored.filter { $0.score > 20 } : strong).map(\.program) + result.related
        }
        if !options.isEmpty {
            return .suggest(Array(options.prefix(6)), note: result.note, development: result.development)
        }
        if !result.development.isEmpty { return .development(result.development) }
        if !result.planned.isEmpty { return .planned(result.planned) }
        return result.message.isEmpty ? .none : .message(result.message)
    }

    // MARK: Typos

    /// Words shorter than this are never corrected: "mads" could be "mand", "mats" or "mad".
    private static let minTypoLength = 5

    /// The query with its misspelled words replaced, or nil when nothing needs or allows a change.
    private func corrected(_ query: String) -> String? {
        var changed = false
        var words: [String] = []
        for raw in Self.rawWords(query) {
            if known.contains(Self.stem(raw)) { words.append(raw); continue }
            guard let word = closest(to: Self.stem(raw)) else { return nil }
            changed = true
            words.append(word)
        }
        return changed ? words.joined(separator: " ") : nil
    }

    /// The closest known word: one edit for 5 to 7 letters, two for longer words, same first letter.
    /// The start of a longer word counts too, so "toothbrsh" reaches "toothbrushing".
    private func closest(to word: String) -> String? {
        let w = Array(word)
        guard w.count >= Self.minTypoLength else { return nil }
        let most = w.count >= 8 ? 2 : 1
        var best: (word: String, cost: Int)?
        for candidate in vocabulary.keys.sorted() {
            let v = Array(candidate)
            guard v.first == w.first else { continue }
            var cost = Self.distance(w, v, most: most) * 2
            let shortest = max(Self.minTypoLength, w.count - most), longest = min(v.count - 1, w.count + most)
            if shortest <= longest {
                for n in shortest...longest {
                    // A whole word wins a tie with the start of a longer one.
                    cost = min(cost, Self.distance(w, Array(v.prefix(n)), most: most) * 2 + 1)
                }
            }
            if cost <= most * 2 + 1, cost < (best?.cost ?? .max) { best = (vocabulary[candidate] ?? candidate, cost) }
        }
        return best?.word
    }

    /// Edits between two words (missing, extra, wrong or swapped letters), or `most + 1` when the
    /// lengths alone are too different.
    private static func distance(_ a: [Character], _ b: [Character], most: Int) -> Int {
        if abs(a.count - b.count) > most { return most + 1 }
        var before: [Int] = []
        var previous = Array(0...b.count)
        for i in 1...a.count {
            var row = [i]
            for j in 1...b.count {
                var cost = min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1))
                if i > 1, j > 1, a[i - 1] == b[j - 2], a[i - 2] == b[j - 1] { cost = min(cost, before[j - 2] + 1) }
                row.append(cost)
            }
            before = previous
            previous = row
        }
        return previous[b.count]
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
            guard Self.hasAll(all, words, prefixLast: false) else { return nil }
            // Weaker match; more of the words in the title or curated terms ranks higher (20 to 29).
            let strong = words.filter { e.titleWords.contains($0) || e.aliasWords.contains($0) }.count
            return (e.program, 20 + 9 * strong / words.count)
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

    /// Words as written, without case and accents, before plurals are folded.
    private static func rawWords(_ s: String) -> [String] {
        normalize(s).split { !($0.isASCII && ($0.isLetter || $0.isNumber)) }.map(String.init)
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
