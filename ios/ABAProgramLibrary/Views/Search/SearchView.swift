import SwiftUI
import ProgramKit

struct SearchView: View {
    var body: some View {
        NavigationStack {
            SearchScreen()
                .programDestinations()
        }
    }
}

/// The search screen without its navigation stack, so the iPad layout can put it in a split view column.
struct SearchScreen: View {
    @Environment(ProgramStore.self) private var store
    @State private var query = ""
    @State private var domain: Domain?
    @State private var skill: String?

    /// Skill types at least one program has, grouped as on the website.
    private var availableSkills: [SkillFilter.Group] {
        let used = Set(store.programs.flatMap(\.skillType))
        return SkillFilter.groups
            .map { group in SkillFilter.Group(title: group.title, skills: group.skills.filter { used.contains($0.tag) }) }
            .filter { !$0.skills.isEmpty }
    }

    var body: some View {
        let result = store.search.search(query, domain: domain, skill: skill)
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 12) {
                if let error = store.loadError {
                    Text(error).foregroundStyle(.red)
                } else if store.programs.isEmpty {
                    EmptyLibraryView().padding(.top, 32)
                }
                if !store.programs.isEmpty {
                DomainChips(selection: $domain)
                Picker(selection: $skill) {
                    Text("Any skill type").tag(String?.none)
                    ForEach(availableSkills, id: \.title) { group in
                        Section(group.title) {
                            ForEach(group.skills, id: \.tag) { Text($0.label).tag(String?.some($0.tag)) }
                        }
                    }
                } label: {
                    Text("Skill type")
                }
                .pickerStyle(.menu)
                .accessibilityHint("Shows only programs that teach this type of skill")
                Text(resultLabel(result))
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                if !result.corrected.isEmpty {
                    Text("Nothing found for “\(query.trimmingCharacters(in: .whitespaces))”. Showing results for “\(result.corrected)”.")
                        .font(.subheadline)
                }
                if !result.development.isEmpty {
                    InDevelopmentNote(titles: result.development).font(.subheadline).card()
                } else if !result.planned.isEmpty {
                    PlannedTopicNote(topic: result.planned).font(.subheadline).card()
                } else if !result.message.isEmpty {
                    Text(result.message).font(.subheadline).foregroundStyle(.secondary).card()
                }
                ForEach(result.matches) { program in
                    ProgramCard(program: program)
                }
                if !result.related.isEmpty {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Related programs")
                            .font(.title3.weight(.semibold))
                            .accessibilityAddTraits(.isHeader)
                        Text(result.note.isEmpty ? "Check each one fits what you need." : result.note)
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                    .padding(.top, 12)
                    ForEach(result.related) { program in
                        ProgramCard(program: program)
                    }
                }
                if result.matches.isEmpty && result.related.isEmpty && result.planned.isEmpty && result.message.isEmpty && result.development.isEmpty {
                    Text(emptyText)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 32)
                }
                RequestProgramLink()
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 24)
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Programs")
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always),
                    prompt: "Search programs, targets, skills")
    }

    private func resultLabel(_ result: ProgramSearch.Result) -> String {
        let n = result.matches.count
        return (n == 1 ? "1 program" : "\(n) programs") + (domain.map { " in \($0.name)" } ?? "")
            + (skill.map { " tagged \(SkillFilter.label($0))" } ?? "")
            + (result.related.isEmpty ? "" : " · \(result.related.count) related")
    }

    private var emptyText: String {
        let q = query.trimmingCharacters(in: .whitespaces)
        if !q.isEmpty { return "No programs match “\(q)” yet." }
        return "No programs in \(domain?.name ?? "this domain") yet. More are being drafted."
    }
}

/// Shown when a search or pasted line names a topic the library doesn't have yet.
struct PlannedTopicNote: View {
    let topic: String

    var body: some View {
        Text("“\(topic)” isn't in the library yet.").foregroundStyle(.secondary)
    }
}

/// Names programs that are written but not published. They can't be opened or added.
struct InDevelopmentNote: View {
    let titles: [String]

    var body: some View {
        let more = titles.count > 6 ? " and \(titles.count - 6) more" : ""
        Text("In development, not available yet: \(titles.prefix(6).joined(separator: ", "))\(more). Programs appear here after a BCBA reviews them.")
            .foregroundStyle(.secondary)
    }
}

/// Opens the website's request form.
struct RequestProgramLink: View {
    var body: some View {
        Link("Don't see what you need? Request a program", destination: LibrarySettings.page("request.html"))
            .font(.subheadline)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 12)
            .accessibilityHint("Opens the request page on the website")
    }
}

/// "All, Language, Social, Daily Living, Play, Academic" filter chips.
struct DomainChips: View {
    @Binding var selection: Domain?

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                chip("All", selected: selection == nil) { selection = nil }
                ForEach(Domain.allCases) { domain in
                    chip(domain.name, selected: selection == domain) { selection = domain }
                }
            }
            .padding(.vertical, 2)
        }
    }

    private func chip(_ title: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.subheadline.weight(.medium))
                .padding(.horizontal, 14)
                .padding(.vertical, 7)
                .foregroundStyle(selected ? Theme.onAccent : Color.primary)
                .background(selected ? Theme.accent : Color(.secondarySystemGroupedBackground), in: Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

#Preview {
    SearchView()
        .environment(ProgramStore.preview)
}
