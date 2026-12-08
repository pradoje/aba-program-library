import SwiftUI
import ProgramKit

/// Programs the user bookmarked. Stored on this device only.
struct SavedView: View {
    var body: some View {
        NavigationStack {
            SavedScreen()
                .programDestinations()
        }
    }
}

/// The saved screen without its navigation stack (see `SearchScreen`).
struct SavedScreen: View {
    @Environment(ProgramStore.self) private var store

    var body: some View {
        Group {
            if store.savedPrograms.isEmpty {
                ContentUnavailableView("No saved programs", systemImage: "bookmark",
                                       description: Text("Tap the bookmark on any program to keep it here."))
            } else {
                ScrollView {
                    LazyVStack(spacing: 12) {
                        ForEach(store.savedPrograms) { ProgramCard(program: $0) }
                    }
                    .padding(16)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Saved")
    }
}

#Preview("With saved") {
    SavedView()
        .environment(ProgramStore.preview)
}
