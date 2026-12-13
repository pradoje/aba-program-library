import Foundation

public struct SubsectionGroup: Identifiable, Hashable, Sendable {
    public var name: String
    public var programs: [Program]
    public var id: String { name }
}

public struct DomainGroup: Identifiable, Hashable, Sendable {
    public var domain: Domain
    public var subsections: [SubsectionGroup]
    /// Planned subsections that have no programs yet, shown as "Coming: …".
    public var comingSoon: [String]
    public var id: String { domain.rawValue }
    public var programCount: Int { subsections.reduce(0) { $0 + $1.programs.count } }
}

public enum BrowseGroups {
    /// Planned subsections per domain, from content-drafts/goal-list.md (The reviewing BCBA's approved goal list).
    public static let plannedSubsections: [Domain: [String]] = [
        .language: ["Asking for things", "Naming things", "Understanding & following directions", "Copying sounds & words",
                    "Answering & conversation", "Grammar & sentences", "Picture & device communication"],
        .social: ["Greetings & shared attention", "Playing with others", "Conversation", "Understanding others",
                  "Coping & flexibility", "Group & classroom"],
        .dailyLiving: ["Toileting", "Hygiene", "Dressing", "Mealtime", "Chores & routines", "Safety", "Out in the community"],
        .play: ["Playing alone", "Pretend play", "Playing with others"],
        .academic: ["Matching & sorting", "Copying actions", "Reading", "Writing & fine motor", "Math", "Learning readiness"],
    ]

    /// Every domain in order, then its subsections in the planned order (unplanned ones last,
    /// alphabetically), each with its programs sorted by title.
    public static func groups(for programs: [Program]) -> [DomainGroup] {
        Domain.allCases.map { domain in
            let planned = plannedSubsections[domain] ?? []
            let inDomain = programs.filter { $0.domain == domain }
            let byName = Dictionary(grouping: inDomain, by: \.subsection)
            let names = byName.keys.sorted { a, b in
                let ia = planned.firstIndex(of: a) ?? Int.max
                let ib = planned.firstIndex(of: b) ?? Int.max
                return ia != ib ? ia < ib : a.localizedStandardCompare(b) == .orderedAscending
            }
            let subsections = names.map { name in
                SubsectionGroup(name: name, programs: (byName[name] ?? []).sorted(by: ProgramSearch.byTitle))
            }
            return DomainGroup(domain: domain, subsections: subsections,
                               comingSoon: planned.filter { byName[$0] == nil })
        }
    }
}
