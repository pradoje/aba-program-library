// swift-tools-version: 5.9
// ProgramKit holds the app's logic that has no UI: the program models, decoding of
// programs.json, search, browse grouping, Markdown splitting, APA citations, the PDF
// document text, favorites and the update check. It has no third-party dependencies and
// builds on Linux too, so its tests run in GitHub Actions without a Mac.
import PackageDescription

let package = Package(
    name: "ProgramKit",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [
        .library(name: "ProgramKit", targets: ["ProgramKit"]),
    ],
    targets: [
        .target(name: "ProgramKit"),
        .testTarget(name: "ProgramKitTests", dependencies: ["ProgramKit"]),
    ]
)
