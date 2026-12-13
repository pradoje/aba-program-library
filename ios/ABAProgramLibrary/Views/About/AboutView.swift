import SwiftUI

struct AboutView: View {
    var body: some View {
        NavigationStack { AboutScreen() }
    }
}

/// The about screen without its navigation stack (see `SearchScreen`).
struct AboutScreen: View {
    @Environment(ProgramStore.self) private var store
    @AppStorage(SettingsKey.showAssessmentTags) private var showTags = false

    var body: some View {
        List {
            Section {
                Label("Run under the supervision of a BCBA.", systemImage: "exclamationmark.shield.fill")
                    .font(.headline)
                    .foregroundStyle(Color.accentColor)
            }

            Section("Disclaimer") {
                // Wording awaiting lalo's approval (flagged in the mockup).
                Text("Protocols summarize published research for trained practitioners. They are a starting point, not a substitute for individualized assessment and clinical judgment.")
            }

            Section("How content is written") {
                BulletList(items: [
                    "Every protocol is an original, plain-language summary. No journal articles or passages are included in the app.",
                    "Every source links to its DOI, PubMed or publisher page.",
                    "Each study lists its design, number of participants, their ages and who took part. Most ABA studies are small single-case experiments; the library shows those details rather than giving a strength grade.",
                    "A BCBA reviews each protocol before it is published; the reviewer and date appear on the protocol.",
                ])
            }

            Section {
                if store.reviewers.isEmpty {
                    Text("No reviewers listed yet.")
                } else {
                    ForEach(store.reviewers, id: \.self) { Text($0.displayName) }
                }
            } header: {
                Text("Reviewers")
            } footer: {
                Text("Certification can be verified in the BACB certificant registry.")
            }

            Section {
                Toggle(isOn: $showTags) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Show assessment tags")
                        Text("Adds VB-MAPP area and level and Vineland-3 subdomain to each protocol")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }
            } header: {
                Text("For BCBAs")
            } footer: {
                Text("VB-MAPP and Vineland are trademarks of their respective owners. This app is not affiliated with or endorsed by them.")
            }

            Section("Contact") {
                Text("Questions and corrections go through GitHub issues for now. Corrections are public: describe the protocol problem only and never include client details.")
            }

            Section {
            } footer: {
                Text("App \(AppConfig.appVersion) · \(store.programs.count) programs · content \(store.contentVersion)")
                    .frame(maxWidth: .infinity)
            }
        }
        .navigationTitle("About")
    }
}

#Preview {
    AboutView()
        .environment(ProgramStore.preview)
}
