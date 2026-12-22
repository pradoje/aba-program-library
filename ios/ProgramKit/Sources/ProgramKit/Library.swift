import Foundation

/// Library-wide settings from library.yml, carried in programs.json (`library`). The website
/// follows the same file, so the app and the site agree on whether the GitHub repository is public.
public struct LibrarySettings: Codable, Equatable, Sendable {
    public struct License: Codable, Equatable, Hashable, Sendable, Identifiable {
        public var id: String
        public var title: String
        public var text: String

        public init(id: String, title: String, text: String) {
            self.id = id
            self.title = title
            self.text = text
        }
    }

    /// False while the repository is private: show no GitHub links, show the licence texts here.
    public var repositoryPublic: Bool
    /// Only set while the repository is public.
    public var repositoryURL: URL?
    public var credit: String?
    public var licenses: [License]

    public init(repositoryPublic: Bool = false, repositoryURL: URL? = nil, credit: String? = nil, licenses: [License] = []) {
        self.repositoryPublic = repositoryPublic
        self.repositoryURL = repositoryURL
        self.credit = credit
        self.licenses = licenses
    }

    private enum CodingKeys: String, CodingKey { case repositoryPublic, repositoryURL, credit, licenses }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        repositoryPublic = (try? c.decodeIfPresent(Bool.self, forKey: .repositoryPublic)) ?? false
        let url = (try? c.decodeIfPresent(String.self, forKey: .repositoryURL)).flatMap { URL(string: $0) }
        // A URL is only used while the repository is public, so a stale one can't leak a private link.
        repositoryURL = repositoryPublic && url?.scheme == "https" ? url : nil
        credit = try? c.decodeIfPresent(String.self, forKey: .credit)
        licenses = (try? c.decodeIfPresent([Lossy<License>].self, forKey: .licenses))?.compactMap(\.value) ?? []
    }

    /// Settings for files written before `library` existed: private, no licences bundled.
    public static let unknown = LibrarySettings()

    /// The library's website, as siteUrl in library.yml (tests/library.test.js checks they match).
    public static let websiteURL = URL(string: "https://www.abaprogramlibrary.com")!

    /// GitHub page for new issues, or nil while the repository is private.
    public var issuesURL: URL? { repositoryURL?.appendingPathComponent("issues") }

    /// How to credit the library. Same text as CREDIT_TEXT in scripts/lib/library.js
    /// (tests/library.test.js checks they match).
    public static let creditText = "Adapted from the ABA Program Library, licensed under CC BY 4.0. Name the program and its version, say what you changed, and keep the line \"Run under the supervision of a BCBA.\""
}

public extension LibrarySettings {
    /// A page of the website, for example "privacy.html".
    static func page(_ path: String) -> URL { websiteURL.appendingPathComponent(path) }

    /// A new GitHub issue about this program, or nil while the repository is private.
    func correctionURL(for p: Program) -> URL? {
        guard let issuesURL else { return nil }
        return issuesURL.appendingPathComponent("new").appending(queryItems: [
            URLQueryItem(name: "template", value: "correction.md"),
            URLQueryItem(name: "title", value: p.correctionSubject),
        ])
    }
}

public extension Program {
    var correctionSubject: String { "Correction: \(title) (version \(version))" }

    /// The same report as a pre-filled email, with the website's wording (correctionMailto in build-site.js).
    func correctionEmail(to address: String) -> URL? {
        URL(string: "mailto:\(address)")?.appending(queryItems: [
            URLQueryItem(name: "subject", value: correctionSubject),
            URLQueryItem(name: "body", value: """
            Program: \(title)
            Program ID: \(id)
            Version: \(version)
            Page: \(webURL.absoluteString)

            What is wrong, and where (Protocol, Simplified or Sources)?



            A correction and a summary of it may be published with the program's history. Please don't include anything that could identify a client.

            """),
        ])
    }

    /// What happened after an earlier review, so an old note never reads like an open task.
    func followUp(to review: EarlierReview) -> String? {
        let newer: (String) -> Bool = { $0.compare(review.version, options: .numeric) == .orderedDescending }
        let next = reviewHistory.filter { newer($0.version) }
            .min { $0.version.compare($1.version, options: .numeric) == .orderedAscending }
        if let next { return "Version \(next.version) was reviewed on \(next.reviewedDate)." }
        guard newer(version) else { return nil }
        return isReviewed ? "Addressed: version \(version) was reviewed on \(reviewedDate)." : "Version \(version) is awaiting review."
    }
}
