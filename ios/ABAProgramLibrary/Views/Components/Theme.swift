import SwiftUI

/// Colors from the approved mockup. The teal accent lives in Assets (AccentColor) with a lighter dark-mode variant.
enum Theme {
    /// Brand coral (#F26D5B), the logo's bookmark. A restrained second accent: selected tabs, bookmarks,
    /// subtle selection highlights. On light backgrounds it is under WCAG contrast (2.95:1 on white), so it is
    /// only a fill there and `indicator` (teal in light, coral in dark) carries text, icons and outlines.
    static let coral = Color("BrandCoral")
    /// The app accent by name. SwiftUI's own accent color came out system blue on iPad and in sheets.
    static let accent = Color("AccentColor")
    /// Text on an accent fill: white on the dark teal, black on dark mode's light teal.
    static let onAccent = Color(.systemBackground)
    static let indicator = Color("AccentIndicator")
    static let pendingBackground = Color(red: 1.0, green: 0.957, blue: 0.839)   // #FFF4D6
    static let pendingForeground = Color(red: 0.478, green: 0.294, blue: 0.0)   // #7A4B00
    static let reviewedBackground = Color(red: 0.894, green: 0.945, blue: 0.945) // #E4F1F1
    static let reviewedForeground = Color(red: 0.039, green: 0.310, blue: 0.325) // #0A4F53
    static let reviewRoleBackground = Color(red: 0.929, green: 0.906, blue: 0.965) // #EDE7F6
    static let reviewRoleForeground = Color(red: 0.290, green: 0.173, blue: 0.502) // #4A2C80
    static let placeholderHighlight = Color(red: 1.0, green: 0.953, blue: 0.690) // #FFF3B0
    static let cardCorner: CGFloat = 14
}

/// White rounded card on the grouped background, like the mockup.
struct CardBackground: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color(.secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: Theme.cardCorner, style: .continuous))
    }
}

extension View {
    func card() -> some View { modifier(CardBackground()) }
}
