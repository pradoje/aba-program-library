import Foundation

enum AppConfig {
    /// Where the app looks for newer programs on launch (Phase D of the open-source plan).
    /// Nil until programs.json is published (for example on GitHub Pages once the repo is public),
    /// so for now the app only shows the bundled copy and makes no network requests.
    static let remoteIndexURL: URL? = nil

    /// Working name, shown in About and the PDF header. The App Store name is still to be decided.
    static let appName = "ABA Program Library"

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
}
