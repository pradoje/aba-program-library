# ABA Program Library

A free, open library of ABA skill-acquisition programs. Each program is a plain-language, step-by-step protocol with citations to the published research it is based on. The same files feed a website and an iOS app.

> **Every program here must be run under the supervision of a BCBA.** These protocols are general teaching guides, not individualized treatment plans or clinical advice.

**Status (December 23, 2026):** the website is live at [www.abaprogramlibrary.com](https://www.abaprogramlibrary.com) with **47 published programs**. The other 67 programs in this repository are drafts still in development (`release: backlog`, `status: draft`) and are not published. The iOS app in `ios/` is built from the same files. For the current count, run `npm run review:status`.

**Who reviews:** one BCBA, who also maintains the library, has approved every published program. No independent review has happened yet, so programs carry the badge "BCBA reviewed · 1 reviewer". [How programs are made](https://www.abaprogramlibrary.com/how-programs-are-made.html) explains the review, the research search and the known limits.

## How it works

```
Contributor --pull request--> GitHub repo --auto-check--> BCBA review --merge-->
                                                                  |-> Website (rebuilds itself)
                                                                  '-> iOS app (downloads updates)
```

1. Every program is one Markdown file in `programs/<domain>/`, with a YAML data header at the top.
2. Anyone can suggest a new program or a correction (in a [GitHub issue](https://github.com/pradoje/aba-program-library/issues/new/choose), or by email, see Contact below).
3. Automatic checks confirm the file follows [`schema/program.schema.json`](schema/program.schema.json) and that every DOI resolves.
4. A BCBA reviewer listed in [`reviewers.yml`](reviewers.yml) checks clinical accuracy and that each summary matches its source.
5. The maintainer records the approval with `npm run approve -- <slug>`, which writes the reviewer, the date and a content hash. A program is published only when it is `release: launch` **and** `status: reviewed`.

## Repository layout

```
programs/
  language/        one Markdown file per program, for example asking-for-help.md
  social/
  daily-living/
  play/
  academic/
schema/
  program.schema.json     rules every program's data header must follow
reviewers.yml             BCBA reviewers who can approve programs (name, credential, BACB number)
clinical-defaults.yml     shared clinical wording used by many programs, approved once
library.yml               public/private repository setting, website address, contact address and donation link
search-terms.yml          everyday names and abbreviations that search understands
withdrawn-versions.yml    record of versions that were published, then withdrawn
teaching-order.yml        suggested "teach first" and "teach next" links between programs
proposals/                proposed clinical wording changes, never published until approved (see proposals/README.md)
docs/                     working notes, audits and the roadmap
templates/
  program-template.md     blank program to copy
scripts/
  validate.js             automatic checks (run with: npm run validate)
  approve.js              records a BCBA approval (npm run approve -- <slug>)
  review-status.js        launch programs' status and open ⚑/[PLACEHOLDER] counts (npm run review:status)
  build-index.js          builds programs.json for the app (npm run build:index)
  build-site.js           builds the website into dist/site (npm run build:site)
  proposals.js            checks proposals and builds a side-by-side review packet (npm run proposals:check, proposals:packet)
  build-materials.js      builds draft data sheets for preview only (npm run build:materials)
tests/                    regression tests (npm test)
ios/                      SwiftUI iPhone app (see ios/README.md)
website/                  website styles and script (see website/README.md)
```

## Program file format

Each file has two parts:

- **Data header (YAML front matter):** `id`, `title`, `slug`, `domain`, `subsection`, `skillType` (always a list), optional `assessmentTags`, `summary`, `disclaimer`, `prerequisites`, `materials`, `masteryCriteria`, `targets`, `sources` (each with its design, participants, ages and population), `release` (`launch` or `backlog`), `status`, `reviewedBy`, `reviewedDate`, `reviewedContentHash` (reviewed programs), `version`.
- **Body (Markdown):** these sections, in this order: Goal, When not to use this, Teaching procedure, Prompting strategy, Error correction, Assent and stopping, Reinforcement, Generalization (the two safety sections are required for launch programs), then a Simplified protocol. An optional "For the BCBA" section can follow it (response definitions, measurement, what to do if progress stalls, sample goals, a fidelity checklist and adaptations). An optional "Notes for reviewers" section at the end is not shown on the website or in the app, but anyone can read it here on GitHub.

Start from [`templates/program-template.md`](templates/program-template.md).

## Ground rules

- **Own words only.** Summarize procedures in plain language. Never copy passages from an article, a manual or an assessment.
- **No article PDFs.** Add citations, DOIs and links only. Open-access articles are linked, not copied.
- **Real citations.** Every source needs a DOI or a PubMed/publisher link that resolves. If a detail isn't confirmed, write `[PLACEHOLDER]`; never invent one.
- **BCBA review before publishing.** Only launch programs with `status: reviewed`, a reviewer from `reviewers.yml` and a review date are published to the website and the app. Approvals are recorded with `npm run approve`, never by editing those fields by hand.
- **Programs in development are labeled.** When a published program names one that isn't published yet, the build adds "[in development]" after the name (`scripts/lib/mentions.js`). The program file itself doesn't change.
- **Assessment tags are names only.** Optional VB-MAPP and Vineland-3 tags store public area and subdomain names only, never milestone, task or item text. Levels are approximate.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to suggest, write and submit a program, and what BCBA reviewers check. All participants are expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

By contributing program content, you agree it is licensed under CC BY 4.0.

## How to credit this library

When you share or adapt a program, credit it like this:

> Adapted from the ABA Program Library, licensed under CC BY 4.0. Name the program and its version, say what you changed, and keep the line "Run under the supervision of a BCBA."

The same text is on the website's About page, the app's About screen and every exported PDF.

## Contact

For corrections and program requests, [open an issue on GitHub](https://github.com/pradoje/aba-program-library/issues/new/choose). If you have a question or don't have a GitHub account, email abaprogramlibrary@gmail.com. Issues are public. Please never include details that could identify a learner or family. The website's address is set in [`library.yml`](library.yml) (or `SITE_CONTACT_EMAIL` in Vercel); the app's is `contactEmail` in `ios/ABAProgramLibrary/App/AppConfig.swift`.

## Support the library

The library is free and open source, and it will stay that way. If it helps your work, you can [buy us a coffee](https://buymeacoffee.com/ABAprogramlibrary). The website's link is set by `donateUrl` in [`library.yml`](library.yml).

## Licences

- **Program content** (everything in `programs/` and `templates/`): [Creative Commons Attribution 4.0 International (CC BY 4.0)](LICENSE-CONTENT). You may share and adapt it with credit.
- **Code** (scripts, website, app): [MIT](LICENSE).
- **Cited articles** remain under their publishers' copyright. This project only links to them.

## Trademarks

VB-MAPP, Vineland, PECS and Picture Exchange Communication System are trademarks of their respective owners. This project is not affiliated with or endorsed by them; the names are used only to describe and filter content.
