import XCTest
@testable import ProgramKit

final class MarkdownBlocksTests: XCTestCase {
    func testParagraphNumberedAndTrailingParagraph() {
        let md = """
        Used mainly from Phase III onward:
        1. Show the correct picture.
        2. Prompt the learner
           to give it.

        After 3 to 4 errors, simplify.
        """
        XCTAssertEqual(MarkdownBlocks.parse(md), [
            .paragraph("Used mainly from Phase III onward:"),
            .numbered([NumberedItem(number: 1, text: "Show the correct picture."),
                       NumberedItem(number: 2, text: "Prompt the learner to give it.")]),
            .paragraph("After 3 to 4 errors, simplify."),
        ])
    }

    func testParagraphDirectlyAfterList() {
        let md = "1. One\n2. Two\nIf errors persist, assess."
        XCTAssertEqual(MarkdownBlocks.parse(md), [
            .numbered([NumberedItem(number: 1, text: "One"), NumberedItem(number: 2, text: "Two")]),
            .paragraph("If errors persist, assess."),
        ])
    }

    func testBullets() {
        XCTAssertEqual(MarkdownBlocks.parse("Suggested draft:\n- **Speaker:** model\n- Listener"), [
            .paragraph("Suggested draft:"),
            .bullets(["**Speaker:** model", "Listener"]),
        ])
    }

    func testNumbersInsideTextAreNotSteps() {
        XCTAssertEqual(MarkdownBlocks.parse("2019 was a year.\n3–5 s wait"), [.paragraph("2019 was a year. 3–5 s wait")])
    }

    func testEveryBundledSectionParses() throws {
        for p in try ProgramIndexDecoder.decode(TestData.bundledData()).programs {
            let steps = MarkdownBlocks.parse(p.teachingProcedure).compactMap { block -> [NumberedItem]? in
                if case .numbered(let items) = block { return items } else { return nil }
            }.flatMap { $0 }
            XCTAssertGreaterThanOrEqual(steps.count, 5, p.id)
            XCTAssertEqual(steps.map(\.number), Array(1...steps.count), p.id)
        }
    }
}

final class ReviewMarkerTests: XCTestCase {
    func testFindsPlaceholderAndReviewMarkers() {
        let s = "Order is [PLACEHOLDER]. Goal `[REVIEW: confirm]` and [PLACEHOLDER — BCBA to set] end"
        let found = ReviewMarkers.ranges(in: s).map { String(s[$0]) }
        XCTAssertEqual(found, ["[PLACEHOLDER]", "[REVIEW: confirm]", "[PLACEHOLDER — BCBA to set]"])
        XCTAssertTrue(ReviewMarkers.contains(s))
        XCTAssertFalse(ReviewMarkers.contains("Nothing here [1]"))
    }

    func testUnclosedMarkerRunsToEnd() {
        let s = "See [PLACEHOLDER: not closed"
        XCTAssertEqual(ReviewMarkers.ranges(in: s).map { String(s[$0]) }, ["[PLACEHOLDER: not closed"])
    }
}

final class CitationTests: XCTestCase {
    func testAPACitation() {
        XCTAssertEqual(TestData.source().apaCitation,
                       "McGee, G. G., Krantz, P. J., & McClannahan, L. E. (1985). The facilitative effects of incidental teaching on preposition use by autistic children. Journal of Applied Behavior Analysis, 18(1), 17–31. https://doi.org/10.1901/jaba.1985.18-17")
    }

    func testAPAWithoutVolumeOrDOI() {
        let s = TestData.source(doi: nil, url: "https://example.org/a", pmid: nil, volume: nil, issue: nil, pages: nil, title: "Does it work?")
        XCTAssertEqual(s.apaCitation, "McGee, G. G., Krantz, P. J., & McClannahan, L. E. (1985). Does it work? Journal of Applied Behavior Analysis. https://example.org/a")
    }

    func testLinks() {
        let s = TestData.source()
        XCTAssertEqual(s.publisherURL?.absoluteString, "https://doi.org/10.1901/jaba.1985.18-17")
        XCTAssertEqual(s.pubMedURL?.absoluteString, "https://pubmed.ncbi.nlm.nih.gov/3997695/")

        let placeholderDOI = TestData.source(doi: "[PLACEHOLDER]", url: "https://pubmed.ncbi.nlm.nih.gov/1/", pmid: nil)
        XCTAssertEqual(placeholderDOI.publisherURL?.absoluteString, "https://pubmed.ncbi.nlm.nih.gov/1/")
        XCTAssertNil(placeholderDOI.pubMedURL, "no second link to the same page")

        let fromPMID = TestData.source(url: nil, pmid: "42")
        XCTAssertEqual(fromPMID.pubMedURL?.absoluteString, "https://pubmed.ncbi.nlm.nih.gov/42/")
    }
}

final class ProtocolDocumentTests: XCTestCase {
    func testInlineMarkdown() {
        XCTAssertEqual(InlineMarkdown.html("**Bold** and *it* and `[REVIEW: x]` & <b>"),
                       "<strong>Bold</strong> and <em>it</em> and <code><mark>[REVIEW: x]</mark></code> &amp; &lt;b&gt;")
        XCTAssertEqual(InlineMarkdown.html("snake_case_word stays"), "snake_case_word stays")
        XCTAssertEqual(InlineMarkdown.html("_Not published._"), "<em>Not published.</em>")
    }

    func testDocumentHasRequiredParts() throws {
        let p = try XCTUnwrap(ProgramIndexDecoder.decode(TestData.bundledData()).programs.first { $0.id == "prog-requesting-favorite-items-001" })
        let date = Date(timeIntervalSince1970: 1_796_688_000) // Dec 8, 2026
        let html = ProtocolDocument.html(for: p, exportDate: date)
        for needle in ["Requesting Favorite Items (Early Mands)", "Run under the supervision of a BCBA.", "Teaching procedure",
                       "Prompting strategy", "Error correction", "Reinforcement", "Mastery criteria", "Generalization",
                       "Sources", "https://doi.org/10.1901/jaba.2004.37-129", "Review status: BCBA review pending", "BCBA review pending", "<ol start=\"1\">"] {
            XCTAssertTrue(html.contains(needle), "missing \(needle)")
        }
        XCTAssertFalse(html.contains("VB-MAPP"), "assessment tags are not exported")
        XCTAssertFalse(html.contains("Notes for reviewers"))
    }

    func testReviewedProgramHasNoPendingNote() {
        let html = ProtocolDocument.html(for: TestData.program(status: .reviewed), exportDate: Date())
        XCTAssertFalse(html.contains("BCBA review pending"))
    }
}
