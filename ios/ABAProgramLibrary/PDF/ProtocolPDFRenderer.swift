import UIKit
import ProgramKit

/// Lays out the protocol (HTML from ProgramKit's ProtocolDocument) on US Letter pages
/// and writes `<slug>-protocol.pdf` to a temporary folder. Uses only UIKit; no dependencies.
@MainActor
enum ProtocolPDFRenderer {
    static func render(_ program: Program, exportDate: Date = .now) throws -> URL {
        try render([program], exportDate: exportDate)
    }

    /// One program -> `<slug>-protocol.pdf`; several -> one combined `progress-report-programs.pdf`.
    static func render(_ programs: [Program], exportDate: Date = .now) throws -> URL {
        let html = programs.count == 1
            ? ProtocolDocument.html(for: programs[0], exportDate: exportDate, appName: AppConfig.appName)
            : ProtocolDocument.combinedHTML(for: programs, exportDate: exportDate, appName: AppConfig.appName)
        let renderer = PageRenderer()
        renderer.addPrintFormatter(UIMarkupTextPrintFormatter(markupText: html), startingAtPageAt: 0)

        let pageCount = max(renderer.numberOfPages, 1)
        renderer.pageCount = pageCount
        let data = UIGraphicsPDFRenderer(bounds: PageRenderer.paper).pdfData { context in
            renderer.prepare(forDrawingPages: NSRange(location: 0, length: pageCount))
            for page in 0..<pageCount {
                context.beginPage()
                renderer.drawPage(at: page, in: context.pdfContextBounds)
            }
        }

        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("Exports", isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = folder.appendingPathComponent(fileName(for: programs))
        try data.write(to: url, options: .atomic)
        return url
    }

    static func fileName(for programs: [Program]) -> String {
        programs.count == 1 ? programs[0].pdfFileName : "progress-report-programs.pdf"
    }

    /// US Letter, 0.75 in margins, with a footer on every page.
    private final class PageRenderer: UIPrintPageRenderer {
        static let paper = CGRect(x: 0, y: 0, width: 612, height: 792)
        var pageCount = 1

        override var paperRect: CGRect { Self.paper }
        override var printableRect: CGRect { Self.paper.insetBy(dx: 54, dy: 48) }

        override init() {
            super.init()
            footerHeight = 28
        }

        override func drawFooterForPage(at pageIndex: Int, in footerRect: CGRect) {
            let text = "\(Program.supervisionDisclaimer)   ·   Page \(pageIndex + 1) of \(pageCount)"
            let attributes: [NSAttributedString.Key: Any] = [
                .font: UIFont.systemFont(ofSize: 8),
                .foregroundColor: UIColor.darkGray,
            ]
            let size = (text as NSString).size(withAttributes: attributes)
            let point = CGPoint(x: footerRect.midX - size.width / 2, y: footerRect.maxY - size.height - 8)
            (text as NSString).draw(at: point, withAttributes: attributes)
        }
    }
}
