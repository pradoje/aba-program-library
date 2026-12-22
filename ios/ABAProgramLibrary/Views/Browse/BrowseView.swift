import SwiftUI
import ProgramKit

/// Programs grouped by domain, then subsection, with planned subsections listed as "Not in the library yet: …".
struct BrowseView: View {
    var body: some View {
        NavigationStack {
            BrowseScreen()
                .programDestinations()
        }
    }
}

/// The browse screen without its navigation stack (see `SearchScreen`).
struct BrowseScreen: View {
    @Environment(ProgramStore.self) private var store

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 24) {
                if store.programs.isEmpty && store.loadError == nil {
                    EmptyLibraryView().padding(.top, 32)
                }
                if !store.programs.isEmpty {
                    ForEach(BrowseGroups.groups(for: store.programs)) { group in
                        DomainSection(group: group)
                    }
                    RequestProgramLink()
                }
            }
            .padding(16)
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Browse")
    }
}

struct DomainSection: View {
    let group: DomainGroup

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("\(group.domain.name) · \(group.programCount)")
                .font(.title3.weight(.semibold))
                .accessibilityAddTraits(.isHeader)

            ForEach(group.subsections) { sub in
                VStack(alignment: .leading, spacing: 6) {
                    Text(sub.name)
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.secondary)
                        .textCase(.uppercase)
                        .padding(.leading, 4)
                    VStack(spacing: 0) {
                        ForEach(Array(sub.programs.enumerated()), id: \.element.id) { index, program in
                            if index > 0 { Divider().padding(.leading, 16) }
                            BrowseRow(program: program)
                        }
                    }
                    .background(Color(.secondarySystemGroupedBackground),
                                in: RoundedRectangle(cornerRadius: Theme.cardCorner, style: .continuous))
                }
            }

            if group.subsections.isEmpty {
                Text("No programs yet")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .card()
            }
            if !group.comingSoon.isEmpty {
                Text("Not in the library yet: " + group.comingSoon.joined(separator: ", "))
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 4)
            }
        }
    }
}

struct BrowseRow: View {
    @Environment(\.openProgram) private var openProgram
    let program: Program

    var body: some View {
        ProgramLink(program: program) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(program.title).foregroundStyle(.primary)
                    Text(program.skillsLabel).font(.footnote).foregroundStyle(.secondary)
                }
                Spacer()
                if !program.isReviewed {
                    Image(systemName: "clock")
                        .foregroundStyle(Theme.pendingForeground)
                        .accessibilityLabel("BCBA review pending")
                }
                Image(systemName: "chevron.right")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.tertiary)
                    .accessibilityHidden(true)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .background(openProgram?.isSelected(program) == true ? Theme.coral.opacity(0.14) : .clear)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(openProgram?.isSelected(program) == true ? .isSelected : [])
    }
}

#Preview {
    BrowseView()
        .environment(ProgramStore.preview)
}
