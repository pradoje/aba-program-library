import Foundation

public extension Source {
    /// Link for "View on publisher site": the DOI when there is one, otherwise the source's URL.
    var publisherURL: URL? {
        if hasDOI, let doi { return URL(string: "https://doi.org/\(doi)") }
        if let url { return URL(string: url) }
        return nil
    }

    /// PubMed page, from the URL or the PMID. Nil when it would be the same as `publisherURL`.
    var pubMedURL: URL? {
        var link: URL?
        if let url, url.contains("pubmed.ncbi.nlm.nih.gov") { link = URL(string: url) }
        else if let pmid, !pmid.isEmpty { link = URL(string: "https://pubmed.ncbi.nlm.nih.gov/\(pmid)/") }
        return link == publisherURL ? nil : link
    }

    /// APA 7 reference as plain text (what "Copy citation" puts on the clipboard):
    /// Authors (Year). Title. Journal, Volume(Issue), Pages. https://doi.org/...
    var apaCitation: String {
        let parts = apaParts
        return parts.lead + parts.journal + parts.volume + parts.tail
    }

    /// APA pieces, so the PDF can italicize the journal and volume.
    var apaParts: (lead: String, journal: String, volume: String, tail: String) {
        let lead = "\(authors.trimmingCharacters(in: .whitespaces)) (\(year)). \(Self.withPeriod(title)) "
        var volumePart = ""
        var tail = ""
        if let volume, !volume.isEmpty {
            volumePart = ", \(volume)"
            if let issue, !issue.isEmpty { tail += "(\(issue))" }
        }
        if let pages, !pages.isEmpty { tail += ", \(pages)" }
        tail += "."
        if hasDOI, let doi { tail += " https://doi.org/\(doi)" }
        else if let url { tail += " \(url)" }
        return (lead, journal, volumePart, tail)
    }

    private static func withPeriod(_ s: String) -> String {
        let t = s.trimmingCharacters(in: .whitespaces)
        guard let last = t.last else { return t }
        return ".?!".contains(last) ? t : t + "."
    }
}
