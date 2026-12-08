# iOS app

SwiftUI iPhone app for the ABA Program Library. iOS 17+, built with Xcode 26. No third-party dependencies, no analytics, no accounts. Code is MIT (see `../LICENSE`).

## Open and run

1. Open `ios/ABAProgramLibrary.xcodeproj` in Xcode 26.
2. Pick an iPhone simulator and press Run (⌘R). The simulator needs no signing.
3. To run on your own iPhone: select the **ABAProgramLibrary** target, then **Signing & Capabilities**, choose your Team, and change the bundle identifier (`org.abaprogramlibrary.app` is a placeholder) to one you own.

Run the logic tests with `swift test` in `ios/ProgramKit`, or open the ProgramKit scheme in Xcode and press ⌘U. GitHub Actions runs them on every pull request that touches `ios/` or `programs/`.

## Layout

```
ios/
  ABAProgramLibrary.xcodeproj
  ABAProgramLibrary/            the app (Xcode picks up every file in this folder)
    App/                        app entry, tabs, settings keys, config
    Store/                      ProgramStore (programs + saved list), download of updates
    Views/
      Search/                   search field, domain chips, result cards
      Browse/                   domain > subsection groups, "Coming: ..."
      Saved/                    bookmarked programs (stored on the device)
      About/                    disclaimer, how content is written, BCBA tag switch, trademark line
      Detail/                   program header, Protocol and Sources tabs
      Components/               cards, badges, Markdown text, chips, colors
    PDF/                        Export PDF: renderer and preview/share sheet
    Resources/programs.json     bundled programs (generated, do not edit by hand)
    Resources/PrivacyInfo.xcprivacy
  ProgramKit/                   Swift package with all non-UI logic, plus its tests
```

## Where the programs come from

`programs.json` is generated from the Markdown files in `programs/`:

```
npm run build:index:ios
```

Run it after any change to a program. CI fails if the bundled copy is out of date.

For now the bundled copy **includes drafts**, because no program is reviewed yet. Drafts show an amber "BCBA review pending" badge in the app and a notice in the exported PDF. Before an App Store release, build the app's copy from reviewed programs only (drop `--include-drafts` from the `build:index:ios` script).

### Updates without an App Store release (later)

The loader is ready for the published copy described in the open-source plan (Phase D):

- At launch the app shows the bundled file, or a newer copy it downloaded earlier.
- `ProgramStore.checkForUpdates()` downloads `AppConfig.remoteIndexURL`, and if its `contentVersion` differs and it decodes, saves it and shows it.
- A download is ignored after an app update ships a newer bundled file, so old downloads never hide new content.
- A file with a higher `formatVersion` than the app supports is ignored, and a single program the app can't read is skipped.

`AppConfig.remoteIndexURL` is `nil` until programs.json is published (for example on GitHub Pages once the repo is public). Until then the app makes no network requests.

## What's in the MVP

- **Search:** search field (title, summary, domain, subsection, skill type, targets), domain chips, result cards with studies cited and review status, bookmark.
- **Browse:** grouped by domain, then subsection; planned subsections listed as "Coming: ...".
- **Saved:** bookmarked programs, kept on the device.
- **About:** supervision disclaimer, disclaimer text, how content is written, "Show assessment tags" switch for BCBAs, VB-MAPP/Vineland non-affiliation line, contact.
- **Program detail:** Protocol and Sources tabs (no data sheet), `[PLACEHOLDER]`/`[REVIEW]` highlighted, reviewed-by line.
- **Sources:** APA citation, "View on publisher site" (DOI), "Also on PubMed", "Copy citation".
- **Export PDF:** US Letter PDF with the protocol, APA sources, the supervision disclaimer on every page and the reviewed-by line; preview, then share, save to Files, AirDrop, email or print. Assessment tags are left out.
