import XCTest
@testable import ProgramKit

final class DecodingTests: XCTestCase {
    func testTeachingOrderLinks() throws {
        let extra = ", \"teachFirst\": [{\"slug\": \"b\", \"title\": \"B\", \"reason\": \"Matches first\", \"note\": \"Helpful, not required\"}, {\"title\": \"C\", \"reason\": \"Why\"}, {\"slug\": \"bad\"}]"
        let programs = [TestData.programJSON(id: "a", extra: extra), TestData.programJSON(id: "b")].joined(separator: ",")
        let index = try ProgramIndexDecoder.decode(TestData.indexJSON(programs: programs))
        let first = index.programs[0].teachFirst
        XCTAssertEqual(first.map(\.displayTitle), ["B", "C [in development]"])
        XCTAssertEqual(first[0].detail, "Matches first. Helpful, not required.")
        XCTAssertTrue(index.programs[0].teachNext.isEmpty)
        XCTAssertTrue(index.programs[1].teachFirst.isEmpty, "older files have no links")
    }

    func testBundledFileDecodes() throws {
        let index = try ProgramIndexDecoder.decode(TestData.bundledData())
        XCTAssertEqual(index.formatVersion, 1)
        XCTAssertFalse(index.contentVersion.isEmpty)
        XCTAssertGreaterThanOrEqual(index.programs.count, 3)
        XCTAssertEqual(Set(index.programs.map(\.id)).count, index.programs.count, "ids must be unique")
    }

    func testEveryBundledProgramIsComplete() throws {
        let index = try ProgramIndexDecoder.decode(TestData.bundledData())
        for p in index.programs {
            XCTAssertEqual(p.disclaimer, "Run under the supervision of a BCBA.", p.id)
            XCTAssertFalse(p.sources.isEmpty, p.id)
            XCTAssertFalse(p.reviewedBy.isEmpty, p.id)
            XCTAssertFalse(p.reviewedDate.isEmpty, p.id)
            for section in [p.goal, p.teachingProcedure, p.promptingStrategy, p.errorCorrection, p.reinforcement, p.generalization] {
                XCTAssertFalse(section.isEmpty, p.id)
            }
            XCTAssertFalse(p.teachingProcedure.contains("Notes for reviewers"), p.id)
            XCTAssertFalse(p.generalization.contains("Not published"), "reviewer notes must not ship: \(p.id)")
            for s in p.sources { XCTAssertNotNil(s.publisherURL, "\(p.id): \(s.title)") }
            if p.isReviewed { XCTAssertTrue(p.reviewedBy.contains("BCBA"), p.id) }
        }
    }

    func testKnownProgramFields() throws {
        let index = try ProgramIndexDecoder.decode(TestData.bundledData())
        // A launch program, so it is in the bundle (backlog programs never are).
        let p = try XCTUnwrap(index.programs.first { $0.id == "prog-requesting-favorite-items-001" })
        XCTAssertEqual(p.domain, .language)
        XCTAssertEqual(p.subsection, "Asking for things")
        XCTAssertEqual(p.skillType, ["Mand"])
        XCTAssertEqual(p.assessmentTags.first?.label, "VB-MAPP · Mand · Level 1")
        XCTAssertFalse(p.targets.isEmpty)
        XCTAssertEqual(p.sources.first?.year, "2004")
    }

    func testReviewBadgeLabel() throws {
        let index = try ProgramIndexDecoder.decode(TestData.bundledData())
        var p = try XCTUnwrap(index.programs.first)
        XCTAssertEqual(p.reviewBadgeLabel, "BCBA reviewed · 1 reviewer")
        XCTAssertEqual(TestData.program().reviewBadgeLabel, "BCBA review pending")
        p.independentReviews = [IndependentReview(name: "Second Reviewer", credential: "BCBA", reviewedDate: "2000-02-01")]
        XCTAssertEqual(p.reviewBadgeLabel, "Independently reviewed")
    }

