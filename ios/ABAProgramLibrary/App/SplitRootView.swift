import SwiftUI
import ProgramKit

/// The iPad layout: sections in a sidebar, the section's programs in the middle, the protocol on the right.
struct SplitRootView: View {
    @Environment(ProgramStore.self) private var store
    @Binding var section: AppSection
    @Binding var selectedProgram: Program?
    @State private var columnVisibility: NavigationSplitViewVisibility = .all
    @State private var reportJump: String?

    var body: some View {
        NavigationSplitView(columnVisibility: $columnVisibility) {
            List(AppSection.allCases, selection: sectionSelection) { item in
                Label(item.title, systemImage: item.systemImage)
                    .tag(item)
            }
            .navigationTitle("ABA Programs")
        } content: {
            Group {
                switch section {
                case .search: SearchScreen()
                case .browse: BrowseScreen()
                case .saved: SavedScreen()
                case .report: ReportListPane { reportJump = $0.id }
                case .about: AboutScreen()
                }
            }
            .navigationSplitViewColumnWidth(min: 320, ideal: 380, max: 480)
            .environment(\.openProgram, openInDetail)
        } detail: {
            NavigationStack {
                if section == .report {
                    ReportDetailPane(jumpTo: $reportJump)
                } else if store.programs.isEmpty && store.loadError == nil {
                    EmptyLibraryView()
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .background(Color(.systemGroupedBackground))
                } else if let selectedProgram {
                    ProgramDetailView(program: selectedProgram)
                        .id(selectedProgram.id)
                        .environment(\.openProgram, openInDetail)   // links to other programs replace this one
                } else {
                    ContentUnavailableView("Choose a program", systemImage: "doc.text",
                                           description: Text("Pick a program from the list to see its protocol and sources."))
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .background(Color(.systemGroupedBackground))
                }
            }
        }
        .navigationSplitViewStyle(.balanced)
    }

    private var openInDetail: OpenProgramAction {
        OpenProgramAction(selectedID: selectedProgram?.id) { selectedProgram = $0 }
    }

    /// The sidebar List needs an optional selection; ignore deselection so a section stays chosen.
    private var sectionSelection: Binding<AppSection?> {
        Binding(get: { section }, set: { if let new = $0 { section = new } })
    }
}

/// Lets program cards and rows open a program in the iPad detail column instead of pushing it.
/// Nil on iPhone, where they stay `NavigationLink`s.
struct OpenProgramAction {
    let selectedID: String?
    let open: (Program) -> Void

    func isSelected(_ program: Program) -> Bool { program.id == selectedID }
}

extension EnvironmentValues {
    @Entry var openProgram: OpenProgramAction? = nil
}

/// A `NavigationLink(value:)` on iPhone, a button that fills the detail column on iPad.
struct ProgramLink<Label: View>: View {
    @Environment(\.openProgram) private var openProgram
    let program: Program
    @ViewBuilder let label: () -> Label

    var body: some View {
        if let openProgram {
            Button { openProgram.open(program) } label: { label() }
        } else {
            NavigationLink(value: program) { label() }
        }
    }
}

#Preview(traits: .landscapeLeft) {
    SplitRootView(section: .constant(.search), selectedProgram: .constant(ProgramStore.previewProgram))
        .environment(ProgramStore.preview)
}
