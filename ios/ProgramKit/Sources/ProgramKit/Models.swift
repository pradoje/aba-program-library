import Foundation

/// The whole content file, as written by `scripts/build-index.js`.
public struct ProgramIndex: Codable, Equatable, Sendable {
    /// The highest `formatVersion` this build of the app can read.
    public static let supportedFormatVersion = 1

    public var formatVersion: Int
    /// Hash of the programs. Changes whenever any program changes.
    public var contentVersion: String
    /// BCBA reviewers who can approve programs (reviewers.yml). Empty in files written before it existed.
    public var reviewers: [Reviewer]
    public var programs: [Program]

    public init(formatVersion: Int = ProgramIndex.supportedFormatVersion, contentVersion: String,
                reviewers: [Reviewer] = [], programs: [Program]) {
        self.formatVersion = formatVersion
        self.contentVersion = contentVersion
        self.reviewers = reviewers
        self.programs = programs
    }

    private enum CodingKeys: String, CodingKey { case formatVersion, contentVersion, reviewers, programs }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        formatVersion = try c.decode(Int.self, forKey: .formatVersion)
        contentVersion = try c.decode(String.self, forKey: .contentVersion)
        reviewers = (try? c.decodeIfPresent([Lossy<Reviewer>].self, forKey: .reviewers))?.compactMap(\.value) ?? []
        // One program the app can't read (for example a new domain added after this release)
        // is skipped instead of failing the whole file.
        programs = try c.decode([Lossy<Program>].self, forKey: .programs).compactMap(\.value)
    }
}

public enum Domain: String, Codable, CaseIterable, Identifiable, Sendable {
    case language = "Language"
    case social = "Social"
    case dailyLiving = "Daily Living"
    case play = "Play"
    case academic = "Academic"

    public var id: String { rawValue }
    public var name: String { rawValue }
}

public enum ReviewStatus: String, Codable, Sendable {
    case draft
    case reviewed
}

/// A BCBA reviewer, from reviewers.yml. The certification number is stored only there; the build
/// copies it into programs.json for reviewed programs and the About screen.
public struct Reviewer: Codable, Hashable, Sendable {
    public var name: String
    public var credential: String
    public var certifyingBody: String?
    public var certificationNumber: String?

    public init(name: String, credential: String, certifyingBody: String? = "BACB", certificationNumber: String? = nil) {
        self.name = name
        self.credential = credential
        self.certifyingBody = certifyingBody
        self.certificationNumber = certificationNumber
    }

    /// "Juan Prado, BCBA (BACB certification 1-20-42600)"
    public var displayName: String {
        let base = "\(name), \(credential)"
        guard let number = certificationNumber, !number.isEmpty else { return base }
        return "\(base) (\(certifyingBody ?? "BACB") certification \(number))"
    }
}

public struct AssessmentTag: Codable, Hashable, Sendable {
    public var tool: String
    public var area: String?
    public var level: String?
    public var domain: String?
    public var subdomain: String?

    public init(tool: String, area: String? = nil, level: String? = nil, domain: String? = nil, subdomain: String? = nil) {
        self.tool = tool
        self.area = area
        self.level = level
        self.domain = domain
        self.subdomain = subdomain
    }

    /// "VB-MAPP · Tact · Level 3" or "Vineland-3 · Communication · Expressive".
    public var label: String {
        var parts = [tool]
        if let area { parts.append(area) }
        if let level { parts.append("Level \(level)") }
        if let domain { parts.append(domain) }
        if let subdomain { parts.append(subdomain) }
        return parts.joined(separator: " · ")
    }
}

public struct Source: Codable, Hashable, Sendable {
    public var authors: String
    /// A year, or "[PLACEHOLDER]" while unconfirmed.
    public var year: String
    public var title: String
    public var journal: String
    public var volume: String?
    public var issue: String?
    public var pages: String?
    public var doi: String?
    public var pmid: String?
    public var pmcid: String?
    public var url: String?
    /// "Primary study", "Replication" or "Review".
    public var role: String
    public var summary: String

    public init(authors: String, year: String, title: String, journal: String, volume: String? = nil,
                issue: String? = nil, pages: String? = nil, doi: String? = nil, pmid: String? = nil,
                pmcid: String? = nil, url: String? = nil, role: String, summary: String) {
        self.authors = authors
        self.year = year
        self.title = title
        self.journal = journal
        self.volume = volume
        self.issue = issue
        self.pages = pages
        self.doi = doi
        self.pmid = pmid
        self.pmcid = pmcid
        self.url = url
        self.role = role
        self.summary = summary
    }