    func testProgramsNotPublishedYetAreLabeled() throws {
        let index = try ProgramIndexDecoder.decode(TestData.bundledData())
        let p = try XCTUnwrap(index.programs.first { $0.slug == "getting-dressed" })
        let titles = Set(index.programs.map(\.title))
        if !titles.contains("Undressing") {
            XCTAssertTrue(p.prerequisites.contains { $0.contains("see Undressing [in development]") })
        }
    }

    func testReviewDetails() throws {
        let index = try ProgramIndexDecoder.decode(TestData.bundledData())
        XCTAssertTrue(index.programs.allSatisfy(\.isReviewed), "drafts must not ship in the app")
        let p = try XCTUnwrap(index.programs.first { !$0.reviewHistory.isEmpty })
        XCTAssertTrue(p.reviewExplanation.contains("also maintains this library"))
        XCTAssertTrue(p.reviewExplanation.contains("No independent second review yet."))
        let last = try XCTUnwrap(p.reviewHistory.last)
        XCTAssertEqual(p.followUp(to: last), "Addressed: version \(p.version) was reviewed on \(p.reviewedDate).")
        XCTAssertEqual(p.webURL.absoluteString, "https://www.abaprogramlibrary.com/programs/\(p.slug).html")
        XCTAssertTrue(try XCTUnwrap(p.correctionEmail(to: "a@example.org")).absoluteString.hasPrefix("mailto:a@example.org?subject=Correction"))
        XCTAssertTrue(try XCTUnwrap(index.library.correctionURL(for: p)).absoluteString.contains("/issues/new?template=correction.md&title="))
    }

    func testReReviewNote() throws {
        var p = try XCTUnwrap(ProgramIndexDecoder.decode(TestData.bundledData()).programs.first)
        p.beingReReviewed = true
        XCTAssertTrue(try XCTUnwrap(p.reReviewNote).hasPrefix("Being re-reviewed."))
        p.beingReReviewed = false
        XCTAssertNil(p.reReviewNote)
        let old = try ProgramIndexDecoder.decode(TestData.indexJSON(programs: TestData.programJSON()))
        XCTAssertFalse(try XCTUnwrap(old.programs.first).beingReReviewed, "older files have no notice")
    }

    func testOptionalFieldsAndOldShapes() throws {
        // skillType as a single string, year as a number, no assessmentTags or contributors.
        let data = TestData.indexJSON(programs: TestData.programJSON(skillType: "\"Mand\"", year: "2002"))
        let p = try XCTUnwrap(ProgramIndexDecoder.decode(data).programs.first)
        XCTAssertEqual(p.skillType, ["Mand"])
        XCTAssertEqual(p.sources.first?.year, "2002")
        XCTAssertEqual(p.assessmentTags, [])
        XCTAssertEqual(p.contributors, [])
    }

    func testUnknownDomainSkipsOnlyThatProgram() throws {
        let data = TestData.indexJSON(programs: TestData.programJSON(id: "ok") + "," + TestData.programJSON(id: "new", domain: "Motor"))
        let index = try ProgramIndexDecoder.decode(data)
        XCTAssertEqual(index.programs.map(\.id), ["ok"])
    }

    func testNewerFormatIsRejected() {
        let data = TestData.indexJSON(formatVersion: 2, programs: TestData.programJSON())
        XCTAssertThrowsError(try ProgramIndexDecoder.decode(data)) { error in
            XCTAssertEqual(error as? ProgramIndexError, .unsupportedFormat(2))
        }
    }

    func testEmptyIndexIsRejected() {
        XCTAssertThrowsError(try ProgramIndexDecoder.decode(TestData.indexJSON(programs: "")))
    }

