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
    /// Public/private repository setting, credit line and licence texts (library.yml).
    /// `.unknown` (private, nothing bundled) in files written before it existed.
    public var library: LibrarySettings
    /// Everyday names and abbreviations for search (search-terms.yml). Empty in older files.
    public var searchTerms: [SearchTerm]
    public var programs: [Program]

    public init(formatVersion: Int = ProgramIndex.supportedFormatVersion, contentVersion: String,
                reviewers: [Reviewer] = [], library: LibrarySettings = .unknown, searchTerms: [SearchTerm] = [],
                programs: [Program]) {
        self.formatVersion = formatVersion
        self.contentVersion = contentVersion
        self.reviewers = reviewers
        self.library = library
        self.searchTerms = searchTerms
        self.programs = programs
    }

    private enum CodingKeys: String, CodingKey { case formatVersion, contentVersion, reviewers, library, searchTerms, programs }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        formatVersion = try c.decode(Int.self, forKey: .formatVersion)
        contentVersion = try c.decode(String.self, forKey: .contentVersion)
        reviewers = (try? c.decodeIfPresent([Lossy<Reviewer>].self, forKey: .reviewers))?.compactMap(\.value) ?? []
        library = (try? c.decodeIfPresent(LibrarySettings.self, forKey: .library)) ?? .unknown
        searchTerms = (try? c.decodeIfPresent([Lossy<SearchTerm>].self, forKey: .searchTerms))?.compactMap(\.value) ?? []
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
    /// True for a reviewer who also maintains the library, so their review is not an independent one.
    public var maintainer: Bool?

    public init(name: String, credential: String, certifyingBody: String? = "BACB", certificationNumber: String? = nil,
                maintainer: Bool? = nil) {
        self.name = name
        self.credential = credential
        self.certifyingBody = certifyingBody
        self.certificationNumber = certificationNumber
        self.maintainer = maintainer
    }

    /// "Jane Doe, BCBA (BACB certification 1-00-00000)"
    public var displayName: String {
        let base = "\(name), \(credential)"
        guard let number = certificationNumber, !number.isEmpty else { return base }
        return "\(base) (\(certifyingBody ?? "BACB") certification \(number))"
    }
}

/// An earlier approval, for an earlier version of the program.
public struct EarlierReview: Codable, Hashable, Sendable {
    public var version: String
    public var reviewedBy: String
    public var reviewedDate: String
    /// Written at the time of that review.
    public var note: String?
}

/// A second review of the current version, by a BCBA who doesn't maintain the library.
public struct IndependentReview: Codable, Hashable, Sendable {
    public var name: String
    public var credential: String
    public var reviewedDate: String
}

/// One "Teach first" or "Teach next" entry, from teaching-order.yml.
public struct TeachingOrderLink: Codable, Hashable, Sendable {
    public static let note = "A suggested order. The supervising BCBA decides."

    /// Nil when that program is not published yet.
    public var slug: String?
    public var title: String
    public var reason: String
    /// A condition, such as "For spoken answers only".
    public var note: String?

    public init(slug: String?, title: String, reason: String, note: String? = nil) {
        self.slug = slug
        self.title = title
        self.reason = reason
        self.note = note
    }

    /// The title, labeled when the program is not published, as on the website.
    public var displayTitle: String { slug == nil ? "\(title) [in development]" : title }
    /// The reason, then the condition when there is one.
    public var detail: String { [reason, note].compactMap { $0 }.map { $0.hasSuffix(".") ? $0 : $0 + "." }.joined(separator: " ") }
}

/// How a source is counted, as sourceKind() in scripts/lib/evidence.js.
public enum SourceKind: CaseIterable, Sendable {
    case primary, review, guidance

    public var heading: String {
        switch self {
        case .primary: "Primary studies"
        case .review: "Reviews"
        case .guidance: "Professional guidance"
        }
    }

