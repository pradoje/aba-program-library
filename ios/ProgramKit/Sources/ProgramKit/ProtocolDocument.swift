import Foundation

/// Minimal inline Markdown -> HTML for the PDF: escapes HTML, then **bold**, *italic* / _italic_ and `code`.
public enum InlineMarkdown {
    public static func html(_ text: String, highlightMarkers: Bool = true) -> String {
        var out = escape(text)
        out = replace(out, open: "**", close: "**", tag: "strong")
        out = replace(out, open: "`", close: "`", tag: "code")
        out = replace(out, open: "*", close: "*", tag: "em")
        out = replace(out, open: "_", close: "_", tag: "em", wordBoundary: true)
        if highlightMarkers {
            for prefix in ReviewMarkers.prefixes {
                out = out.replacingOccurrences(of: prefix, with: "<mark>\(prefix)")
            }
            // Close each <mark> at the next "]".
            var result = ""
            var open = false
            var i = out.startIndex
            while i < out.endIndex {
                if out[i...].hasPrefix("<mark>") { open = true; result += "<mark>"; i = out.index(i, offsetBy: 6); continue }
                result.append(out[i])
                if open && out[i] == "]" { result += "</mark>"; open = false }
                i = out.index(after: i)
            }
            if open { result += "</mark>" }
            out = result
        }
        return out
    }

    public static func escape(_ s: String) -> String {
        s.replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
            .replacingOccurrences(of: "\"", with: "&quot;")
    }

    /// Replaces matched pairs of `open`…`close` with <tag>…</tag>. Unmatched markers stay as text.
    private static func replace(_ s: String, open: String, close: String, tag: String, wordBoundary: Bool = false) -> String {
        var out = ""
        var rest = Substring(s)
        while let start = rest.range(of: open) {
            if wordBoundary, start.lowerBound > rest.startIndex,
               rest[rest.index(before: start.lowerBound)].isLetter || rest[rest.index(before: start.lowerBound)].isNumber {
                out += rest[..<start.upperBound]
                rest = rest[start.upperBound...]
                continue
            }
            guard let end = rest.range(of: close, range: start.upperBound..<rest.endIndex), end.lowerBound > start.upperBound else { break }
            out += rest[..<start.lowerBound]
            out += "<\(tag)>" + rest[start.upperBound..<end.lowerBound] + "</\(tag)>"
            rest = rest[end.upperBound...]
        }
        return out + rest
    }
}

/// The exported protocol, as HTML. The app lays it out on US Letter pages and saves it as a PDF.
/// Contents follow content-drafts/data-model.md ("Export protocol as PDF"); assessment tags are left out.
public enum ProtocolDocument {
    public static func html(for p: Program, exportDate: Date, appName: String = "ABA Program Library",
                            version: ProtocolVersion = .regular) -> String {
        page(body(for: p, exportDate: exportDate, appName: appName, version: version))
    }

    /// Several protocols in one document (the Program Sets tab): a contents list, then each protocol
    /// in full on its own pages, each with its own supervision disclaimer and reviewed line.
    public static func combinedHTML(for programs: [Program], exportDate: Date,
                                    appName: String = "ABA Program Library",
                                    title: String = "Program set",
                                    version: ProtocolVersion = .regular) -> String {
        let date = exportDateString(exportDate)
        var out = "<p class=\"top\">\(e(appName)) · Exported \(e(date))</p>"
        out += "<h1>\(e(title))</h1>"
        let count = programs.count == 1 ? "1 program" : "\(programs.count) programs"
        out += "<p class=\"meta\">\(count)\(version == .simplified ? " · Simplified protocols" : version == .handout ? " · Short handouts" : "")</p>"
        out += "<p class=\"disclaimer\">\(e(Program.supervisionDisclaimer))</p>"
        out += "<ol class=\"contents\">" + programs.map {
            "<li>\(InlineMarkdown.html($0.title))<span class=\"meta\"> · \(e($0.metaLine))</span></li>"
        }.joined() + "</ol>"
        for p in programs {
            out += "<div class=\"program\">\(body(for: p, exportDate: exportDate, appName: appName, version: version))</div>"
        }
        return page(out)
    }

    private static func page(_ body: String) -> String {
        """
        <!doctype html><html><head><meta charset="utf-8"><style>\(css)</style></head><body>\(body)</body></html>
        """
    }

