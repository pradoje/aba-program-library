import SwiftUI
import ProgramKit

/// Search the library and check off every program in the report. Checked programs show first and can be reordered.
struct ReportPickerSheet: View {
    @Environment(ProgramStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""

    private var results: [Program] { ProgramSearch.results(in: store.programs, query: query) }

    var body: some View {
        NavigationStack {
            List {
                if query.isEmpty {
                    if !store.reportPrograms.isEmpty {
                        Section {
                            ForEach(store.reportPrograms) { program in
                                ReportPickerRow(program: program)
                            }
                            .onMove { store.moveInReport(fromOffsets: $0, toOffset: $1) }
                            .onDelete { store.removeFromReport(atOffsets: $0) }
                        } header: {
                            Text("In this report (\(store.reportPrograms.count))")
                        } footer: {
                            Text("Tap Edit to change the order. The protocols appear in this order.")
                        }
                    }
                    ForEach(Domain.allCases) { domain in
                        let inDomain = results.filter { $0.domain == domain }
                        if !inDomain.isEmpty {
                            Section(domain.name) {
                                ForEach(inDomain) { ReportPickerRow(program: $0) }
                            }
                        }
                    }
                } else if results.isEmpty {
                    ContentUnavailableView.search(text: query)
                } else {
                    Section("Results") {
                        ForEach(results) { ReportPickerRow(program: $0) }
                    }
                }
            }
            .listStyle(.insetGrouped)
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search programs")
            .navigationTitle("Add programs")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    if query.isEmpty && !store.reportPrograms.isEmpty { EditButton() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
    }
}

struct ReportPickerRow: View {
    @Environment(ProgramStore.self) private var store
    let program: Program

    var body: some View {
        let checked = store.isInReport(program)
        Button { store.toggleInReport(program) } label: {
            HStack(spacing: 12) {
                Image(systemName: checked ? "checkmark.circle.fill" : "circle")
                    .imageScale(.large)
                    .foregroundStyle(checked ? Color.accentColor : Color.secondary)
                VStack(alignment: .leading, spacing: 2) {
                    Text(program.title).foregroundStyle(.primary)
                    Text(program.metaLine).font(.caption).foregroundStyle(.secondary)
                }
                Spacer(minLength: 0)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(checked ? .isSelected : [])
        .accessibilityHint(checked ? "Removes it from the report" : "Adds it to the report")
        .sensoryFeedback(.selection, trigger: checked)
    }
}

/// Paste program names (one per line, e.g. from the progress report) and add every match at once.
struct ReportPasteSheet: View {
    @Environment(ProgramStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    @FocusState private var focused: Bool

    private var match: ReportPasteMatcher.Result { ReportPasteMatcher.match(text, in: store.programs) }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextEditor(text: $text)
                        .frame(minHeight: 140)
                        .focused($focused)
                        .overlay(alignment: .topLeading) {
                            if text.isEmpty {
                                Text("One program per line, for example:\nPrepositions\nPronouns")
                                    .foregroundStyle(.tertiary)
                                    .padding(.top, 8).padding(.leading, 5)
                                    .allowsHitTesting(false)
                            }
                        }
                } header: {
                    Text("Program names")
                } footer: {
                    Text("Only program names are used. Don't paste client details.")
                }

                if !match.programs.isEmpty {
                    Section("Found (\(match.programs.count))") {
                        ForEach(match.programs) { program in
                            Label(program.title, systemImage: store.isInReport(program) ? "checkmark.circle.fill" : "plus.circle")
                        }
                    }
                }
                if !match.unmatched.isEmpty {
                    Section {
                        ForEach(match.unmatched, id: \.self) { Text($0).foregroundStyle(.secondary) }
                    } header: {
                        Text("Not found (\(match.unmatched.count))")
                    } footer: {
                        Text("These aren't in the library yet, or are spelled differently. You can add programs one by one with Add programs.")
                    }
                }
            }
            .navigationTitle("Paste a list")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add \(match.programs.count)") {
                        store.addToReport(match.programs)
                        dismiss()
                    }
                    .disabled(match.programs.isEmpty)
                }
            }
            .onAppear { focused = true }
        }
    }
}

#Preview("Picker") {
    ReportPickerSheet()
        .environment(ProgramStore.preview)
}
