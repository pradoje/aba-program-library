import SwiftUI

struct RootView: View {
    var body: some View {
        TabView {
            SearchView()
                .tabItem { Label("Search", systemImage: "magnifyingglass") }
            BrowseView()
                .tabItem { Label("Browse", systemImage: "square.grid.2x2") }
            SavedView()
                .tabItem { Label("Saved", systemImage: "bookmark") }
            AboutView()
                .tabItem { Label("About", systemImage: "info.circle") }
        }
    }
}

#Preview {
    RootView()
        .environment(ProgramStore.preview)
}
