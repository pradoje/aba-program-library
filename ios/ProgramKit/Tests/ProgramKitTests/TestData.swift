import Foundation
@testable import ProgramKit

enum TestData {
    /// The real file bundled in the app, read straight from the repo.
    static var bundledURL: URL {
        URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent() // ProgramKitTests
            .deletingLastPathComponent() // Tests
            .deletingLastPathComponent() // ProgramKit
            .deletingLastPathComponent() // ios
            .appendingPathComponent("ABAProgramLibrary/Resources/programs.json")
    }

    static func bundledData() throws -> Data { try Data(contentsOf: bundledURL) }

    static func program(id: String = "p1", title: String = "Sample program", domain: Domain = .language,
                        subsection: String = "Naming things", skillType: [String] = ["Tact"],
                        summary: String = "Teaches the learner something useful.", targets: [String] = ["ball"],
                        status: ReviewStatus = .draft, sources: [Source]? = nil) -> Program {
        Program(id: id, title: title, slug: id, domain: domain, subsection: subsection, skillType: skillType,
                summary: summary, prerequisites: ["Attends"], materials: ["Data sheet"], masteryCriteria: "80%",
                targets: targets, sources: sources ?? [source()], status: status, reviewedBy: "[PLACEHOLDER]",
                reviewedDate: "[PLACEHOLDER]", version: "0.1", goal: "Goal.", teachingProcedure: "1. Step.",
                promptingStrategy: "Prompt.", errorCorrection: "Correct.", reinforcement: "Reinforce.",
                generalization: "- New people")
    }

    static func source(doi: String? = "10.1901/jaba.1985.18-17", url: String? = "https://pubmed.ncbi.nlm.nih.gov/3997695/",
                       pmid: String? = "3997695", volume: String? = "18", issue: String? = "1",
                       pages: String? = "17–31", title: String = "The facilitative effects of incidental teaching on preposition use by autistic children") -> Source {
        Source(authors: "McGee, G. G., Krantz, P. J., & McClannahan, L. E.", year: "1985", title: title,
               journal: "Journal of Applied Behavior Analysis", volume: volume, issue: issue, pages: pages, doi: doi,
               pmid: pmid, url: url, role: "Primary study", summary: "Incidental teaching produced more generalization.")
    }

    static func indexJSON(formatVersion: Int = 1, contentVersion: String = "abc", programs: String) -> Data {
        Data("""
        {"formatVersion": \(formatVersion), "contentVersion": "\(contentVersion)", "programs": [\(programs)]}
        """.utf8)
    }

    static func programJSON(id: String = "p1", domain: String = "Language", skillType: String = "[\"Tact\"]",
                            year: String = "\"1985\"", extra: String = "") -> String {
        """
        {"id": "\(id)", "title": "Title \(id)", "slug": "\(id)", "domain": "\(domain)", "subsection": "Naming things",
         "skillType": \(skillType), "summary": "A summary long enough.", "disclaimer": "Run under the supervision of a BCBA.",
         "prerequisites": ["a"], "materials": ["b"], "masteryCriteria": "80%", "targets": ["in"],
         "sources": [{"authors": "A, B.", "year": \(year), "title": "T", "journal": "J", "doi": "10.1/x",
                      "role": "Primary study", "summary": "Found something useful."}],
         "status": "draft", "reviewedBy": "[PLACEHOLDER]", "reviewedDate": "[PLACEHOLDER]", "version": "0.1",
         "goal": "g", "teachingProcedure": "1. s", "promptingStrategy": "p", "errorCorrection": "e",
         "reinforcement": "r", "generalization": "- x"\(extra)}
        """
    }
}