    func testMetaLabels() {
        let p = TestData.program(skillType: ["Listener", "Tact"])
        XCTAssertEqual(p.metaLine, "Language · Naming things · Listener, Tact")
        XCTAssertEqual(p.studiesCitedLabel, "1 study cited")
        XCTAssertEqual(p.pdfFileName, "p1-protocol.pdf")
        XCTAssertEqual(AssessmentTag(tool: "Vineland-3", domain: "Communication", subdomain: "Expressive").label,
                       "Vineland-3 · Communication · Expressive")
    }

    func testReviewerIdentityOldAndNewFiles() throws {
        // Older files have no "reviewers" list and no per-program "reviewer": both still load.
        let old = try ProgramIndexDecoder.decode(TestData.indexJSON(programs: TestData.programJSON()))
        XCTAssertEqual(old.reviewers, [])
        XCTAssertNil(old.programs.first?.reviewer)
        XCTAssertEqual(old.programs.first?.reviewStatusLine, "BCBA review pending. Version 0.1.")

        // New file: a synthetic test reviewer, not a real person.
        let reviewer = #"{"name": "Test Reviewer", "credential": "BCBA", "certifyingBody": "BACB", "certificationNumber": "0-00-00000"}"#
        let program = TestData.programJSON(extra: #", "reviewer": \#(reviewer)"#)
            .replacingOccurrences(of: #""status": "draft", "reviewedBy": "[PLACEHOLDER]", "reviewedDate": "[PLACEHOLDER]""#,
                                  with: #""status": "reviewed", "reviewedBy": "Test Reviewer, BCBA", "reviewedDate": "2000-01-01""#)
        let data = Data("""
        {"formatVersion": 1, "contentVersion": "x", "reviewers": [\(reviewer)], "programs": [\(program)]}
        """.utf8)
        let index = try ProgramIndexDecoder.decode(data)
        XCTAssertEqual(index.reviewers.first?.displayName, "Test Reviewer, BCBA (BACB certification 0-00-00000)")
        let p = try XCTUnwrap(index.programs.first)
        XCTAssertTrue(p.isReviewed)
        XCTAssertEqual(p.reviewStatusLine,
                       "Reviewed by Test Reviewer, BCBA (BACB certification 0-00-00000) on 2000-01-01. Covers version 0.1.")
        let html = ProtocolDocument.html(for: p, exportDate: Date())
        XCTAssertTrue(html.contains("Reviewed by Test Reviewer, BCBA (BACB certification 0-00-00000) on 2000-01-01"))
    }

    func testEvidenceDetailsOldAndNewFiles() throws {
        // Older file: no evidence fields; the card falls back to "1 study cited".
        let old = try XCTUnwrap(ProgramIndexDecoder.decode(TestData.indexJSON(programs: TestData.programJSON())).programs.first)
        XCTAssertNil(old.sources.first?.design)
        XCTAssertNil(old.sources.first?.evidenceLine)
        XCTAssertEqual(old.studiesCitedLabel, "1 study cited")

        let json = TestData.programJSON(extra: #", "evidenceSummary": "1 study: 1 single-case, 3 participants""#)
            .replacingOccurrences(of: #""role": "Primary study","#,
                                  with: #""role": "Primary study", "design": "single-case experimental design", "participants": 3, "ages": "4–8 years", "population": "autism", "evidenceNote": "Note.","#)
        let p = try XCTUnwrap(ProgramIndexDecoder.decode(TestData.indexJSON(programs: json)).programs.first)
        let s = try XCTUnwrap(p.sources.first)
        XCTAssertEqual(s.participants, "3")
        XCTAssertEqual(s.evidenceLine, "Single-case experimental design · 3 participants · 4–8 years · autism")
        XCTAssertEqual(p.studiesCitedLabel, "1 study: 1 single-case, 3 participants")
        XCTAssertTrue(ProtocolDocument.html(for: p, exportDate: Date()).contains("Evidence: Single-case experimental design · 3 participants"))

        // Round trip keeps participants a number.
        let encoded = String(decoding: try JSONEncoder().encode(s), as: UTF8.self)
        XCTAssertTrue(encoded.contains(#""participants":3"#))
    }
}