    public var note: String {
        switch self {
        case .primary: "Investigations with their own participants. The participant total adds up these studies only; we have not checked whether any of them share participants."
        case .review: "Reviews summarize other studies. Their study and participant counts are given in their own entries and are not added to the total."
        case .guidance: "Guidance from professional or public-health organizations. Not research studies."
        }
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
    /// "Primary study", "Replication", "Review" or "Guideline".
    public var role: String
    public var summary: String
    /// Evidence details (all optional, so older files still load). `design` is one of
    /// the fixed list in schema/program.schema.json; `participants` is a number, or text such as "not applicable".
    public var design: String?
    public var participants: String?
    public var ages: String?
    public var population: String?
    public var evidenceNote: String?

    public init(authors: String, year: String, title: String, journal: String, volume: String? = nil,
                issue: String? = nil, pages: String? = nil, doi: String? = nil, pmid: String? = nil,
                pmcid: String? = nil, url: String? = nil, role: String, summary: String, design: String? = nil,
                participants: String? = nil, ages: String? = nil, population: String? = nil, evidenceNote: String? = nil) {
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
        self.design = design
        self.participants = participants
        self.ages = ages
        self.population = population
        self.evidenceNote = evidenceNote
    }

    private enum CodingKeys: String, CodingKey {
        case authors, year, title, journal, volume, issue, pages, doi, pmid, pmcid, url, role, summary,
             design, participants, ages, population, evidenceNote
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
        design = try? c.decodeIfPresent(String.self, forKey: .design)
        // A number in programs.json, or text such as "not applicable".
        if let n = try? c.decodeIfPresent(Int.self, forKey: .participants) { participants = String(n) }
        else { participants = try? c.decodeIfPresent(String.self, forKey: .participants) }
        ages = try? c.decodeIfPresent(String.self, forKey: .ages)
        population = try? c.decodeIfPresent(String.self, forKey: .population)
        evidenceNote = try? c.decodeIfPresent(String.self, forKey: .evidenceNote)
    }

    /// Custom encoding keeps `participants` a number when it is one, as in programs.json.
    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(authors, forKey: .authors)
        try c.encode(year, forKey: .year)
        try c.encode(title, forKey: .title)
        try c.encode(journal, forKey: .journal)
        try c.encodeIfPresent(volume, forKey: .volume)
        try c.encodeIfPresent(issue, forKey: .issue)
        try c.encodeIfPresent(pages, forKey: .pages)
        try c.encodeIfPresent(doi, forKey: .doi)
        try c.encodeIfPresent(pmid, forKey: .pmid)
        try c.encodeIfPresent(pmcid, forKey: .pmcid)
        try c.encodeIfPresent(url, forKey: .url)
        try c.encode(role, forKey: .role)
        try c.encode(summary, forKey: .summary)
        try c.encodeIfPresent(design, forKey: .design)
        if let participants, let n = Int(participants) { try c.encode(n, forKey: .participants) }
        else { try c.encodeIfPresent(participants, forKey: .participants) }
        try c.encodeIfPresent(ages, forKey: .ages)
        try c.encodeIfPresent(population, forKey: .population)
        try c.encodeIfPresent(evidenceNote, forKey: .evidenceNote)
    }

    /// "Single-case experimental design · 3 participants · 6–18 years · autism", as on the website.
    public var evidenceLine: String? {
        guard let design, !design.isEmpty else { return nil }
        let show: (String) -> String = { $0 == "unconfirmed" ? "not confirmed" : $0 }
        var parts = [design.prefix(1).uppercased() + design.dropFirst()]
        if let participants {
            if let n = Int(participants) { parts.append(n == 1 ? "1 participant" : "\(n) participants") }
            else if participants != "not applicable" { parts.append("participants \(show(participants))") }
        }
        if let ages, ages != "not applicable" { parts.append(ages == "unconfirmed" ? "ages not confirmed" : ages) }
        if let population, !population.hasPrefix("not applicable") { parts.append(show(population)) }
        return parts.joined(separator: " · ")
    }

    /// True for guidance pages (not studies).
    public var isGuideline: Bool { role == "Guideline" }

    /// True when `doi` is a real DOI rather than a placeholder.
    public var hasDOI: Bool { doi?.hasPrefix("10.") == true }

    public var isReview: Bool { role == "Review" }

    public var kind: SourceKind {
        if isGuideline { return .guidance }
        return isReview || design == "systematic review or meta-analysis" || design == "narrative review" ? .review : .primary
    }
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
    /// Card line built by the website build, e.g. "3 studies: 2 single-case, 1 randomized trial,
    /// 44 participants". Nil in older files.
    public var evidenceSummary: String?
    /// Ids of shared clinical defaults (clinical-defaults.yml) this program uses that are not
    /// approved yet. Empty once approved and in older files.
    public var pendingDefaults: [String]
    /// Earlier titles, so a renamed program is still found by its old name.
    public var formerTitles: [String]
    /// Earlier approvals, each for the version it covered.
    public var reviewHistory: [EarlierReview]
    public var independentReviews: [IndependentReview]
    /// Approved before the one-at-a-time re-review began and not re-read yet. False in older files.
    public var beingReReviewed: Bool

