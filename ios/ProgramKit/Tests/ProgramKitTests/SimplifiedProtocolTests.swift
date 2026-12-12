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
