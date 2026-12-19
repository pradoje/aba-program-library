# Improvement brief: resumable checklist

Branch `claude/project-thread-1dp0er`, draft PR #32. Nothing here is merged, deployed or approved.
Update this file whenever a step changes state, so the next session can pick up from it.

## Done

- [x] 0. Inspected the repo, ran the baseline (49 tests, offline validation on 114 files, 35 published).
- [x] 1. Approval safeguards: the build downgrades a "reviewed" program to draft when its hash, reviewer or defaults don't match. Badges: "Independently reviewed" only from real `additionalReviews` by a non-maintainer. Review history shows current status first, then dated history. Tests in `tests/approval-states.test.js`.
- [x] 2a. Withdrawal-of-assent wording as proposals against the shared defaults (`proposals/withdrawal-of-assent-*.yml`). Not applied.
- [x] 2b. Evidence lines count primary studies, reviews and guidance separately, with participant totals.
- [x] 2c. Source audit (`source-audit.md`) and reviewer checklist (`reviewer-checklist.md`).
- [x] 3. 11 program proposals plus the per-program matrix (`program-matrix.md`). Packet: `npm run proposals:packet`.
- [x] 4. Search (one index, curated aliases, related and planned), Report paste preview with confirmation, add from Saved, undo clear, Request copy fallback, About founder intro (draft) and display settings, Contribute page, attribution helper and Copy attribution, methodology link, privacy updates, contrast.
- [x] 5. 5 blank templates and 10 pilot sheets in Letter and A4, preview-only (`npm run build:materials`).
- [x] 6. Roadmap (`roadmap.md`).
- [x] 7. Handoff (`HANDOFF.md`), screenshots, test evidence.

## Waiting on Juan (not Claude's to do)

- [ ] Decide each proposal in the packet, then edit and approve through `npm run approve` / `npm run approve:defaults`.
- [ ] Approve or change the founder intro on About.
- [ ] Confirm the "maintainer" wording on review notes.
- [ ] Decide whether data-sheet materials go public (earlier decision was no Data sheet tab).
- [ ] Merge PR #32 when happy.

## Not done (backlog)

See the "Backlog" section in `HANDOFF.md`.

## Commands

```
npm ci
npm test                         # 74 tests
npm run validate:offline
node tests/browser/report-checks.mjs
npm run build:site               # public build -> dist/site
npm run proposals:check
npm run proposals:packet         # -> dist/review-packet/index.html
npm run build:materials          # -> dist/materials-preview/
```
