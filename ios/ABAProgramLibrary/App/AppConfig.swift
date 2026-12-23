import Foundation
import ProgramKit

enum AppConfig {
    /// Where the app looks for newer programs on launch: the website's copy, which holds reviewed
    /// programs only. This plain download is the app's only network request. Nil turns it off.
    static let remoteIndexURL: URL? = LibrarySettings.page("programs.json")

    /// The App Store name, shown in About and the PDF header. The icon label is "ABA Programs".
    static let appName = "ABA Program Library"

    /// Address for questions, corrections and program requests, shown in About. Set to nil to hide
    /// it. (The website's address is set separately: contactEmail in library.yml, or
    /// SITE_CONTACT_EMAIL in Vercel.)
    static let contactEmail: String? = "abaprogramlibrary@gmail.com"

    static var appVersion: String {
        let info = Bundle.main.infoDictionary
        let version = info?["CFBundleShortVersionString"] as? String ?? "?"
        let build = info?["CFBundleVersion"] as? String ?? "?"
        return "\(version) (\(build))"
    }
}

/// Keys for settings stored with @AppStorage.
enum SettingsKey {
    static let showAssessmentTags = "showAssessmentTags"
    static let compactList = "compactList"
    /// True when the user last chose Simplified on a program page.
    static let opensSimplified = "opensSimplified"
}
