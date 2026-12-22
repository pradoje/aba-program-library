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
    /// Search over `programs`, with the everyday names from search-terms.yml.
    private(set) var search = ProgramSearch(programs: [])
    private(set) var contentVersion = ""
    /// BCBA reviewers (from reviewers.yml), for the About screen.
    private(set) var reviewers: [Reviewer] = []
    /// Public/private repository setting and licence texts, for the About screen.
    private(set) var library: LibrarySettings = .unknown
    private(set) var origin: ProgramIndexOrigin = .bundled
    private(set) var loadError: String?
    private(set) var savedIDs: Set<String> = []
    private(set) var reportIDs: [String] = []

    @ObservationIgnored private let favorites: FavoritesStore
    @ObservationIgnored private let report: ReportListStore
    @ObservationIgnored private let cache: ProgramCache?
    @ObservationIgnored private let updater: ProgramUpdater?
    @ObservationIgnored private var bundledContentVersion = ""

    init(bundle: Bundle = .main,
         defaults: UserDefaults = .standard,
         cache: ProgramCache? = ProgramCache.standard(),
         remoteURL: URL? = AppConfig.remoteIndexURL) {
        favorites = FavoritesStore(defaults: defaults)
        report = ReportListStore(defaults: defaults)
        self.cache = cache
        updater = remoteURL.map { ProgramUpdater(remoteURL: $0, fetch: RemoteIndexFetcher.fetch) }
        savedIDs = favorites.ids
        reportIDs = report.ids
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
        search = ProgramSearch(programs: index.programs, terms: index.searchTerms)
        contentVersion = index.contentVersion
        reviewers = index.reviewers
        library = index.library
        self.origin = origin
        loadError = nil
        // Saved and Report lists drop programs this content doesn't show (for example ones moved
        // back to the backlog), quietly.
        let known = Set(index.programs.map(\.id))
        favorites.retain(only: known)
        report.retain(only: known)
        savedIDs = favorites.ids
        reportIDs = report.ids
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

    // MARK: Progress report list (Report tab)

    /// The programs picked for the progress report, in the user's order.
    var reportPrograms: [Program] { ReportListStore.programs(for: reportIDs, in: programs) }

    func isInReport(_ program: Program) -> Bool { reportIDs.contains(program.id) }

    func toggleInReport(_ program: Program) {
        report.toggle(program.id)
        reportIDs = report.ids
    }

    func addToReport(_ newPrograms: [Program]) {
        report.add(newPrograms.map(\.id))
        reportIDs = report.ids
    }

    func removeFromReport(atOffsets offsets: IndexSet) {
        // Offsets refer to `reportPrograms`; map them back to ids so missing programs don't shift them.
        let ids = Set(offsets.map { reportPrograms[$0].id })
        report.set(reportIDs.filter { !ids.contains($0) })
        reportIDs = report.ids
    }

    func moveInReport(fromOffsets source: IndexSet, toOffset destination: Int) {
        // Drop ids no longer in the content first so offsets line up with `reportPrograms`.
        report.set(reportPrograms.map(\.id))
        report.move(fromOffsets: source, toOffset: destination)
        reportIDs = report.ids
    }

    func clearReport() {
        report.clear()
        reportIDs = []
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

    /// The first bundled program, or a small stand-in when the bundle has none (a release build
    /// before any program is reviewed), so previews never crash.
    static var previewProgram: Program {
        preview.programs.first { $0.id == "prog-requesting-favorite-items-001" } ?? preview.programs.first ?? placeholderProgram
    }

    private static let placeholderProgram = Program(
        id: "preview", title: "Preview program", slug: "preview", domain: .language, subsection: "Preview",
        skillType: ["Preview"], summary: "Shown only in Xcode previews.", prerequisites: ["None"], materials: ["None"],
        masteryCriteria: "Set by the supervising BCBA.", targets: ["Example"], sources: [], status: .draft,
        reviewedBy: "pending", reviewedDate: "pending", version: "0.1", goal: "Preview.", teachingProcedure: "1. Preview.",
        promptingStrategy: "Preview.", errorCorrection: "Preview.", reinforcement: "Preview.", generalization: "- Preview.")
}
