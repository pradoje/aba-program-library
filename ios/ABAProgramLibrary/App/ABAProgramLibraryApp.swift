import SwiftUI

@main
struct ABAProgramLibraryApp: App {
    @State private var store = ProgramStore()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .task { await store.checkForUpdates() }
        }
    }
}
