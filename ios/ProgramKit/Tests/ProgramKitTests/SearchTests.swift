import XCTest
@testable import ProgramKit

final class SearchTests: XCTestCase {
    let programs = [
        TestData.program(id: "prep", title: "Prepositions (Spatial Relations)", skillType: ["Listener", "Tact"],
                         summary: "Place objects where asked.", targets: ["in", "on", "next to"]),
        TestData.program(id: "pron", title: "Pronouns (Personal and Possessive)", skillType: ["Listener", "Tact", "Intraverbal"],
                         summary: "Understand and use my/your.", targets: ["my / your", "I / you"]),
        TestData.program(id: "pecs", title: "Picture Exchange Communication", subsection: "Picture & device communication",
                         skillType: ["Mand"], summary: "Hands a picture to request an item.", targets: ["snack"]),
        TestData.program(id: "hand", title: "Handwashing", domain: .dailyLiving, subsection: "Hygiene",
                         skillType: ["Self-care"], summary: "Washes hands in steps.", targets: ["soap"]),
    ]

    func ids(_ r: [Program]) -> [String] { r.map(\.id) }

    func testEmptyQueryReturnsAllSortedByTitle() {
        XCTAssertEqual(ids(ProgramSearch.results(in: programs, query: "  ")), ["hand", "pecs", "prep", "pron"])
    }

    func testDomainFilter() {
        XCTAssertEqual(ids(ProgramSearch.results(in: programs, query: "", domain: .dailyLiving)), ["hand"])
        XCTAssertEqual(ids(ProgramSearch.results(in: programs, query: "", domain: .play)), [])
    }

    func testMatchesTitleCaseAndAccentInsensitive() {
        XCTAssertEqual(ids(ProgramSearch.results(in: programs, query: "PRÉPOSITIONS")), ["prep"])
    }

    func testMatchesTargetsSkillsAndSubsection() {
        XCTAssertEqual(ids(ProgramSearch.results(in: programs, query: "your")), ["pron"])
        XCTAssertEqual(ids(ProgramSearch.results(in: programs, query: "mand")), ["pecs"])
        XCTAssertEqual(ids(ProgramSearch.results(in: programs, query: "hygiene")), ["hand"])
        XCTAssertEqual(ids(ProgramSearch.results(in: programs, query: "next to")), ["prep"])
    }

    func testAllWordsMustMatch() {
        XCTAssertEqual(ids(ProgramSearch.results(in: programs, query: "listener tact")), ["prep", "pron"])
        XCTAssertEqual(ids(ProgramSearch.results(in: programs, query: "listener soap")), [])
    }

    func testTitleMatchesRankFirst() {
        // "picture" is in the PECS title and only in the subsection/summary of nothing else,
        // but "request" appears in the PECS summary only; check ranking with a word in a title and a summary.
        let extra = TestData.program(id: "zz", title: "Aaa requesting", summary: "Uses a picture board.", targets: ["x"])
        XCTAssertEqual(ids(ProgramSearch.results(in: programs + [extra], query: "picture")), ["pecs", "zz"])
    }

    func testDomainAndQueryTogether() {
        XCTAssertEqual(ids(ProgramSearch.results(in: programs, query: "hands", domain: .language)), ["pecs"])
        XCTAssertEqual(ids(ProgramSearch.results(in: programs, query: "hands", domain: .dailyLiving)), ["hand"])
    }

    func testSearchesBundledPrograms() throws {
        let all = try ProgramIndexDecoder.decode(TestData.bundledData()).programs
        XCTAssertEqual(ids(ProgramSearch.results(in: all, query: "requesting favorite")).first, "prog-requesting-favorite-items-001")
        XCTAssertTrue(ids(ProgramSearch.results(in: all, query: "mand")).contains("prog-requesting-favorite-items-001"))
    }
}

final class BrowseGroupsTests: XCTestCase {
    func testGroupsByDomainThenPlannedSubsectionOrder() {
        let programs = [
            TestData.program(id: "b", title: "B", subsection: "Picture & device communication"),
            TestData.program(id: "a", title: "A", subsection: "Naming things"),
            TestData.program(id: "c", title: "C", subsection: "Naming things"),
            TestData.program(id: "z", title: "Z", subsection: "Something new"),
        ]
        let groups = BrowseGroups.groups(for: programs)
        XCTAssertEqual(groups.map(\.domain), Domain.allCases)
        let language = groups[0]
        XCTAssertEqual(language.programCount, 4)
        XCTAssertEqual(language.subsections.map(\.name), ["Naming things", "Picture & device communication", "Something new"])
        XCTAssertEqual(language.subsections[0].programs.map(\.id), ["a", "c"])
        XCTAssertFalse(language.comingSoon.contains("Naming things"))
        XCTAssertTrue(language.comingSoon.contains("Asking for things"))
        XCTAssertEqual(groups[1].programCount, 0)
        XCTAssertEqual(groups[1].comingSoon, BrowseGroups.plannedSubsections[.social])
    }
}
