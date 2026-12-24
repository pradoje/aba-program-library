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
        XCTAssertEqual(ids(ProgramSearch(programs: programs).search("  ").matches), ["hand", "pecs", "prep", "pron"])
    }

    func testDomainFilter() {
        XCTAssertEqual(ids(ProgramSearch(programs: programs).search("", domain: .dailyLiving).matches), ["hand"])
        XCTAssertEqual(ids(ProgramSearch(programs: programs).search("", domain: .play).matches), [])
    }

    func testMatchesTitleCaseAndAccentInsensitive() {
        XCTAssertEqual(ids(ProgramSearch(programs: programs).search("PRÉPOSITIONS").matches), ["prep"])
    }

    func testMatchesTargetsSkillsAndSubsection() {
        XCTAssertEqual(ids(ProgramSearch(programs: programs).search("your").matches), ["pron"])
        XCTAssertEqual(ids(ProgramSearch(programs: programs).search("mand").matches), ["pecs"])
        XCTAssertEqual(ids(ProgramSearch(programs: programs).search("hygiene").matches), ["hand"])
        XCTAssertEqual(ids(ProgramSearch(programs: programs).search("next to").matches), ["prep"])
    }

    func testSkillFilter() {
        let search = ProgramSearch(programs: programs)
        XCTAssertEqual(ids(search.search("", skill: "Tact").matches), ["prep", "pron"])
        XCTAssertEqual(ids(search.search("", domain: .dailyLiving, skill: "Mand").matches), [])
    }

    func testEveryBundledSkillTagHasALabel() throws {
        let tags = Set(SkillFilter.groups.flatMap(\.skills).map(\.tag))
        for p in try ProgramIndexDecoder.decode(TestData.bundledData()).programs {
            for tag in p.skillType { XCTAssertTrue(tags.contains(tag), "\(p.slug): \(tag)") }
        }
    }

    func testAllWordsMustMatch() {
        XCTAssertEqual(ids(ProgramSearch(programs: programs).search("listener tact").matches), ["prep", "pron"])
        XCTAssertEqual(ids(ProgramSearch(programs: programs).search("listener soap").matches), [])
    }

    func testTitleMatchesRankFirst() {
        // "picture" is in the PECS title and only in the subsection/summary of nothing else,
        // but "request" appears in the PECS summary only; check ranking with a word in a title and a summary.
        let extra = TestData.program(id: "zz", title: "Aaa requesting", summary: "Uses a picture board.", targets: ["x"])
        XCTAssertEqual(ids(ProgramSearch(programs: programs + [extra]).search("picture").matches), ["pecs", "zz"])
    }

    func testDomainAndQueryTogether() {
        XCTAssertEqual(ids(ProgramSearch(programs: programs).search("hands", domain: .language).matches), ["pecs"])
        XCTAssertEqual(ids(ProgramSearch(programs: programs).search("hands", domain: .dailyLiving).matches), ["hand"])
    }

    func testSearchesBundledPrograms() throws {
        let all = try ProgramIndexDecoder.decode(TestData.bundledData()).programs
        XCTAssertEqual(ids(ProgramSearch(programs: all).search("requesting favorite").matches).first, "prog-requesting-favorite-items-001")
        XCTAssertTrue(ids(ProgramSearch(programs: all).search("mand").matches).contains("prog-requesting-favorite-items-001"))
    }

    // The cases of tests/search.test.js, so the app and the website find the same programs.
    func testCuratedTermsMatchTheWebsite() throws {
        let index = try ProgramIndexDecoder.decode(TestData.bundledData())
        let search = ProgramSearch(programs: index.programs, terms: index.searchTerms)
        let top = { (q: String) in search.search(q).matches.first?.slug }
        for q in ["brushing teeth", "tooth brushing", "toothbrushing", "toothbr"] { XCTAssertEqual(top(q), "toothbrushing", q) }
        for q in ["receptive ID", "receptive identification"] { XCTAssertEqual(top(q), "finding-items", q) }
        let fct = search.search("FCT")
        XCTAssertFalse(fct.related.isEmpty)
        XCTAssertTrue(fct.note.contains("None of them is a complete FCT plan"))
        let aac = search.search("AAC")
        XCTAssertTrue(aac.matches.isEmpty)
        XCTAssertFalse(aac.related.isEmpty)
        XCTAssertTrue(search.search("AAC", domain: .play).related.isEmpty, "filters apply to related programs")
        let toileting = search.search("toileting")
        XCTAssertEqual(toileting.planned, "Toileting")
        XCTAssertTrue(toileting.matches.isEmpty && toileting.related.isEmpty)
        // In development: named by title, never listed as available.
        for (q, title) in ["transitions": "Transitions and Changes",
                           "accepting no": "Accepting \"No\" and Waiting (Delay and Denial Tolerance)",
                           "tolerance": "Accepting \"No\" and Waiting (Delay and Denial Tolerance)",
                           "denied access": "Accepting \"No\" and Waiting (Delay and Denial Tolerance)",
                           "shoe tying": "Fasteners", "haircut": "Haircuts, Nails and Doctor Visits",
                           "picky eating": "Trying New Foods", "transiti": "Transitions and Changes", "transitoins": "Transitions and Changes"] {
            let result = search.search(q)
            XCTAssertTrue(result.development.contains(title), q)
            XCTAssertTrue(result.matches.isEmpty, q)
        }
        for q in ["emotions", "feelings", "emotoins"] { XCTAssertEqual(top(q), "emotions", q) }
        XCTAssertTrue(search.search("DTT").note.contains("way of teaching"))
        XCTAssertEqual(top("MFI"), "asking-questions")
        // Small typos, only when nothing else was found.
        for (q, slug) in ["toothbrsh": "toothbrushing", "handwahsing": "handwashing", "macthing": "matching"] {
            XCTAssertEqual(top(q), slug, q)
            XCTAssertEqual(search.search(q).corrected, slug, q)
        }
        XCTAssertEqual(search.search("toothbrushing").corrected, "")
        XCTAssertTrue(search.search("xylophone quartet").isEmpty)
        // Not covered by design: says so, never corrected to a program or matched by a mention.
        for q in ["shaping", "prompting", "token economy", "behavior reduction", "private parts"] {
            let result = search.search(q)
            XCTAssertFalse(result.message.isEmpty, q)
            XCTAssertTrue(result.matches.isEmpty && result.related.isEmpty && result.corrected.isEmpty, q)
            XCTAssertEqual(search.matchLine(q), .message(result.message), q)
        }
        XCTAssertEqual(search.search("sharring").corrected, "sharing")
        XCTAssertEqual(search.search("stranger danger").development, ["Strangers"])
        guard case .suggest(let feelings, _, _) = search.matchLine("Tacting emotions") else { return XCTFail("Tacting emotions") }
        XCTAssertEqual(feelings.first?.slug, "emotions")
    }

    func testWholeWordsOnly() {
        let search = ProgramSearch(programs: [
            TestData.program(id: "a", title: "Following commands", summary: "on demand"),
            TestData.program(id: "b", title: "Requesting", skillType: ["Mand"]),
        ])
        XCTAssertEqual(ids(search.search("mand").matches), ["b"])
        XCTAssertEqual(ids(search.search("follow").matches), ["a"])
    }

    func testPastedLines() throws {
        let index = try ProgramIndexDecoder.decode(TestData.bundledData())
        let search = ProgramSearch(programs: index.programs, terms: index.searchTerms)
        for (line, slug) in ["  1. Matching": "matching", "• Handwashing": "handwashing", "- brushing-teeth.": "toothbrushing",
                             "a) Greetings": "greetings", "Receptive ID": "finding-items",
                             "Using Toys the Right Way": "using-toys-the-right-way"] {
            guard case .exact(let p) = search.matchLine(line) else { XCTFail(line); continue }
            XCTAssertEqual(p.slug, slug, line)
        }
        guard case .suggest(let options, _, _) = search.matchLine("FCT") else { return XCTFail("FCT") }
        XCTAssertFalse(options.isEmpty)
        XCTAssertEqual(search.matchLine("   "), .empty)
        XCTAssertEqual(search.matchLine("Math"), .planned("Math"))
        XCTAssertEqual(search.matchLine("Shoe tying"), .development(["Fasteners"]))
        XCTAssertEqual(search.matchLine("biting"), .none)
        guard case .suggest(let help, _, _) = search.matchLine("Mand for help") else { return XCTFail("Mand for help") }
        XCTAssertEqual(help.first?.slug, "asking-for-help")
        guard case .suggest(let typo, _, _) = search.matchLine("Toothbrsh") else { return XCTFail("a typo is never added by itself") }
        XCTAssertEqual(typo.map(\.slug), ["toothbrushing"])
        guard case .suggest(let mixed, _, let waiting) = search.matchLine("Joint attention") else { return XCTFail("Joint attention") }
        XCTAssertEqual(mixed.map(\.slug), ["asking-for-attention", "following-a-point-or-look"])
        XCTAssertEqual(waiting, ["Showing and Sharing Interest (Starting Joint Attention)"])
        XCTAssertEqual(search.matchLine("Client JD goal 3 baseline 20%"), .none)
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
