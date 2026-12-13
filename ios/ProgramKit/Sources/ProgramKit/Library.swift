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

    /// GitHub page for new issues, or nil while the repository is private.
    public var issuesURL: URL? { repositoryURL?.appendingPathComponent("issues") }

    /// How to credit the library. Same text as CREDIT_TEXT in scripts/lib/library.js
    /// (tests/library.test.js checks they match).
    public static let creditText = "Adapted from the ABA Program Library, licensed under CC BY 4.0. Name the program and its version, say what you changed, and keep the line \"Run under the supervision of a BCBA.\""
}
