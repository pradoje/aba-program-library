import SwiftUI
import ProgramKit

/// The top-level sections. A tab bar on iPhone, a sidebar on iPad.
enum AppSection: String, CaseIterable, Identifiable {
    case search, browse, saved, report, about
    var id: String { rawValue }

    var title: String {
        switch self {
        case .search: "Search"
        case .browse: "Browse"
        case .saved: "Saved"
        case .report: "Report"
        case .about: "About"
        }
    }

    var systemImage: String {
        switch self {
        case .search: "magnifyingglass"
        case .browse: "square.grid.2x2"
        case .saved: "bookmark"
        case .report: "list.bullet.clipboard"
        case .about: "info.circle"
        }
    }
}

/// Tab bar on iPhone and in narrow iPad multitasking widths; sidebar + list + detail on a full-width iPad.
struct RootView: View {
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var section: AppSection = .search
    @State private var selectedProgram: Program?

    private var usesSplitLayout: Bool {
        UIDevice.current.userInterfaceIdiom == .pad && sizeClass == .regular
    }

    var body: some View {
        if usesSplitLayout {
            SplitRootView(section: $section, selectedProgram: $selectedProgram)
        } else {
            TabRootView(section: $section)
        }
    }
}

/// The iPhone layout: one navigation stack per tab.
struct TabRootView: View {
    @Binding var section: AppSection

    var body: some View {
        TabView(selection: $section) {
            SearchView()
                .tint(Color.accentColor)
                .tabItem { Label(AppSection.search.title, systemImage: AppSection.search.systemImage) }
                .tag(AppSection.search)
            BrowseView()
                .tint(Color.accentColor)
                .tabItem { Label(AppSection.browse.title, systemImage: AppSection.browse.systemImage) }
                .tag(AppSection.browse)
            SavedView()
                .tint(Color.accentColor)
                .tabItem { Label(AppSection.saved.title, systemImage: AppSection.saved.systemImage) }
                .tag(AppSection.saved)
            ReportView()
                .tint(Color.accentColor)
                .tabItem { Label(AppSection.report.title, systemImage: AppSection.report.systemImage) }
                .tag(AppSection.report)
            AboutView()
                .tint(Color.accentColor)
                .tabItem { Label(AppSection.about.title, systemImage: AppSection.about.systemImage) }
                .tag(AppSection.about)
        }
        // Selected tab: teal in light mode, coral in dark (see Theme.indicator). Content keeps the app accent.
        .tint(Theme.indicator)
    }
}

#Preview {
    RootView()
        .environment(ProgramStore.preview)
}
