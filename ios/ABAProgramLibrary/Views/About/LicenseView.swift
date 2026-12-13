import SwiftUI
import ProgramKit

/// One licence's full text, shown in the app so About never has to link to the repository.
struct LicenseView: View {
    let license: LibrarySettings.License

    var body: some View {
        ScrollView {
            Text(license.text)
                .font(.footnote)
                .textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding()
        }
        .navigationTitle(license.title)
        .navigationBarTitleDisplayMode(.inline)
    }
}