    // Body sections, as Markdown. See MarkdownBlocks for how they are split up.
    public var goal: String
    public var teachingProcedure: String
    public var promptingStrategy: String
    public var errorCorrection: String
    /// Who the program is not for, and when to ask the BCBA first. Required for launch programs;
    /// nil in backlog programs that don't have it yet and in older files.
    public var whenNotToUse: String?
    /// How the learner shows they want to stop, what the instructor does, and when to tell the BCBA.
    /// Required for launch programs; nil in older files.
    public var assentAndStopping: String?
    public var reinforcement: String
    public var generalization: String
    /// Plain-language version for behavior technicians ("### " parts; see `SimplifiedProtocol`).
    /// Nil until one is written for this program.
    public var simplifiedProtocol: String?
    /// Optional sections for the supervising BCBA ("### " parts): response definitions, measurement, what
    /// to do if progress stalls, sample goals, a fidelity checklist and adaptations. Nil for most programs.
    public var forBCBA: String?
    /// Suggested programs to teach before and after this one. Empty when there are none and in older files.
    public var teachFirst: [TeachingOrderLink]
    public var teachNext: [TeachingOrderLink]

    public init(id: String, title: String, slug: String, domain: Domain, subsection: String, skillType: [String],
                assessmentTags: [AssessmentTag] = [], summary: String,
                disclaimer: String = Program.supervisionDisclaimer, prerequisites: [String], materials: [String],
                masteryCriteria: String, targets: [String], sources: [Source], contributors: [String] = [],
                status: ReviewStatus, reviewedBy: String, reviewedDate: String, version: String, goal: String,
                teachingProcedure: String, promptingStrategy: String, errorCorrection: String,
                reinforcement: String, generalization: String, simplifiedProtocol: String? = nil,
                reviewer: Reviewer? = nil, evidenceSummary: String? = nil,
                whenNotToUse: String? = nil, assentAndStopping: String? = nil, pendingDefaults: [String] = [],
                formerTitles: [String] = [], reviewHistory: [EarlierReview] = [],
                independentReviews: [IndependentReview] = [], forBCBA: String? = nil,
                teachFirst: [TeachingOrderLink] = [], teachNext: [TeachingOrderLink] = [],
                beingReReviewed: Bool = false) {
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
        self.whenNotToUse = whenNotToUse
        self.pendingDefaults = pendingDefaults
        self.assentAndStopping = assentAndStopping
        self.reinforcement = reinforcement
        self.generalization = generalization
        self.simplifiedProtocol = simplifiedProtocol
        self.reviewer = reviewer
        self.evidenceSummary = evidenceSummary
        self.formerTitles = formerTitles
        self.reviewHistory = reviewHistory
        self.independentReviews = independentReviews
        self.forBCBA = forBCBA
        self.teachFirst = teachFirst
        self.teachNext = teachNext
        self.beingReReviewed = beingReReviewed
    }

    private enum CodingKeys: String, CodingKey {
        case id, title, slug, domain, subsection, skillType, assessmentTags, summary, disclaimer, prerequisites,
             materials, masteryCriteria, targets, sources, contributors, status, reviewedBy, reviewedDate, version,
             goal, teachingProcedure, promptingStrategy, errorCorrection, reinforcement, generalization,
             simplifiedProtocol, reviewer, evidenceSummary, whenNotToUse, assentAndStopping, pendingDefaults,
             formerTitles, reviewHistory, independentReviews, forBCBA, teachFirst, teachNext, beingReReviewed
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
        whenNotToUse = Self.optionalText(c, .whenNotToUse)
        assentAndStopping = Self.optionalText(c, .assentAndStopping)
        forBCBA = Self.optionalText(c, .forBCBA)
        pendingDefaults = (try? c.decodeIfPresent([String].self, forKey: .pendingDefaults)) ?? []
        reinforcement = try c.decode(String.self, forKey: .reinforcement)
        generalization = try c.decode(String.self, forKey: .generalization)
        let simplified = try c.decodeIfPresent(String.self, forKey: .simplifiedProtocol)?
            .trimmingCharacters(in: .whitespacesAndNewlines)
        simplifiedProtocol = simplified?.isEmpty == false ? simplified : nil
        reviewer = try? c.decodeIfPresent(Reviewer.self, forKey: .reviewer)
        evidenceSummary = try? c.decodeIfPresent(String.self, forKey: .evidenceSummary)
        formerTitles = (try? c.decodeIfPresent([String].self, forKey: .formerTitles)) ?? []
        reviewHistory = (try? c.decodeIfPresent([Lossy<EarlierReview>].self, forKey: .reviewHistory))?.compactMap(\.value) ?? []
        independentReviews = (try? c.decodeIfPresent([Lossy<IndependentReview>].self, forKey: .independentReviews))?.compactMap(\.value) ?? []
        beingReReviewed = (try? c.decodeIfPresent(Bool.self, forKey: .beingReReviewed)) ?? false
        teachFirst = (try? c.decodeIfPresent([Lossy<TeachingOrderLink>].self, forKey: .teachFirst))?.compactMap(\.value) ?? []
        teachNext = (try? c.decodeIfPresent([Lossy<TeachingOrderLink>].self, forKey: .teachNext))?.compactMap(\.value) ?? []
    }