    private static func body(for p: Program, exportDate: Date, appName: String, version: ProtocolVersion) -> String {
        if version == .handout, p.hasSimplifiedProtocol { return handoutBody(for: p, appName: appName) }
        if version == .simplified, p.hasSimplifiedProtocol {
            return simplifiedBody(for: p, exportDate: exportDate, appName: appName)
        }
        let date = exportDateString(exportDate)
        var body = ""
        body += "<p class=\"top\">\(e(appName)) · Version \(e(p.version))</p>"
        body += "<h1>\(InlineMarkdown.html(p.title))</h1>"
        body += "<p class=\"meta\">\(e(p.metaLine))</p>"
        if version != .regular {
            body += "<p class=\"pending\">No simplified version of this program yet. The regular protocol is shown.</p>"
        }
        if !p.isReviewed {
            body += "<p class=\"pending\">BCBA review pending. This protocol is a draft and has not been approved for clinical use.</p>"
            if let note = p.pendingDefaultsNote { body += "<p class=\"pending\">\(e(note))</p>" }
        }
        if let note = p.reReviewNote { body += "<p class=\"pending\">\(e(note))</p>" }
        body += "<p class=\"disclaimer\">\(e(p.disclaimer))</p>"

        body += section("Summary", paragraph(p.summary))
        body += section("Goal", blocks(p.goal))
        if let text = p.whenNotToUse { body += section("When not to use this", blocks(text)) }
        body += section("Prerequisites", list(p.prerequisites))
        body += section("Materials", list(p.materials))
        body += section("Teaching procedure", blocks(p.teachingProcedure))
        body += section("Prompting strategy", blocks(p.promptingStrategy))
        body += section("Error correction", blocks(p.errorCorrection))
        if let text = p.assentAndStopping { body += section("Assent and stopping", blocks(text)) }
        body += section("Reinforcement", blocks(p.reinforcement))
        body += section("Mastery criteria", paragraph(p.masteryCriteria))
        body += section("Generalization", blocks(p.generalization))
        if !p.bcbaParts.isEmpty {
            body += "<h2\(p.hasOnlyResponseDefinitions ? "" : " class=\"bcba\"")>For the BCBA</h2>"
            for part in p.bcbaParts {
                body += (part.title.isEmpty ? "" : "<h3>\(e(part.title))</h3>") + blocks(part.markdown)
            }
        }

