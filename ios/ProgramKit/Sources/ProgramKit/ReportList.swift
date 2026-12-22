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
