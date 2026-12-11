import XCTest
@testable import ProgramKit

final class ReportTests: XCTestCase {
    private func makeStore() throws -> (ReportListStore, UserDefaults, String) {
        let suite = "ProgramKitTests-\(UUID().uuidString)"
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        return (ReportListStore(defaults: defaults), defaults, suite)
    }

    func testListKeepsOrderAndPersists() throws {
        let (store, defaults, suite) = try makeStore()
        defer { defaults.removePersistentDomain(forName: suite) }
        XCTAssertTrue(store.toggle("c"))
        XCTAssertTrue(store.toggle("a"))
        store.add(["b", "a"])
        XCTAssertEqual(store.ids, ["c", "a", "b"])
        XCTAssertEqual(ReportListStore(defaults: defaults).ids, ["c", "a", "b"], "persists")
        XCTAssertFalse(store.toggle("a"))
        XCTAssertEqual(store.ids, ["c", "b"])
        store.clear()
        XCTAssertEqual(store.ids, [])
    }

    func testMoveAndRemove() throws {
        let (store, defaults, suite) = try makeStore()
        defer { defaults.removePersistentDomain(forName: suite) }
        store.set(["a", "b", "c", "d"])
        store.move(fromOffsets: [0], toOffset: 3)
        XCTAssertEqual(store.ids, ["b", "c", "a", "d"])
        store.move(fromOffsets: [3], toOffset: 0)
        XCTAssertEqual(store.ids, ["d", "b", "c", "a"])
        store.move(fromOffsets: [1, 2], toOffset: 4)
        XCTAssertEqual(store.ids, ["d", "a", "b", "c"])
        store.remove(atOffsets: [0, 2])
        XCTAssertEqual(store.ids, ["a", "c"])
    }

    func testProgramsForIDsKeepsOrderAndSkipsMissing() {
        let all = [TestData.program(id: "a", title: "A"), TestData.program(id: "b", title: "B")]
        XCTAssertEqual(ReportListStore.programs(for: ["b", "gone", "a"], in: all).map(\.id), ["b", "a"])
    }

    func testPasteMatcher() {
        let all = [
            TestData.program(id: "prep", title: "Prepositions"),
            TestData.program(id: "pron", title: "Pronouns (I / you)"),
            TestData.program(id: "pecs", title: "Picture Exchange Communication"),
        ]
        let text = """
        1. prepositions
        - Pronouns I you

        • picture exchange
        Prepositions
        Tooth brushing
        """
        let r = ReportPasteMatcher.match(text, in: all)
        XCTAssertEqual(r.programs.map(\.id), ["prep", "pron", "pecs"])
        XCTAssertEqual(r.unmatched, ["Tooth brushing"])
    }

    func testCombinedDocumentHasEveryProtocolAndDisclaimer() {
        let ps = [TestData.program(id: "a", title: "Alpha program"), TestData.program(id: "b", title: "Beta program")]
        let html = ProtocolDocument.combinedHTML(for: ps, exportDate: Date(timeIntervalSince1970: 0))
        XCTAssertTrue(html.contains("2 programs"))
        XCTAssertTrue(html.contains("<h1>Alpha program</h1>"))
        XCTAssertTrue(html.contains("<h1>Beta program</h1>"))
        XCTAssertEqual(html.components(separatedBy: "class=\"program\"").count - 1, 2)
        // Once on the cover, then in each protocol's box and footer.
        XCTAssertGreaterThanOrEqual(html.components(separatedBy: Program.supervisionDisclaimer).count - 1, 5)
        XCTAssertEqual(html.components(separatedBy: "<html>").count - 1, 1)
    }
}
