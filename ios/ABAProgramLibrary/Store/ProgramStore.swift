import Foundation
import Observation
import ProgramKit

/// The programs shown in the app and the user's saved programs.
///
/// At launch it shows the bundled programs.json (or a newer copy downloaded earlier).
/// `checkForUpdates()` then looks for a newer published copy when `AppConfig.remoteIndexURL` is set.
@MainActor
@Observable
final class ProgramStore {
    private(set) var programs: [Program] = []
    private(set) var contentVersion = ""
    private(set) var origin: ProgramIndexOrigin = .bundled
    private(set) var loadError: String?
    private(set) var savedIDs: Set<String> = []

    @ObservationIgnored private let favorites: FavoritesStore
    @ObservationIgnored private let cache: ProgramCache?
    @ObservationIgnored private let updater: ProgramUpdater?
    @ObservationIgnored private var bundledContentVersion = ""

    init(bundle: Bundle = .main,
         defaults: UserDefaults = .standard,
         cache: ProgramCache? = ProgramCache.standard(),
         remoteURL: URL? = AppConfig.remoteIndexURL) {
        favorites = FavoritesStore(defaults: defaults)
        self.cache = cache
        updater = remoteURL.map { ProgramUpdater(remoteURL: $0, fetch: RemoteIndexFetcher.fetch) }
        savedIDs = favorites.ids
        load(bundle: bundle)
    }

    private func load(bundle: Bundle) {
        do {
            guard let url = bundle.url(forResource: "programs", withExtension: "json") else {
                throw CocoaError(.fileNoSuchFile)
            }
            let result = try ProgramIndexLoader.initial(bundledData: Data(contentsOf: url), cache: cache)
            apply(result.index, origin: result.origin)
            bundledContentVersion = result.bundledContentVersion
        } catch {
            loadError = "Programs couldn't be loaded. Please reinstall the app."
        }
    }

    private func apply(_ index: ProgramIndex, origin: ProgramIndexOrigin) {
        programs = index.programs
        contentVersion = index.contentVersion
        self.origin = origin
        loadError = nil
    }

    func checkForUpdates() async {
        guard let updater, !bundledContentVersion.isEmpty else { return }
        guard let new = await updater.check(currentContentVersion: contentVersion) else { return }
        try? cache?.save(new.data, replacingBundled: bundledContentVersion)
        apply(new.index, origin: .downloaded)
    }

    // MARK: Saved programs

    func isSaved(_ program: Program) -> Bool { savedIDs.contains(program.id) }

    func toggleSaved(_ program: Program) {
        favorites.toggle(program.id)
        savedIDs = favorites.ids
    }

    /// Saved programs that still exist in the current content, sorted by title.
    var savedPrograms: [Program] {
        programs.filter { savedIDs.contains($0.id) }
            .sorted { $0.title.localizedStandardCompare($1.title) == .orderedAscending }
    }
}

extension ProgramStore {
    /// For SwiftUI previews: the bundled programs, separate saved list, no network.
    static var preview: ProgramStore {
        let defaults = UserDefaults(suiteName: "preview") ?? .standard
        let store = ProgramStore(defaults: defaults, cache: nil, remoteURL: nil)
        if store.savedIDs.isEmpty, let first = store.programs.first { store.toggleSaved(first) }
        return store
    }

    static var previewProgram: Program {
        preview.programs.first { $0.id == "prog-prepositions-001" } ?? preview.programs[0]
    }
}
