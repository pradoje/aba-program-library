import SwiftUI
import ProgramKit

/// "BCBA review pending" for drafts, "BCBA reviewed · 1 reviewer" once approved, "Independently reviewed" only
/// after a second review by someone who doesn't maintain the library.
struct ReviewBadge: View {
    let program: Program

    var body: some View {
        let reviewed = program.isReviewed
        Label(program.reviewBadgeLabel,
              systemImage: reviewed ? "checkmark.seal.fill" : "clock")
            .font(.caption.weight(.semibold))
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .foregroundStyle(reviewed ? Theme.reviewedForeground : Theme.pendingForeground)
            .background(reviewed ? Theme.reviewedBackground : Theme.pendingBackground, in: Capsule())
    }
}

/// Second badge on cards while a program waits to be re-read. The program screen shows the full note.
struct ReReviewBadge: View {
    let program: Program

    var body: some View {
        if program.reReviewNote != nil {
            Label("Being re-reviewed", systemImage: "clock")
                .font(.caption.weight(.semibold))
                .padding(.horizontal, 8)
                .padding(.vertical, 3)
                .foregroundStyle(Theme.pendingForeground)
                .background(Theme.pendingBackground, in: Capsule())
        }
    }
}

struct StudiesLabel: View {
    let program: Program

    var body: some View {
        Label(program.studiesCitedLabel, systemImage: "book.closed")
            .font(.caption)
            .foregroundStyle(.secondary)
    }
}

struct BookmarkButton: View {
    @Environment(ProgramStore.self) private var store
    let program: Program

    var body: some View {
        let saved = store.isSaved(program)
        Button {
            store.toggleSaved(program)
        } label: {
            ZStack {
                if saved {
                    Image(systemName: "bookmark.fill").foregroundStyle(Theme.coral)
                }
                Image(systemName: "bookmark").foregroundStyle(Theme.indicator)
            }
                .imageScale(.large)
                .frame(minWidth: 44, minHeight: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.borderless)
        .accessibilityLabel(saved ? "Remove from saved" : "Save program")
        .sensoryFeedback(.selection, trigger: saved)
    }
}

/// Lays out small chips left to right, wrapping to new lines (targets, assessment tags).
struct FlowLayout: Layout {
    var spacing: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = arrange(width: proposal.width ?? .infinity, subviews: subviews)
        let height = rows.last.map { $0.y + $0.height } ?? 0
        let width = rows.map(\.width).max() ?? 0
        return CGSize(width: proposal.width ?? width, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for row in arrange(width: bounds.width, subviews: subviews) {
            var x = bounds.minX
            for index in row.indices {
                let size = size(of: subviews[index], width: bounds.width)
                subviews[index].place(at: CGPoint(x: x, y: bounds.minY + row.y), proposal: ProposedViewSize(size))
                x += size.width + spacing
            }
        }
    }

    /// The natural size, or wrapped to the full width when that is too wide.
    private func size(of subview: LayoutSubview, width: CGFloat) -> CGSize {
        let ideal = subview.sizeThatFits(.unspecified)
        return ideal.width <= width ? ideal : subview.sizeThatFits(ProposedViewSize(width: width, height: nil))
    }

    private struct Row { var indices: [Int] = []; var y: CGFloat = 0; var width: CGFloat = 0; var height: CGFloat = 0 }

    private func arrange(width: CGFloat, subviews: Subviews) -> [Row] {
        var rows: [Row] = []
        var row = Row()
        for index in subviews.indices {
            let size = size(of: subviews[index], width: width)
            if !row.indices.isEmpty, row.width + spacing + size.width > width {
                rows.append(row)
                row = Row(y: row.y + row.height + spacing)
            }
            row.width += (row.indices.isEmpty ? 0 : spacing) + size.width
            row.height = max(row.height, size.height)
            row.indices.append(index)
        }
        if !row.indices.isEmpty { rows.append(row) }
        return rows
    }
}

struct Chip: View {
    let text: String

    var body: some View {
        Text(text)
            .font(.subheadline)
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(Color(.tertiarySystemFill), in: Capsule())
    }
}

#Preview {
    VStack(alignment: .leading, spacing: 12) {
        ReviewBadge(program: ProgramStore.previewProgram)
        StudiesLabel(program: ProgramStore.previewProgram)
        FlowLayout { ForEach(ProgramStore.previewProgram.targets, id: \.self) { Chip(text: $0) } }
    }
    .padding()
}
