import SwiftUI
import ProgramKit

struct AboutView: View {
    var body: some View {
        NavigationStack { AboutScreen() }
    }
}

/// The about screen without its navigation stack (see `SearchScreen`).
struct AboutScreen: View {
    @Environment(ProgramStore.self) private var store
    @AppStorage(SettingsKey.showAssessmentTags) private var showTags = false
    @AppStorage(SettingsKey.compactList) private var compact = false

    var body: some View {
        List {
            Section {
                Label("Run under the supervision of a BCBA.", systemImage: "exclamationmark.shield.fill")
                    .font(.headline)
                    .foregroundStyle(Theme.accent)
            }

            Section("Why this library exists") {
                Text("I'm Juan Prado, a Board Certified Behavior Analyst. I started ABA Program Library because clinicians often spend hours rebuilding programs that colleagues have already developed. My goal is to make those ideas easier to share, check against the research, and improve together.")
            }

            Section("Who this library is for") {
                Text("Behavior analysts (BCBAs and BCaBAs), the behavior technicians they supervise, and caregivers working with a BCBA. Each program has a regular protocol for supervisors and a plain-language simplified protocol for technicians. It is not a self-guided treatment plan.")
            }

            Section("Disclaimer") {
                Text("Protocols summarize published research for trained practitioners. They are a starting point, not a substitute for individualized assessment and clinical judgment.")
                Text("This app is an educational reference, not medical advice. It does not diagnose, assess or treat any condition.")
            }

            Section("How content is written") {
                BulletList(items: [
                    "Every protocol is an original, plain-language summary. No journal articles or passages are included in the app.",
                    "Every source links to its DOI, PubMed or publisher page.",
                    "Each study lists its design, number of participants, their ages and who took part. Most ABA studies are small single-case experiments; the library shows those details rather than giving a strength grade.",
                    "A BCBA review covers one version of a program: its regular protocol, its simplified protocol and its sources. It is not a review of any individual learner's plan.",
                    "Right now one BCBA, who also runs the library, reviews every program. There has been no independent or peer review yet, so the badge reads \"BCBA reviewed · 1 reviewer\". It changes to \"Independently reviewed\" only after a second, outside reviewer approves that version.",
                    "Some study details could not be confirmed from the full text. They are marked \"not confirmed\" in the program's sources.",
                    "AI-assisted tools were used while drafting the programs and during the literature review. The maintaining BCBA personally reviews every program before it is published.",
                ])
                Link("How programs are made, and known limits", destination: LibrarySettings.page("how-programs-are-made.html"))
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
                Toggle(isOn: $compact) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Compact program list")
                        Text("Shows each search result as its title and area only")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }
            } header: {
                Text("Display settings")
            } footer: {
                Text("Assessment tags are approximate matches made by hand, for orientation only; no assessment items or wording are used. VB-MAPP and Vineland are trademarks of their respective owners. This app is not affiliated with or endorsed by them.")
            }

            Section("How to credit this library") {
                Text(store.library.credit ?? LibrarySettings.creditText)
                    .textSelection(.enabled)
            }

            Section("Licences") {
                if store.library.licenses.isEmpty {
                    Text("Program content: Creative Commons Attribution 4.0 (CC BY 4.0). App code: MIT License.")
                } else {
                    ForEach(store.library.licenses) { license in
                        NavigationLink(license.title) { LicenseView(license: license) }
                    }
                }
            }

            // No donation link here: App Review allows tips to a developer only through in-app purchase.
            Section("Contribute and privacy") {
                Link("Request a program", destination: LibrarySettings.page("request.html"))
                Link("Ways to contribute", destination: LibrarySettings.page("contribute.html"))
                Link("Privacy and terms", destination: LibrarySettings.page("privacy.html"))
                Link("App support", destination: LibrarySettings.page("support.html"))
            }

            Section {
                if let email = AppConfig.contactEmail, let url = URL(string: "mailto:\(email)?subject=ABA%20Program%20Library") {
                    Link(destination: url) {
                        Label(email, systemImage: "envelope")
                    }
                    .accessibilityHint("Opens your email app")
                }
                // GitHub only while the repository is public (library.yml).
                if let issues = store.library.issuesURL {
                    Link(destination: issues) {
                        Label("GitHub issues", systemImage: "arrow.up.right.square")
                    }
                }
                if AppConfig.contactEmail == nil && store.library.issuesURL == nil {
                    Text("A contact address will be listed here soon.")
                }
            } header: {
                Text("Contact")
            } footer: {
                Text("For questions, corrections and program requests. Describe the protocol problem only and never include client details.")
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