        body += section("Sources", references(p))
        body += footer(p, date: date)
        return body
    }

    /// The plain-language version for behavior technicians: header, disclaimer, the simplified
    /// parts, then the same sources and reviewed line as the regular protocol.
    private static func simplifiedBody(for p: Program, exportDate: Date, appName: String) -> String {
        let date = exportDateString(exportDate)
        var body = ""
        body += "<p class=\"top\">\(e(appName)) · Simplified protocol · Version \(e(p.version))</p>"
        body += "<h1>\(InlineMarkdown.html(p.title))</h1>"
        body += "<p class=\"meta\">\(e(p.metaLine))</p>"
        if !p.isReviewed {
            body += "<p class=\"pending\">BCBA review pending. This protocol is a draft and has not been approved for clinical use.</p>"
            if let note = p.pendingDefaultsNote { body += "<p class=\"pending\">\(e(note))</p>" }
        }
        if let note = p.reReviewNote { body += "<p class=\"pending\">\(e(note))</p>" }
        body += "<p class=\"disclaimer\">\(e(p.disclaimer)) Ask your BCBA before changing any step.</p>"
        for part in p.simplifiedParts {
            let content = blocks(part.markdown)
            body += part.title.isEmpty ? content : section(part.title, content)
        }
        body += section("Sources", references(p))
        body += footer(p, date: date, note: "Plain-language version of the full protocol, for behavior technicians.")
        return body
    }

    /// The short handout: the simplified parts in small type, with "When not to use this" first and one
    /// closing block (version, review status, sources link, credit) in place of the source list.
    private static func handoutBody(for p: Program, appName: String) -> String {
        var body = "<div class=\"handout\">"
        body += "<p class=\"top\">\(e(appName)) · Version \(e(p.version)) · \(e(p.reviewBadgeLabel))</p>"
        body += "<h1>\(InlineMarkdown.html(p.title))</h1>"
        if !p.isReviewed {
            body += "<p class=\"pending\">BCBA review pending. This protocol is a draft and has not been approved for clinical use.</p>"
            if let note = p.pendingDefaultsNote { body += "<p class=\"pending\">\(e(note))</p>" }
        }
        if let note = p.reReviewNote { body += "<p class=\"pending\">\(e(note))</p>" }
        body += "<p class=\"disclaimer\">\(e(p.disclaimer)) Ask your BCBA before changing any step.</p>"
        if let text = p.whenNotToUse { body += section("When not to use this", blocks(text)) }
        for part in p.simplifiedParts {
            let content = blocks(part.markdown)
            body += part.title.isEmpty ? content : section(part.title, content)
        }
        body += "<p class=\"footer\"><strong>\(e(p.title))</strong>, version \(e(p.version)). \(e(p.reviewStatusLine))<br>"
        body += "Sources and full protocol: \(e(p.webURL.absoluteString))#sources<br>"
        body += "How to credit: \(e(LibrarySettings.creditText))</p></div>"
        return body
    }

    private static func references(_ p: Program) -> String {
        p.sources.map { s -> String in
            let a = s.apaParts
            var ref = "<p class=\"ref\">\(e(a.lead))<em>\(e(a.journal))\(e(a.volume))</em>\(e(a.tail))</p>"
            if let evidence = s.evidenceLine { ref += "<p class=\"evidence\">Evidence: \(e(evidence))</p>" }
            return ref
        }.joined()
    }

    private static func footer(_ p: Program, date: String, note: String? = nil) -> String {
        var body = ""
        body += "<p class=\"footer\">Review status: \(e(p.reviewStatusLine)) Exported \(e(date)).<br>"
        if p.isReviewed { body += "\(e(p.reviewExplanation))<br>" }
        if let note { body += "\(e(note)) " }
        body += "Original summary of published research. No article text is reproduced. \(e(Program.supervisionDisclaimer))<br>"
        body += "How to credit: \(e(LibrarySettings.creditText))</p>"
        return body
    }

    public static func exportDateString(_ date: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = .current
        f.dateFormat = "MMM d, yyyy"
        return f.string(from: date)
    }

    private static func e(_ s: String) -> String { InlineMarkdown.escape(s) }

    private static func section(_ title: String, _ content: String) -> String {
        "<h2>\(e(title))</h2>\(content)"
    }

    private static func paragraph(_ s: String) -> String { "<p>\(InlineMarkdown.html(s))</p>" }

    private static func list(_ items: [String]) -> String {
        "<ul>" + items.map { "<li>\(InlineMarkdown.html($0))</li>" }.joined() + "</ul>"
    }

    private static func blocks(_ markdown: String) -> String {
        MarkdownBlocks.parse(markdown).map { block in
            switch block {
            case .paragraph(let t): return paragraph(t)
            case .bullets(let items): return list(items)
            case .numbered(let items):
                let start = items.first?.number ?? 1
                return "<ol start=\"\(start)\">" + items.map { "<li>\(InlineMarkdown.html($0.text))</li>" }.joined() + "</ol>"
            }
        }.joined()
    }

    static let css = """
    body { font-family: -apple-system, Helvetica, Arial, sans-serif; font-size: 10.5pt; line-height: 1.4; color: #111; }
    .top { font-size: 8.5pt; color: #0B6B70; font-weight: 600; text-transform: uppercase; letter-spacing: .04em;
           border-bottom: 1px solid #0B6B70; padding-bottom: 4pt; }
    h1 { font-size: 19pt; margin: 10pt 0 2pt; }
    h2 { font-size: 11.5pt; color: #0B6B70; margin: 12pt 0 3pt; page-break-after: avoid; }
    h3 { font-size: 10.5pt; margin: 9pt 0 3pt; page-break-after: avoid; }
    .bcba { page-break-before: always; }
    .meta { color: #555; margin: 0 0 8pt; }
    .disclaimer { font-weight: 600; border: 1px solid #0B6B70; border-radius: 4pt; padding: 5pt 8pt; background: #E4F1F1; }
    .pending { font-weight: 600; color: #7A4B00; background: #FFF4D6; border-radius: 4pt; padding: 5pt 8pt; }
    p { margin: 0 0 5pt; }
    ul, ol { margin: 0 0 5pt; padding-left: 16pt; }
    li { margin-bottom: 2pt; }
    code { font-family: Menlo, monospace; font-size: 9pt; }
    mark { background: #FFF3B0; }
    .ref { padding-left: 18pt; text-indent: -18pt; }
    .evidence { padding-left: 18pt; font-size: 9pt; color: #555; }
    .program { page-break-before: always; }
    .contents li { margin-bottom: 4pt; }
    .handout { font-size: 9pt; line-height: 1.25; }
    .handout h1 { font-size: 14pt; margin: 4pt 0 2pt; }
    .handout h2 { font-size: 10.5pt; margin: 6pt 0 2pt; }
    .handout p, .handout ul, .handout ol { margin-bottom: 2pt; }
    .handout li { margin-bottom: 1pt; }
    .handout .footer { margin-top: 6pt; padding-top: 3pt; font-size: 8pt; }
    .footer { margin-top: 14pt; padding-top: 6pt; border-top: 1px solid #ccc; font-size: 8.5pt; color: #555; }
    """
}
