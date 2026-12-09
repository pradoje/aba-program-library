# Website

The public site is built from `programs/<domain>/*.md` by `scripts/build-site.js`.
It has no framework and adds no dependencies: plain HTML pages, `assets/style.css` and a small
`assets/site.js`. The layout follows the iOS app (Search, Browse, Saved, About, and a program
page with Protocol / Sources).

```sh
npm ci
npm run build:site            # reviewed programs only -> dist/site/ (what goes live)
npm run build:site:preview    # also drafts -> dist/site-preview/
open dist/site-preview/index.html   # links are relative, so it works straight from disk
```

The live site publishes **reviewed programs only**. Drafts appear only in the preview build,
marked **BCBA review pending** with a draft banner on the program page. The workflow uploads
the preview as a downloadable `site-preview-with-drafts` artifact on every run.

What the site includes:

- **Search** (home): search box and domain chips, same matching as the app.
- **Browse**: domains, then subsections, with planned subsections listed as "Coming: …".
  The planned list is copied from `ios/ProgramKit/Sources/ProgramKit/BrowseGroups.swift`; keep both in sync.
- **Program page**: header, draft banner, BCBA supervision disclaimer, Protocol / Sources,
  "Reviewed by" line, Copy citation, Print or save as PDF, and **Suggest an edit** (opens the
  file in GitHub's editor, which makes a pull request).
- **Saved**: bookmarks kept in the browser (localStorage).
- **About**: disclaimer, how content is written, the "For BCBAs" switch that shows VB-MAPP /
  Vineland-3 tags (off by default) with the non-affiliation line, contact.
- `programs.json`: the same format as the app's bundled copy, for the app's update check.

Deploying: `.github/workflows/pages.yml` builds on every pull request and deploys to GitHub
Pages on pushes to `main`, once the repository is public and Pages is set to
**Source: GitHub Actions** (Settings > Pages).
