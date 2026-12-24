import XCTest
@testable import ProgramKit

final class SimplifiedProtocolTests: XCTestCase {
    static let sample = """
    ### What you're teaching
    The learner names where things are.

    ### Get ready
    - A box and a ball

    ### Steps
    1. Say "Put the ball in the box."
    2. Wait 3 seconds.
    3. Praise right away.

    ### If they get it wrong or don't respond
    1. Show them the right answer.

    ### Rewards
    - Praise and a toy

    ### When it's learned
    Ask your BCBA.
    """

    func testPartsSplitOnSubheadings() {
        let parts = SimplifiedProtocol.parts(Self.sample)
        XCTAssertEqual(parts.map(\.title), ["What you're teaching", "Get ready", "Steps",
                                            "If they get it wrong or don't respond", "Rewards", "When it's learned"])
        XCTAssertEqual(parts[0].markdown, "The learner names where things are.")
        guard case .numbered(let steps)? = MarkdownBlocks.parse(parts[2].markdown).first else {
            return XCTFail("Steps should be a numbered list")
        }
        XCTAssertEqual(steps.count, 3)
    }

    func testTextBeforeFirstHeadingIsKept() {
        let parts = SimplifiedProtocol.parts("Intro line.\n\n### Steps\n1. One.")
        XCTAssertEqual(parts.map(\.title), ["", "Steps"])
        XCTAssertEqual(parts[0].markdown, "Intro line.")
    }

    func testDecodesWhenPresentAndWhenMissing() throws {
        let with = TestData.programJSON(id: "a", extra: ", \"simplifiedProtocol\": \"### Steps\\n1. One.\"")
        let without = TestData.programJSON(id: "b")
        let blank = TestData.programJSON(id: "c", extra: ", \"simplifiedProtocol\": \"  \"")
        let index = try ProgramIndexDecoder.decode(TestData.indexJSON(programs: [with, without, blank].joined(separator: ",")))
        XCTAssertEqual(index.programs.count, 3)
        XCTAssertEqual(index.programs[0].simplifiedProtocol, "### Steps\n1. One.")
        XCTAssertTrue(index.programs[0].hasSimplifiedProtocol)
        XCTAssertNil(index.programs[1].simplifiedProtocol)
        XCTAssertNil(index.programs[2].simplifiedProtocol, "blank text counts as none")
    }

    func testSafetySectionsDecodeOldAndNewFiles() throws {
        let new = TestData.programJSON(id: "a", extra: ", \"whenNotToUse\": \"- Not for X.\", \"assentAndStopping\": \"- Stop if Y.\"")
        let old = TestData.programJSON(id: "b")
        let blank = TestData.programJSON(id: "c", extra: ", \"whenNotToUse\": \" \", \"assentAndStopping\": 3")
        let index = try ProgramIndexDecoder.decode(TestData.indexJSON(programs: [new, old, blank].joined(separator: ",")))
        XCTAssertEqual(index.programs.count, 3)
        XCTAssertEqual(index.programs[0].whenNotToUse, "- Not for X.")
        XCTAssertEqual(index.programs[0].assentAndStopping, "- Stop if Y.")
        XCTAssertNil(index.programs[1].whenNotToUse)
        XCTAssertNil(index.programs[1].assentAndStopping)
        XCTAssertNil(index.programs[2].whenNotToUse, "blank text counts as none")
        XCTAssertNil(index.programs[2].assentAndStopping, "a wrong type is dropped, not fatal")
    }

    func testSafetySectionsInRegularDocument() {
        var p = TestData.program()
        var html = ProtocolDocument.html(for: p, exportDate: Date(), version: .regular)
        XCTAssertFalse(html.contains("When not to use this"))
        p.whenNotToUse = "- Not for learners who X."
        p.assentAndStopping = "- Stop when Y."
        html = ProtocolDocument.html(for: p, exportDate: Date(), version: .regular)
        let order = ["<h2>Goal</h2>", "<h2>When not to use this</h2>", "<h2>Error correction</h2>", "<h2>Assent and stopping</h2>", "<h2>Reinforcement</h2>"]
        let positions = order.compactMap { html.range(of: $0)?.lowerBound }
        XCTAssertEqual(positions.count, order.count, "every section is in the PDF")
        XCTAssertEqual(positions, positions.sorted(), "sections follow the template order")
    }

    func testPendingDefaultsOldAndNewFiles() throws {
        let new = TestData.programJSON(id: "a", extra: ", \"pendingDefaults\": [\"assent-core\"]")
        let old = TestData.programJSON(id: "b")
        let index = try ProgramIndexDecoder.decode(TestData.indexJSON(programs: [new, old].joined(separator: ",")))
        XCTAssertEqual(index.programs[0].pendingDefaults, ["assent-core"])
        XCTAssertNotNil(index.programs[0].pendingDefaultsNote)
        XCTAssertEqual(index.programs[1].pendingDefaults, [])
        XCTAssertNil(index.programs[1].pendingDefaultsNote)
        let html = ProtocolDocument.html(for: index.programs[0], exportDate: Date(), version: .regular)
        XCTAssertTrue(html.contains("also waiting for BCBA approval"))
    }

    func testStopPartIsKnown() {
        XCTAssertTrue(SimplifiedProtocol.partTitles.contains(SimplifiedProtocol.stopPartTitle))
        let parts = SimplifiedProtocol.parts("### Steps\n1. One.\n\n### When to stop and tell your BCBA\n- Stop.")
        XCTAssertEqual(parts.map(\.title), ["Steps", "When to stop and tell your BCBA"])
    }

