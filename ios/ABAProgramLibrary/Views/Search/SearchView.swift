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
    @State private var design: String?

    private var results: [Program] {
        ProgramSearch.results(in: store.programs, query: query, domain: domain, design: design)
    }

    /// Designs used by at least one program's studies, in the fixed list's order.
    private var availableDesigns: [String] {
        let used = Set(store.programs.flatMap(\.studyDesigns))
        return StudyDesign.all.map(\.short).filter(used.contains)
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 12) {
                if let error = store.loadError {
                    Text(error).foregroundStyle(.red)
                } else if store.programs.isEmpty {
                    EmptyLibraryView().padding(.top, 32)
                }
                if !store.programs.isEmpty {
                DomainChips(selection: $domain)
                if !availableDesigns.isEmpty {
                    Picker(selection: $design) {
                        Text("Any design").tag(String?.none)
                        ForEach(availableDesigns, id: \.self) { d in
                            Text(d.prefix(1).uppercased() + d.dropFirst()).tag(String?.some(d))
                        }
                    } label: {
                        Text("Study design")
                    }
                    .pickerStyle(.menu)
                    .accessibilityHint("Shows only programs with a study of this design")
                }
                Text(resultLabel)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                ForEach(results) { program in
                    ProgramCard(program: program)
                }
                if results.isEmpty {
                    Text(emptyText)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 32)
                }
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

    private var resultLabel: String {
        let n = results.count
        return (n == 1 ? "1 program" : "\(n) programs") + (domain.map { " in \($0.name)" } ?? "")
            + (design.map { " with a \($0) study" } ?? "")
    }

    private var emptyText: String {
        let q = query.trimmingCharacters(in: .whitespaces)
        if !q.isEmpty { return "No programs match “\(q)” yet." }
        return "No programs in \(domain?.name ?? "this domain") yet. More are being drafted."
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
                .foregroundStyle(selected ? Color.white : Color.primary)
                .background(selected ? Color.accentColor : Color(.secondarySystemGroupedBackground), in: Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

#Preview {
    SearchView()
        .environment(ProgramStore.preview)
}
