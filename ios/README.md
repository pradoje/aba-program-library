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

That development copy holds every **launch** program in any status (`--include-drafts`). Drafts show an amber "BCBA review pending" badge in the app and a notice in the exported PDF. Backlog programs are never bundled.

### App Store release build

Before archiving for the App Store, build the bundled copy from reviewed launch programs only, with exactly this command from the repository root:

```
npm run build:index:ios:release
```

It runs `node scripts/build-index.js --out ios/ABAProgramLibrary/Resources/programs.json` (no `--include-drafts`, no `--include-backlog`), so only programs with `release: launch` and `status: reviewed` are included. If none are reviewed yet, the app shows "No programs published yet" on Search and Browse, on iPhone and iPad. Do not commit that file to `main` while CI still checks the development copy (`npm run check:index:ios`); archive from it, then run `npm run build:index:ios` to restore the development copy.

Release checklist:

- The supervision disclaimer is visible on every protocol, in About and on every PDF page.
- `PrivacyInfo.xcprivacy`: no tracking, no collected data; the only required-reason API is UserDefaults (CA92.1), used for saved programs, the Report list and the assessment-tags switch.
- `AppConfig.remoteIndexURL` stays `nil`, so the app makes no network requests.
- Check Dynamic Type at the largest accessibility size and VoiceOver on Search, a program, Sources, About (including the licence pages) and the PDF sheet.
- `library.yml` (`repository.public`) controls whether About shows GitHub links; while it is `false`, About shows the contact address and both licence texts instead.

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
- **About:** supervision disclaimer, disclaimer text, how content is written, reviewers, "Show assessment tags" switch for BCBAs, VB-MAPP/Vineland non-affiliation line, how to credit the library, both licence texts, contact (`AppConfig.contactEmail`; GitHub issues only while the repository is public).
- **Program detail:** Protocol and Sources tabs (no data sheet), `[PLACEHOLDER]`/`[REVIEW]` highlighted, reviewed-by line.
- **Sources:** APA citation, "View on publisher site" (DOI), "Also on PubMed", "Copy citation".
- **Export PDF:** US Letter PDF with the protocol, APA sources, the supervision disclaimer on every page and the reviewed-by line; preview, then share, save to Files, AirDrop, email or print. Assessment tags are left out.
