import SwiftUI
import ProgramKit

/// Result card used on Search and Saved: title, domain line, summary, studies cited, review status, bookmark.
struct ProgramCard: View {
    @Environment(\.openProgram) private var openProgram
    @AppStorage(SettingsKey.compactList) private var compact = false
    let program: Program

    var body: some View {
        HStack(alignment: .top, spacing: 4) {
            ProgramLink(program: program) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(program.title)
                        .font(.headline)
                        .foregroundStyle(.primary)
                    Text(program.metaLine)
                        .font(.subheadline)
                        .foregroundStyle(Theme.accent)
                    if !compact {
                        Text(program.summary)
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                            .lineLimit(3)
                        FlowLayout(spacing: 10) {
                            StudiesLabel(program: program)
                            ReviewBadge(program: program)
                            ReReviewBadge(program: program)
                        }
                        .padding(.top, 2)
                    }
                }
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .combine)
            .accessibilityHint("Opens the protocol")

            BookmarkButton(program: program)
                .padding(.top, -10)
                .padding(.trailing, -10)
        }
        .card()
        .overlay {
            if openProgram?.isSelected(program) == true {
                RoundedRectangle(cornerRadius: Theme.cardCorner, style: .continuous)
                    .strokeBorder(Theme.indicator, lineWidth: 2)
            }
        }
        .accessibilityAddTraits(openProgram?.isSelected(program) == true ? .isSelected : [])
    }
}

/// Opens program detail for any `NavigationLink(value: program)` inside the stack.
struct ProgramDestinations: ViewModifier {
    func body(content: Content) -> some View {
        content.navigationDestination(for: Program.self) { ProgramDetailView(program: $0) }
    }
}

extension View {
    func programDestinations() -> some View { modifier(ProgramDestinations()) }
}

#Preview {
    NavigationStack {
        ScrollView {
            ProgramCard(program: ProgramStore.previewProgram).padding()
        }
        .background(Color(.systemGroupedBackground))
        .programDestinations()
    }
    .environment(ProgramStore.preview)
}
