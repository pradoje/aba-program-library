import XCTest
@testable import ProgramKit

final class LoadingTests: XCTestCase {
    var dir: URL!

    override func setUpWithError() throws {
        dir = FileManager.default.temporaryDirectory.appendingPathComponent("ProgramKitTests-\(UUID().uuidString)")
    }

    override func tearDownWithError() throws {
        try? FileManager.default.removeItem(at: dir)
    }

    func data(_ version: String, ids: [String] = ["p1"]) -> Data {
        TestData.indexJSON(contentVersion: version, programs: ids.map { TestData.programJSON(id: $0) }.joined(separator: ","))
    }

    func testUsesBundledWhenNoCache() throws {
        let r = try ProgramIndexLoader.initial(bundledData: data("b1"), cache: ProgramCache(directory: dir))
        XCTAssertEqual(r.origin, .bundled)
        XCTAssertEqual(r.index.contentVersion, "b1")
    }

    func testUsesDownloadMadeOverThisBundledCopy() throws {
        let cache = ProgramCache(directory: dir)
        try cache.save(data("r1", ids: ["p1", "p2"]), replacingBundled: "b1")
        let r = try ProgramIndexLoader.initial(bundledData: data("b1"), cache: cache)
        XCTAssertEqual(r.origin, .downloaded)
        XCTAssertEqual(r.index.programs.count, 2)
    }

    func testIgnoresDownloadAfterAppUpdateShipsNewBundle() throws {
        let cache = ProgramCache(directory: dir)
        try cache.save(data("r1"), replacingBundled: "b1")
        let r = try ProgramIndexLoader.initial(bundledData: data("b2"), cache: cache)
        XCTAssertEqual(r.origin, .bundled)
        XCTAssertEqual(r.index.contentVersion, "b2")
    }

    func testIgnoresUnreadableCache() throws {
        let cache = ProgramCache(directory: dir)
        try cache.save(Data("not json".utf8), replacingBundled: "b1")
        XCTAssertEqual(try ProgramIndexLoader.initial(bundledData: data("b1"), cache: cache).origin, .bundled)
    }

    func testUpdaterReturnsNewContentOnly() async throws {
        let remote = data("r2", ids: ["p1", "p2"])
        let updater = ProgramUpdater(remoteURL: URL(string: "https://example.org/programs.json")!) { _ in remote }
        let new = await updater.check(currentContentVersion: "b1")
        XCTAssertEqual(new?.index.contentVersion, "r2")
        XCTAssertEqual(new?.data, remote)
        let same = await updater.check(currentContentVersion: "r2")
        XCTAssertNil(same)
    }

    func testUpdaterIgnoresFailuresAndBadFiles() async {
        struct Offline: Error {}
        let failing = ProgramUpdater(remoteURL: URL(string: "https://example.org/x")!) { _ in throw Offline() }
        let r1 = await failing.check(currentContentVersion: "b1")
        XCTAssertNil(r1)
        let newer = TestData.indexJSON(formatVersion: 9, contentVersion: "r9", programs: TestData.programJSON())
        let tooNew = ProgramUpdater(remoteURL: URL(string: "https://example.org/x")!) { _ in newer }
        let r2 = await tooNew.check(currentContentVersion: "b1")
        XCTAssertNil(r2)
    }

    func testFavorites() throws {
        let suite = "ProgramKitTests-\(UUID().uuidString)"
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let store = FavoritesStore(defaults: defaults)
        XCTAssertFalse(store.contains("a"))
        XCTAssertTrue(store.toggle("a"))
        XCTAssertTrue(store.toggle("b"))
        XCTAssertEqual(FavoritesStore(defaults: defaults).ids, ["a", "b"], "persists")
        XCTAssertFalse(store.toggle("a"))
        XCTAssertEqual(store.ids, ["b"])
    }

    func testSavedAndReportListsDropHiddenPrograms() throws {
        let suite = "ProgramKitTests-\(UUID().uuidString)"
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let saved = FavoritesStore(defaults: defaults)
        saved.toggle("a"); saved.toggle("hidden"); saved.toggle("b")
        saved.retain(only: ["a", "b", "c"])
        XCTAssertEqual(saved.ids, ["a", "b"])
        let report = ReportListStore(defaults: defaults)
        report.set(["b", "hidden", "a"])
        report.retain(only: ["a", "b"])
        XCTAssertEqual(report.ids, ["b", "a"], "keeps the user's order")
    }
}