    /// An optional Markdown section: nil when missing, not a string, or blank.
    private static func optionalText(_ c: KeyedDecodingContainer<CodingKeys>, _ key: CodingKeys) -> String? {
        let text = (try? c.decodeIfPresent(String.self, forKey: key))?.trimmingCharacters(in: .whitespacesAndNewlines)
        return text?.isEmpty == false ? text : nil
    }
}

public extension Program {
    static let supervisionDisclaimer = "Run under the supervision of a BCBA."

    /// Shown with drafts that use shared clinical wording not yet approved; nil otherwise.
    var pendingDefaultsNote: String? {
        pendingDefaults.isEmpty ? nil : "Some wording here (for example the shared assent and stopping steps) is used by several programs and is also waiting for BCBA approval."
    }

    var isReviewed: Bool { status == .reviewed }

    /// Badge text, the same words as the website: "Independently reviewed" only after a second
    /// review by someone who doesn't maintain the library.
    var reviewBadgeLabel: String {
        guard isReviewed else { return "BCBA review pending" }
        return independentReviews.isEmpty ? "BCBA reviewed · 1 reviewer" : "Independently reviewed"
    }

    /// Shown while the program waits for its re-review, in the website's words; nil otherwise.
    var reReviewNote: String? {
        isReviewed && beingReReviewed
            ? "Being re-reviewed. Our BCBA reviewer is re-reading every program in full, one at a time. This is the last approved version."
            : nil
    }

    /// "Jane Doe, BCBA (BACB certification 1-00-00000)", or reviewedBy when the file has no reviewer details.
    var reviewedByDisplay: String { reviewer?.displayName ?? reviewedBy }

    /// The review line under every protocol and in PDFs. A pending review never shows "Reviewed by pending".
    var reviewStatusLine: String {
        isReviewed
            ? "Reviewed by \(reviewedByDisplay) on \(reviewedDate). Covers version \(version)."
            : "BCBA review pending. Version \(version)."
    }

    /// Who reviewed this version and how independent that review was, in the website's words.
    var reviewExplanation: String {
        guard isReviewed else { return "Version \(version) has not been approved by a BCBA yet." }
        let who = reviewer.map { "\($0.name), \($0.credential)" } ?? reviewedBy
        var text = "Reviewed by \(who) on \(reviewedDate) · version \(version)."
        if reviewer?.maintainer == true {
            text += " The reviewer also maintains this library and helped develop this program."
        }
        if independentReviews.isEmpty {
            text += " No independent second review yet."
        } else {
            let names = independentReviews.map { "\($0.name), \($0.credential) (\($0.reviewedDate))" }.joined(separator: "; ")
            text += " Independently reviewed by \(names), who did not develop this edition."
        }
        return text + " This is a clinical review, not journal peer review."
    }

    /// The program's page on the website.
    var webURL: URL { LibrarySettings.websiteURL.appendingPathComponent("programs/\(slug).html") }

    /// Credit line for "Copy attribution", the same text as the website's.
    var attribution: String {
        "\"\(title)\" (version \(version)), ABA Program Library contributors, \(webURL.absoluteString). Licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Changes: [describe what you changed, or write \"none\"]. Run under the supervision of a BCBA."
    }

    /// "Listener, Tact"
    var skillsLabel: String { skillType.joined(separator: ", ") }

