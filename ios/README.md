# iOS app

SwiftUI iPhone and iPad app for the ABA Program Library. iOS and iPadOS 17+, built with Xcode 26 or later. No third-party dependencies, no analytics, no accounts. Code is MIT (see `../LICENSE`).

## Open and run

1. Open `ios/ABAProgramLibrary.xcodeproj` in Xcode.
2. Pick an iPhone or iPad simulator and press Run (⌘R). The simulator needs no signing.
3. To run on your own iPhone: select the **ABAProgramLibrary** target, then **Signing & Capabilities**, choose your Team, and change the bundle identifier to one you own (`com.abaprogramlibrary.app` belongs to the App Store app).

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
      Browse/                   domain > subsection groups, topics not in the library yet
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

It holds **reviewed launch programs only**, like the live website. A draft can't reach the app: `tests/library.test.js` fails if one is bundled. The file also carries the everyday search names from `search-terms.yml`, so search finds the same programs as the website.

### Updates without an App Store release

- At launch the app shows the bundled file, or a newer copy it downloaded earlier.
- `ProgramStore.checkForUpdates()` then downloads `AppConfig.remoteIndexURL` (the website's `programs.json`, reviewed programs only). If its `contentVersion` differs and it decodes, the app saves it and shows it.
- A download is ignored after an app update ships a newer bundled file, so old downloads never hide new content.
- A file with a higher `formatVersion` than the app supports is ignored, and a single program the app can't read is skipped. Raise `formatVersion` for any change an installed app can't read.

This plain download is the app's only network request. The website's privacy page describes it; keep the two in step.

## App Store release

1. Choose your Team in **Signing & Capabilities** (never commit the Team ID). The bundle identifier, `com.abaprogramlibrary.app`, can't change after the first upload.
2. Raise `MARKETING_VERSION` for a new version, and `CURRENT_PROJECT_VERSION` for every upload.
3. Run `npm run check:index:ios`, `npm test` and `swift test` (in `ios/ProgramKit`).
4. Check the largest Dynamic Type size, VoiceOver and dark mode on Search, a program, Sources, Program Sets, About and the PDF sheet, on iPhone and iPad.
5. Check that the supervision disclaimer is on every protocol, in About and on every PDF page.
6. Archive in Xcode and upload to App Store Connect.

App Store Connect answers:

- **Name:** ABA Program Library. The label under the icon is "ABA Programs".
- **Age rating:** medical or treatment information is **frequent**, which gives 16+.
- **Privacy policy URL:** `https://www.abaprogramlibrary.com/privacy.html`. **Support URL:** `https://www.abaprogramlibrary.com/support.html`.
- **App Privacy:** data not collected. `PrivacyInfo.xcprivacy` says the same; its one required-reason API is UserDefaults (CA92.1), for saved programs, the program set and display settings.
- **Encryption:** none beyond the system's (`ITSAppUsesNonExemptEncryption` is `NO`).
- **Donations:** don't add the website's donation link to the app. App Review allows tips to a developer only through in-app purchase.

## What the app does

- **Search:** the website's ranking, with related programs for a topic the library covers only in part, "in development" notes, small-typo correction, domain and skill-type filters, result cards with studies cited and review status, bookmark.
- **Browse:** grouped by domain, then subsection; planned subsections listed as "Not in the library yet: ...".
- **Saved:** bookmarked programs, kept on the device.
- **Program Sets** (first called Report; the code keeps that name): a list of programs shown on one page or exported as one PDF (regular, simplified or short handouts); add them by search, from Saved, or by pasting program names, with a choice for any line that isn't an exact match.
- **About:** supervision disclaimer, disclaimer text, how content is written, reviewers, "Show assessment tags" switch for BCBAs, VB-MAPP/Vineland non-affiliation line, how to credit the library, both licence texts, contact (`AppConfig.contactEmail`; GitHub issues only while the repository is public).
- **Program detail:** Protocol, Simplified and Sources tabs (no data sheet), what the review covered, review history, copy attribution, report a problem.
- **Sources:** APA citation, "View on publisher site" (DOI), "Also on PubMed", "Copy citation".
- **Export PDF:** US Letter PDF with the protocol, APA sources, the supervision disclaimer on every page and the reviewed-by line; preview, then share, save to Files, AirDrop, email or print. Assessment tags are left out.
