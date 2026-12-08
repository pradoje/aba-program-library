import SwiftUI
import ProgramKit

/// Programs grouped by domain, then subsection, with planned subsections listed as "Coming: …".
struct BrowseView: View {
    @Environment(ProgramStore.self) private var store

    var body: some View {
        NavigationStack {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 24) {
                    ForEach(BrowseGroups.groups(for: store.programs)) { group in
                        DomainSection(group: group)
                    }
                }
                .padding(16)
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("Browse")
            .programDestinations()
        }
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
                Text("Coming: " + group.comingSoon.joined(separator: ", "))
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 4)
            }
        }
    }
}

struct BrowseRow: View {
    let program: Program

    var body: some View {
        NavigationLink(value: program) {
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
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

#Preview {
    BrowseView()
        .environment(ProgramStore.preview)
}
