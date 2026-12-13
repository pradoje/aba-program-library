import Foundation

public enum ProgramIndexError: Error, Equatable {
    /// The file was written for a newer app (its formatVersion is higher than this build supports).
    case unsupportedFormat(Int)
    case empty
}

public enum ProgramIndexDecoder {
    public static func decode(_ data: Data) throws -> ProgramIndex {
        let index = try JSONDecoder().decode(ProgramIndex.self, from: data)
        guard index.formatVersion <= ProgramIndex.supportedFormatVersion else {
            throw ProgramIndexError.unsupportedFormat(index.formatVersion)
        }
        guard !index.programs.isEmpty else { throw ProgramIndexError.empty }
        return index
    }
}

/// Where the shown programs came from.
public enum ProgramIndexOrigin: String, Sendable {
    case bundled
    case downloaded
}

/// Keeps the last downloaded programs.json on the device.
///
/// A downloaded copy is tied to the bundled copy it replaced. When an app update ships a new
/// bundled file, the old download is ignored (and the next update check fetches a fresh one),
/// so an old download never hides newer bundled content.
public struct ProgramCache: Sendable {
    public let directory: URL

    public init(directory: URL) {
        self.directory = directory
    }

    /// Application Support/Programs
    public static func standard() -> ProgramCache? {
        guard let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else { return nil }
        return ProgramCache(directory: base.appendingPathComponent("Programs", isDirectory: true))
    }

    var indexURL: URL { directory.appendingPathComponent("programs.json") }
    var metaURL: URL { directory.appendingPathComponent("cache-info.json") }

    struct Info: Codable { var bundledContentVersion: String }

    public func save(_ data: Data, replacingBundled bundledContentVersion: String) throws {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        try data.write(to: indexURL, options: .atomic)
        let info = try JSONEncoder().encode(Info(bundledContentVersion: bundledContentVersion))
        try info.write(to: metaURL, options: .atomic)
    }

    /// The downloaded index, if there is one that is still valid for this bundled copy.
    public func load(bundledContentVersion: String) -> ProgramIndex? {
        guard let infoData = try? Data(contentsOf: metaURL),
              let info = try? JSONDecoder().decode(Info.self, from: infoData),
              info.bundledContentVersion == bundledContentVersion,
              let data = try? Data(contentsOf: indexURL) else { return nil }
        return try? ProgramIndexDecoder.decode(data)
    }

    public func clear() {
        try? FileManager.default.removeItem(at: directory)
    }
}

public enum ProgramIndexLoader {
    /// Picks what to show at launch: a still-valid download if there is one, else the bundled copy.
    public static func initial(bundledData: Data, cache: ProgramCache?) throws -> (index: ProgramIndex, origin: ProgramIndexOrigin, bundledContentVersion: String) {
        let bundled = try ProgramIndexDecoder.decode(bundledData)
        if let cached = cache?.load(bundledContentVersion: bundled.contentVersion) {
            return (cached, .downloaded, bundled.contentVersion)
        }
        return (bundled, .bundled, bundled.contentVersion)
    }
}

/// Checks a published programs.json and returns it when its content differs from what is shown.
/// Network access is passed in as `fetch`, so this is testable and the app decides how to download.
public struct ProgramUpdater: Sendable {
    public let remoteURL: URL
    public let fetch: @Sendable (URL) async throws -> Data

    public init(remoteURL: URL, fetch: @escaping @Sendable (URL) async throws -> Data) {
        self.remoteURL = remoteURL
        self.fetch = fetch
    }

    /// Returns the new index and its raw bytes (to cache), or nil when there is nothing new
    /// or the download failed or couldn't be read. Failures never replace what is shown.
    public func check(currentContentVersion: String) async -> (index: ProgramIndex, data: Data)? {
        guard let data = try? await fetch(remoteURL),
              let index = try? ProgramIndexDecoder.decode(data),
              index.contentVersion != currentContentVersion else { return nil }
        return (index, data)
    }
}

/// Saved programs, stored on the device by program id.
public final class FavoritesStore {
    private let defaults: UserDefaults
    private let key: String

    public init(defaults: UserDefaults = .standard, key: String = "savedProgramIDs") {
        self.defaults = defaults
        self.key = key
    }

    public var ids: Set<String> {
        Set(defaults.stringArray(forKey: key) ?? [])
    }

    public func contains(_ id: String) -> Bool { ids.contains(id) }

    /// Adds or removes `id`. Returns true when it is now saved.
    @discardableResult
    public func toggle(_ id: String) -> Bool {
        var current = ids
        let nowSaved: Bool
        if current.contains(id) { current.remove(id); nowSaved = false } else { current.insert(id); nowSaved = true }
        defaults.set(current.sorted(), forKey: key)
        return nowSaved
    }

    /// Quietly drops saved ids that are not in `knownIDs` (programs the current content no longer
    /// shows, such as one moved back to the backlog). Does nothing when every id is known.
    public func retain(only knownIDs: Set<String>) {
        let current = ids
        let kept = current.intersection(knownIDs)
        if kept.count != current.count { defaults.set(kept.sorted(), forKey: key) }
    }
}
