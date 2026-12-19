# Improvement brief: handoff

Branch `claude/project-thread-1dp0er`, draft PR #32. Nothing is merged, deployed, approved or sent.
No program text, clinical default or approval record was changed. Every program keeps its current approval.

## What changed, by page

- **Every program page**: review status first ("Reviewed by Juan Prado, BCBA on … · version …"), with a plain note that the reviewer also maintains the library and that there is no independent second review yet. Older review notes sit in a collapsed, dated history and say whether a later version addressed them. Sources are grouped as Primary studies, Reviews and Professional guidance under an "Evidence at a glance" line with participant counts. New "Copy attribution" button. Corrections email now carries program ID, version and page link.
- **Search**: one index shared with Report. Curated aliases (receptive ID, FCT, ADLs, AAC, LR, tact, mand and more in `search-terms.yml`), a "related programs" section, "planned" notes for topics not yet written (toileting, mealtime and others), a reset button and a compact view.
- **Report**: pasted lists show a preview first (checkboxes, duplicates and unknown lines flagged); nothing is added until you confirm, and the pasted text is cleared at once and never stored. "Add saved programs" and undo after Clear.
- **Request**: privacy note before the fields; an honest fallback ("We receive it only when you press Send there") plus "Copy the request".
- **About**: draft founder intro (needs your approval), display settings (BCBA tags, compact view), link to Contribute.
- **Contribute** (new page): how to suggest corrections, programs and sources, and how review works. Added to footer and sitemap.
- **Licences**: attribution helper above the CC BY text.
- **How programs are made**: participant totals and an "in place now, and planned" list.
- **Privacy**: display settings and pasted lists covered; date updated to 2026-12-19.
- **Contrast**: secondary text darkened (#58585d light, 72% dark).

## Behind the scenes

- The build now refuses to treat a program as reviewed when its content hash, reviewer or shared defaults don't match. It is shown as a draft and the build warns.
- `additionalReviews` in program files can record a second review; "Independently reviewed" shows only when it is by someone other than the maintainer and matches the current text.
- `proposals/`: 13 proposed changes (2 shared-default wordings, 11 program-specific). `npm run proposals:packet` makes a side-by-side review page. A test checks that no proposed wording leaks into the site or the app's programs.json.
- `npm run build:materials`: 5 blank templates and 10 pilot sheets, Letter and A4, marked "Draft material, not reviewed", never part of the public build.

## Files changed

42 files, about 2,300 lines. Main ones: `scripts/build-site.js`, `scripts/lib/programs.js`, `scripts/lib/evidence.js`, new `scripts/lib/search.js`, `scripts/lib/proposals.js`, `scripts/proposals.js`, `scripts/build-materials.js`, `website/assets/search.js`, `site.js`, `style.css`, `search-terms.yml`, `reviewers.yml` (adds `maintainer: true`), `schema/program.schema.json`, `proposals/*`, `docs/improvement-brief/*`, tests, and the rebuilt iOS `programs.json` (new evidence wording only).

## How to run

```
npm ci
npm test
npm run validate:offline
npm run build:site && npx serve dist/site      # or any static server
npm run proposals:packet                      # dist/review-packet/index.html
npm run build:materials                       # dist/materials-preview/index.html
node tests/browser/report-checks.mjs
```

## Test evidence (2026-12-19)

- `npm test`: 74 pass, 0 fail (baseline was 49).
- `npm run validate:offline`: pass, 114 files.
- Browser checks (Playwright, synthetic data): all pass, including paste preview, duplicates, undo, search regressions (FCT, toileting, receptive ID) and reset.
- No horizontal overflow at 320, 390, 768, 1024 and 1440 px on Search, a program, Report, About, Contribute and Request; none at 200% zoom.
- Print: protocol 5 pages A4 / 6 Letter; simplified 4 / 4; a 3-program report 18 / 20; pilot sheets 2 pages each.
- Not done: a full keyboard-only audit, measured contrast ratios, and an online DOI check (doi.org is blocked here; CI runs it).
- Screenshots and PDFs: project files `review-brief-2026-12-19/screens/`.

## Public vs draft

If merged, the public site gets the page changes above. It does not get any proposal, the founder intro as final copy (it shows as written, so approve or edit it first), or the materials.

## Risks

- The founder intro and "maintainer" wording go live on merge unless you change them.
- A stricter build: if a future edit breaks a hash, that program drops to draft instead of failing loudly in production. The build prints a warning.
- Curated search terms need upkeep as programs are added; validation fails on unknown slugs.

## Clinical decisions for you

1. The two withdrawal-of-assent wordings (they change shared defaults, so every program needs re-approval).
2. The 11 program proposals in the packet. Highlights: Getting Lost scoring (option a or b, and whether to rename), Asking for Help denominator, Toothbrushing criteria, Requesting Actions number of unblocked trials, WH questions scope for AAC users.
3. Whether to rename the `using-toys-the-right-way` slug (slug is part of the approval hash).
4. Data-sheet materials: you said no Data sheet tab on 2026-12-07; the brief asks for them. They stay preview-only until you decide.
5. Essential-care programs (toothbrushing, handwashing, getting dressed, getting lost, following a schedule) flagged in the assent proposal for "stop vs. pause" wording.
6. Founder intro text and the "maintainer, no independent review yet" line.

## Backlog (prioritized)

1. Browse filters and cross-listing; separate navigation for Part A / Part B.
2. Named Saved collections, export/import, "updated since you saved".
3. Rename Report to "Program Collections"; one-click print packet.
4. "On this page" control on phones; program overview card; domain icons.
5. Remaining unchecked items in `program-matrix.md`.
6. Independent reviewers (plan in `roadmap.md`, not started) and a moderated submission backend.