    private enum CodingKeys: String, CodingKey {
        case authors, year, title, journal, volume, issue, pages, doi, pmid, pmcid, url, role, summary
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        authors = try c.decode(String.self, forKey: .authors)
        // build-index.js writes the year as a string, but accept a number too.
        if let n = try? c.decode(Int.self, forKey: .year) { year = String(n) } else { year = try c.decode(String.self, forKey: .year) }
        title = try c.decode(String.self, forKey: .title)
        journal = try c.decode(String.self, forKey: .journal)
        volume = try c.decodeIfPresent(String.self, forKey: .volume)
        issue = try c.decodeIfPresent(String.self, forKey: .issue)
        pages = try c.decodeIfPresent(String.self, forKey: .pages)
        doi = try c.decodeIfPresent(String.self, forKey: .doi)
        pmid = try c.decodeIfPresent(String.self, forKey: .pmid)
        pmcid = try c.decodeIfPresent(String.self, forKey: .pmcid)
        url = try c.decodeIfPresent(String.self, forKey: .url)
        role = try c.decode(String.self, forKey: .role)
        summary = try c.decode(String.self, forKey: .summary)
    }

    /// True when `doi` is a real DOI rather than a placeholder.
    public var hasDOI: Bool { doi?.hasPrefix("10.") == true }

    public var isReview: Bool { role == "Review" }
}

public struct Program: Codable, Identifiable, Hashable, Sendable {
    public var id: String
    public var title: String
    public var slug: String
    public var domain: Domain
    public var subsection: String
    public var skillType: [String]
    public var assessmentTags: [AssessmentTag]
    public var summary: String
    public var disclaimer: String
    public var prerequisites: [String]
    public var materials: [String]
    public var masteryCriteria: String
    public var targets: [String]
    public var sources: [Source]
    public var contributors: [String]
    public var status: ReviewStatus
    public var reviewedBy: String
    public var reviewedDate: String
    public var version: String
    /// The reviewer's public details, for reviewed programs (nil for drafts and older files).
    public var reviewer: Reviewer?

    // Body sections, as Markdown. See MarkdownBlocks for how they are split up.
    public var goal: String
    public var teachingProcedure: String
    public var promptingStrategy: String
    public var errorCorrection: String
    public var reinforcement: String
    public var generalization: String
    /// Plain-language version for behavior technicians ("### " parts; see `SimplifiedProtocol`).
    /// Nil until one is written for this program.
    public var simplifiedProtocol: String?

    public init(id: String, title: String, slug: String, domain: Domain, subsection: String, skillType: [String],
                assessmentTags: [AssessmentTag] = [], summary: String,
                disclaimer: String = Program.supervisionDisclaimer, prerequisites: [String], materials: [String],
                masteryCriteria: String, targets: [String], sources: [Source], contributors: [String] = [],
                status: ReviewStatus, reviewedBy: String, reviewedDate: String, version: String, goal: String,
                teachingProcedure: String, promptingStrategy: String, errorCorrection: String,
                reinforcement: String, generalization: String, simplifiedProtocol: String? = nil,
                reviewer: Reviewer? = nil) {
        self.id = id
        self.title = title
        self.slug = slug
        self.domain = domain
        self.subsection = subsection
        self.skillType = skillType
        self.assessmentTags = assessmentTags
        self.summary = summary
        self.disclaimer = disclaimer
        self.prerequisites = prerequisites
        self.materials = materials
        self.masteryCriteria = masteryCriteria
        self.targets = targets
        self.sources = sources
        self.contributors = contributors
        self.status = status
        self.reviewedBy = reviewedBy
        self.reviewedDate = reviewedDate
        self.version = version
        self.goal = goal
        self.teachingProcedure = teachingProcedure
        self.promptingStrategy = promptingStrategy
        self.errorCorrection = errorCorrection
        self.reinforcement = reinforcement
        self.generalization = generalization
        self.simplifiedProtocol = simplifiedProtocol
        self.reviewer = reviewer
    }

