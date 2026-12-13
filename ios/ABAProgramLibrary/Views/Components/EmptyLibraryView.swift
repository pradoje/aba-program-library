import SwiftUI

/// Shown on Search, Browse and the iPad detail column when the app's content has no programs
/// (a release build before any program is reviewed). Same wording as the website's empty state.
struct EmptyLibraryView: View {
    var body: some View {
        ContentUnavailableView {
            Label("No programs published yet", systemImage: "checkmark.seal")
        } description: {
            Text("Every program is reviewed by a BCBA before it appears here. The first programs are in review now.")
        } actions: {
            Label("Run under the supervision of a BCBA.", systemImage: "exclamationmark.shield.fill")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(Theme.reviewedForeground)
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
    }
}

#Preview {
    EmptyLibraryView()
}