    /// "Language · Naming things · Listener, Tact"
    var metaLine: String { [domain.name, subsection, skillsLabel].filter { !$0.isEmpty }.joined(separator: " · ") }

    /// The card line: "3 studies: 2 single-case, 1 randomized trial, 44 participants" from
    /// programs.json, or "3 studies cited" for older files.
    var studiesCitedLabel: String {
        if let evidenceSummary, !evidenceSummary.isEmpty { return evidenceSummary }
        return sources.count == 1 ? "1 study cited" : "\(sources.count) studies cited"
    }

    /// The Goal section split before its "How this fits the research" note, which screens show
    /// collapsed (same words). PDFs print `goal` whole.
    var goalParts: (goal: String, researchNote: String?) {
        guard let lead = goal.range(of: "**How this fits the research.**") else { return (goal, nil) }
        return (goal[..<lead.lowerBound].trimmingCharacters(in: .whitespacesAndNewlines),
                goal[lead.upperBound...].trimmingCharacters(in: .whitespacesAndNewlines))
    }

    /// The name used for the exported file.
    var pdfFileName: String { "\(slug)-protocol.pdf" }

    /// True when the program has a plain-language version for behavior technicians.
    var hasSimplifiedProtocol: Bool { simplifiedProtocol != nil }

    /// The simplified version split into its parts, or [] when there is none.
    var simplifiedParts: [SimplifiedProtocol.Part] { simplifiedProtocol.map(SimplifiedProtocol.parts) ?? [] }

    /// The "For the BCBA" sections split into their parts, or [] when there are none.
    var bcbaParts: [SimplifiedProtocol.Part] { forBCBA.map(SimplifiedProtocol.parts) ?? [] }

    /// True when the section has only what a correct and an incorrect response look like.
    var hasOnlyResponseDefinitions: Bool { bcbaParts.map(\.title) == ["Response definitions"] }

    /// One line under the "For the BCBA" heading, matching the website.
    var bcbaSummary: String {
        hasOnlyResponseDefinitions ? "What a correct and an incorrect response look like"
            : "Scoring, measurement, goals and a fidelity checklist"
    }

    /// The name used for the exported file in the chosen version.
    func pdfFileName(_ version: ProtocolVersion) -> String {
        switch version {
        case .regular: pdfFileName
        case .simplified: "\(slug)-simplified-protocol.pdf"
        case .handout: "\(slug)-handout.pdf"
        }
    }
}

/// Skill types for the Search filter: the programs' own `skillType` tags with a plain word after the
/// behavior-analytic one. Keep in sync with scripts/lib/skills.js.
public enum SkillFilter {
    public struct Skill: Hashable, Sendable {
        /// The value in a program's `skillType`.
        public let tag: String
        public let label: String
    }

    public struct Group: Hashable, Sendable {
        public let title: String
        public let skills: [Skill]

        public init(title: String, skills: [Skill]) {
            self.title = title
            self.skills = skills
        }
    }

    public static let groups: [Group] = [
        Group(title: "Verbal behavior", skills: [
            Skill(tag: "Mand", label: "Mand (requesting)"),
            Skill(tag: "Tact", label: "Tact (naming)"),
            Skill(tag: "Listener", label: "Listener responding"),
            Skill(tag: "Echoic", label: "Echoic (repeating)"),
            Skill(tag: "Intraverbal", label: "Intraverbal (answering)"),
        ]),
        Group(title: "Other skill types", skills: [
            Skill(tag: "Chaining", label: "Chaining (multi-step routines)"),
            Skill(tag: "Help seeking", label: "Help seeking"),
            Skill(tag: "Imitation", label: "Imitation"),
            Skill(tag: "Matching", label: "Matching"),
            Skill(tag: "Play", label: "Play"),
            Skill(tag: "Safety", label: "Safety"),
            Skill(tag: "Self-care", label: "Self-care"),
            Skill(tag: "Self-management", label: "Self-management"),
            Skill(tag: "Social", label: "Social"),
        ]),
    ]

    public static func label(_ tag: String) -> String {
        groups.flatMap(\.skills).first { $0.tag == tag }?.label ?? tag
    }
}

/// Decodes a value, or nil if it fails, so one bad element doesn't fail an array.
struct Lossy<T: Decodable>: Decodable {
    let value: T?
    init(from decoder: Decoder) throws { value = try? T(from: decoder) }
}