    private enum CodingKeys: String, CodingKey {
        case id, title, slug, domain, subsection, skillType, assessmentTags, summary, disclaimer, prerequisites,
             materials, masteryCriteria, targets, sources, contributors, status, reviewedBy, reviewedDate, version,
             goal, teachingProcedure, promptingStrategy, errorCorrection, reinforcement, generalization,
             simplifiedProtocol, reviewer
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        title = try c.decode(String.self, forKey: .title)
        slug = try c.decode(String.self, forKey: .slug)
        domain = try c.decode(Domain.self, forKey: .domain)
        subsection = try c.decode(String.self, forKey: .subsection)
        // Older drafts used a single string; the schema now always uses a list.
        if let one = try? c.decode(String.self, forKey: .skillType) { skillType = [one] } else { skillType = try c.decode([String].self, forKey: .skillType) }
        assessmentTags = try c.decodeIfPresent([AssessmentTag].self, forKey: .assessmentTags) ?? []
        summary = try c.decode(String.self, forKey: .summary)
        disclaimer = try c.decodeIfPresent(String.self, forKey: .disclaimer) ?? Program.supervisionDisclaimer
        prerequisites = try c.decode([String].self, forKey: .prerequisites)
        materials = try c.decode([String].self, forKey: .materials)
        masteryCriteria = try c.decode(String.self, forKey: .masteryCriteria)
        targets = try c.decode([String].self, forKey: .targets)
        sources = try c.decode([Source].self, forKey: .sources)
        contributors = try c.decodeIfPresent([String].self, forKey: .contributors) ?? []
        status = try c.decode(ReviewStatus.self, forKey: .status)
        reviewedBy = try c.decode(String.self, forKey: .reviewedBy)
        reviewedDate = try c.decode(String.self, forKey: .reviewedDate)
        version = try c.decode(String.self, forKey: .version)
        goal = try c.decode(String.self, forKey: .goal)
        teachingProcedure = try c.decode(String.self, forKey: .teachingProcedure)
        promptingStrategy = try c.decode(String.self, forKey: .promptingStrategy)
        errorCorrection = try c.decode(String.self, forKey: .errorCorrection)
        reinforcement = try c.decode(String.self, forKey: .reinforcement)
        generalization = try c.decode(String.self, forKey: .generalization)
        let simplified = try c.decodeIfPresent(String.self, forKey: .simplifiedProtocol)?
            .trimmingCharacters(in: .whitespacesAndNewlines)
        simplifiedProtocol = simplified?.isEmpty == false ? simplified : nil
        reviewer = try? c.decodeIfPresent(Reviewer.self, forKey: .reviewer)
    }
}

public extension Program {
    static let supervisionDisclaimer = "Run under the supervision of a BCBA."

    var isReviewed: Bool { status == .reviewed }

    /// "Juan Prado, BCBA (BACB certification 1-20-42600)", or reviewedBy when the file has no reviewer details.
    var reviewedByDisplay: String { reviewer?.displayName ?? reviewedBy }

    /// The review line under every protocol and in PDFs. A pending review never shows "Reviewed by pending".
    var reviewStatusLine: String {
        isReviewed
            ? "Reviewed by \(reviewedByDisplay) on \(reviewedDate). Covers version \(version)."
            : "BCBA review pending. Version \(version)."
    }

    /// "Listener, Tact"
    var skillsLabel: String { skillType.joined(separator: ", ") }

    /// "Language · Naming things · Listener, Tact"
    var metaLine: String { [domain.name, subsection, skillsLabel].filter { !$0.isEmpty }.joined(separator: " · ") }

    /// "3 studies cited"
    var studiesCitedLabel: String { sources.count == 1 ? "1 study cited" : "\(sources.count) studies cited" }

    /// The name used for the exported file.
    var pdfFileName: String { "\(slug)-protocol.pdf" }

    /// True when the program has a plain-language version for behavior technicians.
    var hasSimplifiedProtocol: Bool { simplifiedProtocol != nil }

    /// The simplified version split into its parts, or [] when there is none.
    var simplifiedParts: [SimplifiedProtocol.Part] { simplifiedProtocol.map(SimplifiedProtocol.parts) ?? [] }

    /// The name used for the exported file in the chosen version.
    func pdfFileName(_ version: ProtocolVersion) -> String {
        version == .simplified ? "\(slug)-simplified-protocol.pdf" : pdfFileName
    }
}

/// Decodes a value, or nil if it fails, so one bad element doesn't fail an array.
struct Lossy<T: Decodable>: Decodable {
    let value: T?
    init(from decoder: Decoder) throws { value = try? T(from: decoder) }
}