    func testSimplifiedDocument() {
        var p = TestData.program()
        p.simplifiedProtocol = Self.sample
        let html = ProtocolDocument.html(for: p, exportDate: Date(), version: .simplified)
        for needle in ["Simplified protocol", "What you're teaching", "<h2>Steps</h2>", "<ol start=\"1\">",
                       "Run under the supervision of a BCBA.", "BCBA review pending", "Sources", "McGee", "Review status: BCBA review pending"] {
            XCTAssertTrue(html.contains(needle), "missing \(needle)")
        }
        XCTAssertFalse(html.contains("Prompting strategy"), "regular sections are not in the simplified PDF")
        XCTAssertEqual(p.pdfFileName(.simplified), "p1-simplified-protocol.pdf")
        XCTAssertEqual(p.pdfFileName(.regular), "p1-protocol.pdf")
    }

    func testHandoutKeepsSafetyVersionAndSourcesLinkWithoutTheSourceList() {
        var p = TestData.program()
        p.simplifiedProtocol = Self.sample + "\n\n### When to stop and tell your BCBA\n- Stop if they say no."
        p.whenNotToUse = "- The learner is unwell."
        let html = ProtocolDocument.html(for: p, exportDate: Date(), version: .handout)
        for needle in ["When not to use this", "The learner is unwell.", "<h2>Steps</h2>", "When to stop and tell your BCBA", "Stop if they say no.",
                       "Run under the supervision of a BCBA.", "Version 0.1", "BCBA review pending", "programs/p1.html#sources", "CC BY 4.0"] {
            XCTAssertTrue(html.contains(needle), "missing \(needle)")
        }
        XCTAssertFalse(html.contains("McGee"), "no source list")
        XCTAssertEqual(p.pdfFileName(.handout), "p1-handout.pdf")
        let none = ProtocolDocument.html(for: TestData.program(), exportDate: Date(), version: .handout)
        XCTAssertTrue(none.contains("No simplified version of this program yet"))
    }

    func testResearchNoteIsSplitFromTheGoal() {
        var p = TestData.program()
        XCTAssertNil(p.goalParts.researchNote)
        p.goal = "Goal.\n\n**How this fits the research.** Examples, not proof."
        XCTAssertEqual(p.goalParts.goal, "Goal.")
        XCTAssertEqual(p.goalParts.researchNote, "Examples, not proof.")
    }

    func testSimplifiedFallsBackToRegular() {
        let p = TestData.program()
        let html = ProtocolDocument.html(for: p, exportDate: Date(), version: .simplified)
        XCTAssertTrue(html.contains("No simplified version of this program yet"))
        XCTAssertTrue(html.contains("Prompting strategy"))
    }

    func testRegularDocumentUnchangedBySimplifiedText() {
        var p = TestData.program()
        let before = ProtocolDocument.html(for: p, exportDate: Date(timeIntervalSince1970: 0))
        p.simplifiedProtocol = Self.sample
        XCTAssertEqual(ProtocolDocument.html(for: p, exportDate: Date(timeIntervalSince1970: 0)), before)
    }

    func testBCBASectionsAreInTheRegularDocumentOnly() throws {
        let with = TestData.programJSON(id: "a", extra: ", \"forBCBA\": \"Intro.\\n\\n### Measurement\\n- Count each trial.\"")
        let index = try ProgramIndexDecoder.decode(TestData.indexJSON(programs: [with, TestData.programJSON(id: "b")].joined(separator: ",")))
        XCTAssertEqual(index.programs[0].bcbaParts.map(\.title), ["", "Measurement"])
        XCTAssertTrue(index.programs[1].bcbaParts.isEmpty)

        var p = TestData.program()
        XCTAssertFalse(ProtocolDocument.html(for: p, exportDate: Date()).contains("For the BCBA"))
        p.simplifiedProtocol = Self.sample
        p.forBCBA = "### Measurement\n- Count each trial."
        XCTAssertTrue(ProtocolDocument.html(for: p, exportDate: Date()).contains("Count each trial."))
        for version in [ProtocolVersion.simplified, .handout] {
            XCTAssertFalse(ProtocolDocument.html(for: p, exportDate: Date(), version: version).contains("Count each trial."))
        }
    }

    func testResponseDefinitionsAloneGetTheirOwnSummaryAndNoPageBreak() {
        var p = TestData.program()
        p.forBCBA = "### Response definitions\n- **Correct:** Names it."
        XCTAssertEqual(p.bcbaSummary, "What a correct and an incorrect response look like")
        let short = ProtocolDocument.html(for: p, exportDate: Date())
        XCTAssertTrue(short.contains("<h2>For the BCBA</h2>"))
        p.forBCBA = "### Response definitions\n- A\n\n### Measurement\n- B"
        XCTAssertEqual(p.bcbaSummary, "Scoring, measurement, goals and a fidelity checklist")
        XCTAssertTrue(ProtocolDocument.html(for: p, exportDate: Date()).contains("<h2 class=\"bcba\">For the BCBA</h2>"))
    }

    func testCombinedSimplifiedReport() {
        var a = TestData.program(id: "a", title: "Alpha")
        a.simplifiedProtocol = Self.sample
        let b = TestData.program(id: "b", title: "Beta")
        let html = ProtocolDocument.combinedHTML(for: [a, b], exportDate: Date(), version: .simplified)
        XCTAssertTrue(html.contains("2 programs · Simplified protocols"))
        XCTAssertTrue(html.contains("<h2>Steps</h2>"))
        XCTAssertTrue(html.contains("No simplified version of this program yet"), "Beta falls back to regular")
    }
}
