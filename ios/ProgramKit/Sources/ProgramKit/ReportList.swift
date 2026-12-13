import Foundation

/// The programs picked for a progress report (the Report tab), in the order the user put them.
/// Stored on the device as program ids only; no client information.
public final class ReportListStore {
    private let defaults: UserDefaults
    private let key: String

    public init(defaults: UserDefaults = .standard, key: String = "reportProgramIDs") {
        self.defaults = defaults
        self.key = key
    }

    public var ids: [String] { defaults.stringArray(forKey: key) ?? [] }

    public func contains(_ id: String) -> Bool { ids.contains(id) }

    /// Replaces the list. Duplicates are dropped; the first occurrence keeps its place.
    public func set(_ newIDs: [String]) {
        var seen = Set<String>()
        defaults.set(newIDs.filter { seen.insert($0).inserted }, forKey: key)
    }

    /// Adds `id` at the end, or removes it. Returns true when it is now in the list.
    @discardableResult
    public func toggle(_ id: String) -> Bool {
        var current = ids
        if let i = current.firstIndex(of: id) {
            current.remove(at: i)
            set(current)
            return false
        }
        set(current + [id])
        return true
    }

    /// Adds ids that aren't in the list yet, at the end, in the given order.
    public func add(_ newIDs: [String]) { set(ids + newIDs) }

    public func remove(atOffsets offsets: IndexSet) {
        set(ids.enumerated().filter { !offsets.contains($0.offset) }.map(\.element))
    }

    /// Same meaning as SwiftUI's `move(fromOffsets:toOffset:)`: `destination` is an index in the list before the move.
    public func move(fromOffsets source: IndexSet, toOffset destination: Int) {
        let current = ids
        let moving = source.filter { $0 < current.count }.map { current[$0] }
        var rest = current.enumerated().filter { !source.contains($0.offset) }.map(\.element)
        let insertAt = destination - source.filter { $0 < destination }.count
        rest.insert(contentsOf: moving, at: min(max(insertAt, 0), rest.count))
        set(rest)
    }

    public func clear() { defaults.removeObject(forKey: key) }

    /// Quietly drops ids that are not in `knownIDs` (programs the current content no longer shows),
    /// keeping the order of the rest.
    public func retain(only knownIDs: Set<String>) {
        let current = ids
        let kept = current.filter { knownIDs.contains($0) }
        if kept.count != current.count { set(kept) }
    }

    /// The programs for `ids`, in list order. Ids no longer in the content are skipped.
    public static func programs(for ids: [String], in programs: [Program]) -> [Program] {
        let byID = Dictionary(programs.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        return ids.compactMap { byID[$0] }
    }
}

/// Turns a pasted list of program names (one per line, e.g. copied from a progress report) into programs.
public enum ReportPasteMatcher {
    public struct Result: Equatable {
        public var programs: [Program]
        /// Lines that matched no program, as typed (trimmed).
        public var unmatched: [String]
    }

    /// Each non-empty line matches a program whose title equals it (ignoring case, accents and punctuation),
    /// otherwise the best search result whose title contains every word of the line.
    /// Leading list markers ("1.", "-", "•") are ignored. Each program is returned once.
    public static func match(_ text: String, in programs: [Program]) -> Result {
        var found: [Program] = []
        var unmatched: [String] = []
        for raw in text.split(whereSeparator: \.isNewline) {
            let line = stripMarker(raw.trimmingCharacters(in: .whitespaces))
            guard !line.isEmpty else { continue }
            let key = simplify(line)
            guard !key.isEmpty else { continue }
            let hit = programs.first { simplify($0.title) == key }
                ?? ProgramSearch.results(in: programs, query: key).first { p in
                    let title = simplify(p.title)
                    return key.split(separator: " ").allSatisfy { title.contains($0) }
                }
            if let hit {
                if !found.contains(where: { $0.id == hit.id }) { found.append(hit) }
            } else {
                unmatched.append(line)
            }
        }
        return Result(programs: found, unmatched: unmatched)
    }

    private static func stripMarker(_ s: String) -> String {
        var t = Substring(s)
        if let first = t.first, "-•*–".contains(first) {
            t = t.dropFirst()
        } else {
            let digits = t.prefix { $0.isNumber }
            if !digits.isEmpty, let after = t.dropFirst(digits.count).first, after == "." || after == ")" {
                t = t.dropFirst(digits.count + 1)
            }
        }
        return t.trimmingCharacters(in: .whitespaces)
    }

    /// Lowercased, accents removed, punctuation turned into spaces, spaces collapsed.
    static func simplify(_ s: String) -> String {
        let folded = ProgramSearch.normalize(s)
        let cleaned = String(folded.unicodeScalars.map { CharacterSet.alphanumerics.contains($0) ? Character($0) : " " })
        return cleaned.split(separator: " ").joined(separator: " ")
    }
}
