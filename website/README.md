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

Search engines: the build writes `robots.txt`, `sitemap.xml` (reviewed programs plus the main
pages), a canonical link and social-preview tags on every page, using `siteUrl` from `library.yml`
(the `SITE_URL` environment variable overrides it). Preview builds (`--include-drafts`) are marked
`noindex` and their `robots.txt` disallows everything. The site also has a **Privacy and terms** page,
linked from every footer.

The `website` job in `.github/workflows/validate.yml` builds the site on every pull request and push to `main` so a broken
page is caught early. It no longer deploys to GitHub Pages: the site lives on Vercel, and a second
copy would compete with it in search results.

### Vercel

`vercel.json` at the repository root lets Vercel host the site (it works with a private
repository, unlike GitHub Pages on the free plan). Import the repository at vercel.com, keep the
detected settings, and deploy. Vercel runs `npm ci`, then builds into `dist/site/`:

- By default it builds **reviewed programs only**, the same as the live site above.
- If the project has the environment variable `SITE_INCLUDE_DRAFTS` set to `1`, it builds the
  drafts too (marked **BCBA review pending**). Use that only while the deployment is protected
  (Vercel > Settings > Deployment Protection > Vercel Authentication > All Deployments), so
  unreviewed programs are not public.

**Visit counts (optional).** Turn on Web Analytics in the Vercel project (Analytics > Enable),
copy the script path it shows (for example `/_vercel/insights/script.js`), and add it as the
environment variable `SITE_ANALYTICS_SCRIPT` for Production. The next deploy adds the cookieless
script to every page and a matching line to the privacy page. Preview builds never include it.

Vercel deploys `main` as production. On the free (Hobby) plan with a private repository it only
deploys commits authored by the Vercel account owner, so content reaches Vercel by merging pull
requests into `main` on GitHub.
