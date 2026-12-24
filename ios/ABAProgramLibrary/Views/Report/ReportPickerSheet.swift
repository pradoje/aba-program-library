import SwiftUI
import ProgramKit

/// Search the library and check off every program in the set. Checked programs show first and can be reordered.
struct ReportPickerSheet: View {
    @Environment(ProgramStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""


    var body: some View {
        let result = store.search.search(query)
        let results = result.matches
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
                            Text("In this set (\(store.reportPrograms.count))")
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
                } else if results.isEmpty && result.related.isEmpty {
                    if !result.development.isEmpty {
                        InDevelopmentNote(titles: result.development)
                    } else if !result.message.isEmpty {
                        Text(result.message).foregroundStyle(.secondary)
                    } else if result.planned.isEmpty {
                        ContentUnavailableView.search(text: query)
                    } else {
                        PlannedTopicNote(topic: result.planned)
                    }
                } else {
                    if !results.isEmpty {
                        Section("Results") {
                            ForEach(results) { ReportPickerRow(program: $0) }
                        }
                    }
                    if !result.related.isEmpty {
                        Section {
                            ForEach(result.related) { ReportPickerRow(program: $0) }
                        } header: {
                            Text("Related programs")
                        } footer: {
                            Text(result.note)
                        }
                    }
                    if !result.development.isEmpty { InDevelopmentNote(titles: result.development) }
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
                    .foregroundStyle(checked ? Theme.accent : Color.secondary)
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
        .accessibilityHint(checked ? "Removes it from the set" : "Adds it to the set")
        .sensoryFeedback(.selection, trigger: checked)
    }
}

/// Paste program names (one per line, e.g. from the progress report) and add the matches at once.
/// A line that names one program exactly is ready to add; anything else asks for a choice.
/// The text itself is never stored.
struct ReportPasteSheet: View {
    private struct Line: Identifiable {
        let id: Int
        let text: String
        let match: ProgramSearch.LineMatch
    }

    @Environment(ProgramStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    /// The program chosen for a line that wasn't an exact match, by the line's text.
    @State private var choices: [String: Program] = [:]
    @FocusState private var focused: Bool

    private var lines: [Line] {
        text.split(omittingEmptySubsequences: false, whereSeparator: \.isNewline).enumerated().compactMap { index, raw in
            let match = store.search.matchLine(String(raw))
            return match == .empty ? nil : Line(id: index + 1, text: String(raw), match: match)
        }
    }

    /// Programs to add, once each, in the pasted order.
    private func selected(_ lines: [Line]) -> [Program] {
        var seen = Set(store.reportIDs)
        return lines.compactMap { line in
            switch line.match {
            case .exact(let program): program
            case .suggest: choices[line.text]
            default: nil
            }
        }
        .filter { seen.insert($0.id).inserted }
    }

    var body: some View {
        let lines = lines
        let programs = selected(lines)
        NavigationStack {
            Form {
                Section {
                    TextEditor(text: $text)
                        .frame(minHeight: 140)
                        .focused($focused)
                        .accessibilityLabel("Program names, one per line")
                        .overlay(alignment: .topLeading) {
                            if text.isEmpty {
                                Text("One program per line, for example:\nHandwashing\nReceptive ID")
                                    .foregroundStyle(.tertiary)
                                    .padding(.top, 8).padding(.leading, 5)
                                    .allowsHitTesting(false)
                                    .accessibilityHidden(true)
                            }
                        }
                } header: {
                    Text("Program names")
                } footer: {
                    Text("Program names only. Don't paste a whole report or anything that identifies a client. Your text isn't saved or sent anywhere; only the programs you add are kept.")
                }

                if !lines.isEmpty {
                    Section("What was found") {
                        ForEach(lines) { line in
                            VStack(alignment: .leading, spacing: 4) {
                                Text("Line \(line.id)").font(.caption).foregroundStyle(.secondary)
                                row(for: line)
                            }
                        }
                    }
                }
            }
            .navigationTitle("Paste a list")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add \(programs.count)") {
                        store.addToReport(programs)
                        dismiss()
                    }
                    .disabled(programs.isEmpty)
                }
            }
            .onAppear { focused = true }
        }
    }

    @ViewBuilder private func row(for line: Line) -> some View {
        switch line.match {
        case .exact(let program):
            if store.isInReport(program) {
                Text("\(program.title) · already in this set").foregroundStyle(.secondary)
            } else {
                Label(program.title, systemImage: "checkmark.circle.fill")
            }
        case .suggest(let options, let note, let development):
            Picker("No exact match", selection: $choices[line.text]) {
                Text("Leave out").tag(Program?.none)
                ForEach(options) { Text($0.title).tag(Program?.some($0)) }
            }
            if !note.isEmpty { Text(note).font(.footnote).foregroundStyle(.secondary) }
            if !development.isEmpty { InDevelopmentNote(titles: development).font(.footnote) }
        case .development(let titles):
            InDevelopmentNote(titles: titles)
        case .planned(let topic):
            PlannedTopicNote(topic: topic)
        case .message(let text):
            Text("\(text) Left out.").foregroundStyle(.secondary)
        case .none, .empty:
            Text("No program found. Left out.").foregroundStyle(.secondary)
        }
    }
}

#Preview("Picker") {
    ReportPickerSheet()
        .environment(ProgramStore.preview)
}
