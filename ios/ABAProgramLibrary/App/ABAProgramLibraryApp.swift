import SwiftUI
import UIKit

@main
struct ABAProgramLibraryApp: App {
    @State private var store = ProgramStore()

    init() {
        // Large page titles one step smaller than the system default (Title 1 instead of Large Title),
        // still scaling with Dynamic Type.
        let base = UIFont.preferredFont(forTextStyle: .title1)
        let bold = base.fontDescriptor.withSymbolicTraits(.traitBold).map { UIFont(descriptor: $0, size: 0) } ?? base
        UINavigationBar.appearance().largeTitleTextAttributes = [.font: bold]
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .tint(Theme.accent)
                .task { await store.checkForUpdates() }
        }
    }
}
