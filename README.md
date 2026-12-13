# ABA Program Library

A free, open library of ABA skill-acquisition programs. Each program is a plain-language, step-by-step protocol with citations to the published research it is based on. The same files feed a website and an iOS app.

> **Every program here must be run under the supervision of a BCBA.** These protocols are general teaching guides, not individualized treatment plans or clinical advice.

**Status:** early setup. The programs in this repo are **drafts awaiting BCBA review** (`status: draft`). Nothing is marked reviewed yet.

## How it works

```
Contributor --pull request--> GitHub repo --auto-check--> BCBA review --merge-->
                                                                  |-> Website (rebuilds itself)
                                                                  '-> iOS app (downloads updates)
```

1. Every program is one Markdown file in `programs/<domain>/`, with a YAML data header at the top.
2. Anyone can suggest a new program or a correction by opening an issue or a pull request.
3. Automatic checks confirm the file follows [`schema/program.schema.json`](schema/program.schema.json) and that every DOI resolves.
4. A BCBA reviewer checks clinical accuracy and that each summary matches its source, then approves.
5. On merge, the reviewer's name and date are recorded, and the website and the app's `programs.json` rebuild.

## Repository layout

```
programs/
  language/        pronouns.md, prepositions.md, picture-exchange-communication.md
  social/
  daily-living/
  play/
  academic/
schema/
  program.schema.json     rules every program's data header must follow
templates/
  program-template.md     blank program to copy
scripts/
  validate.js             automatic checks (run with: npm run validate)
  build-index.js          builds programs.json for the app (npm run build:index)
  build-site.js           builds the website into dist/site (npm run build:site)
ios/                      SwiftUI iPhone app (see ios/README.md)
website/                  website styles and script (see website/README.md)
```

## Program file format

Each file has two parts:

- **Data header (YAML front matter):** `id`, `title`, `slug`, `domain`, `subsection`, `skillType` (always a list), optional `assessmentTags`, `summary`, `disclaimer`, `prerequisites`, `materials`, `masteryCriteria`, `targets`, `sources`, `status`, `reviewedBy`, `reviewedDate`, `version`.
- **Body (Markdown):** these sections, in this order: Goal, When not to use this, Teaching procedure, Prompting strategy, Error correction, Assent and stopping, Reinforcement, Generalization (the two safety sections are required for launch programs), then a Simplified protocol. An optional "Notes for reviewers" section at the end is never published.

Start from [`templates/program-template.md`](templates/program-template.md).

## Ground rules

- **Own words only.** Summarize procedures in plain language. Never copy passages from an article, a manual or an assessment.
- **No article PDFs.** Add citations, DOIs and links only. Open-access articles are linked, not copied.
- **Real citations.** Every source needs a DOI or a PubMed/publisher link that resolves. If a detail isn't confirmed, write `[PLACEHOLDER]`; never invent one.
- **BCBA review before publishing.** Only programs with `status: reviewed`, a named BCBA reviewer and a review date are published to the website and the app.
- **Assessment tags are names only.** Optional VB-MAPP and Vineland-3 tags store public area and subdomain names only, never milestone, task or item text. Levels are approximate.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to suggest, write and submit a program, and what BCBA reviewers check. All participants are expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

By contributing program content, you agree it is licensed under CC BY 4.0.

## Licences

- **Program content** (everything in `programs/` and `templates/`): [Creative Commons Attribution 4.0 International (CC BY 4.0)](LICENSE-CONTENT). You may share and adapt it with credit.
- **Code** (scripts, website, app): [MIT](LICENSE).
- **Cited articles** remain under their publishers' copyright. This project only links to them.

## Trademarks

VB-MAPP, Vineland, PECS and Picture Exchange Communication System are trademarks of their respective owners. This project is not affiliated with or endorsed by them; the names are used only to describe and filter content.
