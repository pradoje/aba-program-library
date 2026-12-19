# Per-program review matrix (December 19, 2026 brief, section 3)

All 35 published programs, each reviewed at **its current approved version**. Nothing here is
published or approved. "Proposal" = an exact patch in `proposals/` (render with
`npm run proposals:packet`). "Existing safeguard" = the current approved text already covers the
point (found by reading or searching the program; quoted ids are section names). "Not drafted" =
needs clinical authoring that was not done in this pass.

Every row also gets the shared withdrawal-of-assent change (`withdrawal-of-assent-core`,
`withdrawal-of-assent-simplified`) if you accept it. Every row needs **the reviewing BCBA** to
approve; rows marked ★ also need an independent or specialist reviewer before release.

Tests: `npm test` (66 pass) and `node tests/browser/report-checks.mjs` (all pass) cover search,
report, review states and the proposals packet; no program content changed, so per-program tests
are the existing validation (all 114 files pass `npm run validate:offline`).

| # | Program (slug, version) | Brief item | Status in this pass | Draft location | Evidence status |
|---|---|---|---|---|---|
| 01 | asking-for-a-break-or-saying-no 0.1 | Part A/B separately navigable; refusal never contingent on a score; adult follow-through recorded | **Existing safeguard:** mastery already says Part B is honored every time, "nothing for the learner to earn". **Proposal:** simplified "almost every time" → 80% across 2 sessions. **Not drafted:** separate Part A/B print and anchors (needs a layout change, see backlog) | `asking-for-a-break-simplified-numbers` | 2 single-case (5 participants), 1 SR, 2 guidance |
| 02 | asking-for-attention 0.2 | Natural-opportunity recording; clear bid vs adult noticing | **Existing safeguard:** program mentions "noticed" and keeps joint attention optional. **Not drafted:** natural-opportunity recording alternative (template 2 in materials covers the sheet) | — | 3 single-case (11), 1 SR |
| 03 | asking-for-clarification 0.1 | Decision aid: didn't hear / don't understand / don't know | **Existing safeguard:** all three situations are already named in the program. **Not drafted:** a one-table decision aid with an example and an alternative response for each | — | 2 single-case (8) |
| 04 | asking-for-help 0.2 | Worked 12-trial table; 11 of 12 denominator | **Proposals:** denominator pooled across 2 sessions (decision needed: pooled or per session); simplified numbers. **Draft material:** worked trial table on the pilot data sheet (preview) | `asking-for-help-denominator`, `asking-for-help-simplified-numbers` | 2 single-case (4), 1 SR, 1 guidance |
| 05 | asking-for-missing-items 0.1 | Opportunities per routine; missing vs unwanted; nonvocal | **Existing safeguard:** sign/device responses accepted. **Not drafted:** editable denominator, "missing vs unwanted" line | — | 1 single-case (3), 1 SR |
| 06 | asking-questions 0.2 | Track question types; partner failure separate | **Not drafted:** partner-response column (template 2 has it) and per-type tracking line | — | 2 single-case (6), 1 SR |
| 07 | requesting-actions 0.1 | Blocked/unblocked; replace "most" | **Proposal:** BCBA-set number for unblocked trials, example labelled (decision needed) | `requesting-actions-unblocked-trials` | 2 single-case (8), 1 SR, 1 guidance |
| 08 | requesting-favorite-items 0.2 | Spontaneous AAC and daily-life examples; no-longer-wanted | **Existing safeguard:** AAC accepted. **Not drafted:** "no longer wanted" scoring line, daily-life examples | — | 2 single-case (10), 1 SR, 1 guidance |
| 09 | requesting-with-sentences-and-describing-words 0.1 | Functional specificity vs length | **Existing safeguard:** honoring understandable requests appears 10 times. **Not drafted:** "big car vs car" example | — | 2 single-case (6), 1 SR, 1 guidance |
| 10 | naming-objects-and-pictures 0.2 | Scope of the perfect-performance example | **Not drafted:** sentence on when a supervisor might pick another criterion | — | 3 single-case (10), 1 SR |
| 11 | naming-actions 0.1 | Actor × action matrix, taught vs untaught | **Existing safeguard:** matrix and untaught probes already in the program (9 and 8 mentions). **Draft material:** printable matrix (preview) | materials pilot | 2 single-case (8), 2 SR |
| 12 | naming-body-parts 0.1 | Doll/picture/self vs communicating discomfort; privacy, consent | **Existing safeguard:** pain/discomfort and privacy are covered. **Not drafted:** explicit consent wording (no "consent" in text today) | — | 3 single-case (9), 1 SR, 1 guidance |
| 13 | naming-colors-and-shapes 0.1 | Separate scoring; trained vs probe matrix | **Existing safeguard:** matrix and probes present. **Not drafted:** probe schedule restated in Simplified | — | 2 single-case (9), 2 SR |
| 14 | naming-parts-and-features 0.1 | Target bank; whole vs part scoring | **Not drafted:** annotated stimulus examples, scoring example | — | 2 single-case (6), 1 SR |
| 15 | describing-words-adjectives 0.1 | Relative comparisons; novel pairs | **Not drafted:** relative-comparison and novel-pair lines (no "novel pairs" today) | — | 3 single-case (9), 2 SR |
| 16 | answering-wh-questions 0.2 | Spoken-only scope | **Proposal:** label the vocal scope; AAC version separately reviewed (decision needed). **Draft material:** question bank (preview) | `answering-wh-questions-vocal-scope` | 3 single-case (7), 1 SR |
| 17 | finding-items 0.2 | Sitting/identical matching as universal prerequisites | **Not drafted:** separate access skills from arrangement conveniences (needs clinical judgment) | — | 1 single-case (4), 1 narrative, 1 SR |
| 18 | following-one-step-directions 0.2 | Refusal vs comprehension; emergency skills separate | **Existing safeguard:** refusal handled (12 mentions). **Not drafted:** sentence separating routine directions from emergency safety skills (no "emergency" today) | — | 1 single-case (2), 1 narrative, 1 SR, 1 guidance |
| 19 | repeating-words-and-phrases 0.2 | Echoic vs articulation vs functional communication | **Existing safeguard:** SLP collaboration and approximations present. **Not drafted:** explicit "not articulation treatment" line ★ (SLP input) | — | 2 single-case (7), 1 SR, 1 guidance |
| 20 | yes-and-no 0.2 | Separate sections; preferences never scored correct | **Existing safeguard:** already separate and never scored. **Proposal:** simplified numbers. **Draft material:** preference and accuracy sheets (preview) | `yes-and-no-simplified-numbers` | 1 single-case (3), 1 SR, 1 guidance |
| 21 | cleaning-up 0.2 | Shared spaces, adolescents, saving projects | **Existing safeguard:** saving unfinished work present. **Not drafted:** shared-space and adolescent examples | — | 3 single-case (12), 1 SR |
| 22 | following-a-schedule 0.2 | Summary vs least-intrusive prompts; three measures | **Proposal:** summary matches least help first. **Not drafted:** three separate measures. **Draft material:** editable schedule (preview) | `following-a-schedule-summary` | 3 single-case (12), 1 SR, 2 guidance |
| 23 | getting-dressed 0.2 | Garment-specific print; choice, privacy, motor access | **Existing safeguard:** choice and privacy present. **Draft material:** garment checklists (preview). **Not drafted:** garment selector for print ★ (OT input) | materials pilot | 5 primary (3 single-case, 2 case study; 19), 1 SR |
| 24 | getting-lost 0.2 ★ | Highest-priority safety review; rename; baseline vs mastery | **Existing safeguard:** planned role-play is already the default, unannounced checks need written BCBA+family decision, continuous supervision. **Proposals:** summary leads with planned role-play; scoring consistency (decision a/b); rename flagged | `getting-lost-summary-planned-role-play`, `getting-lost-scoring-consistency` | 1 single-case (3), 2 narrative |
| 25 | handwashing 0.2 | 10–11 steps vs 8 grouped | **Proposal:** mapping sentence. **Draft material:** editable task analysis (preview) | `handwashing-task-analysis-mapping` | 3 single-case (15), 1 SR, 1 guidance |
| 26 | toothbrushing 0.2 ★ | Criteria as alternatives; spit rule; oral health | **Existing safeguard:** spit rule kept. **Proposal:** simplified shows both criteria. Oral-health questions flagged for dental input | `toothbrushing-criteria-alternatives` | 3 primary (34), 1 SR, 1 guidance |
| 27 | back-and-forth-conversation 0.2 | Learner's own experience; comments as turns; disengaging | **Existing safeguard:** comments and natural endings present. **Not drafted:** learner-experience line, who sets the number | — | 3 single-case (8), 1 SR |
| 28 | greetings 0.2 | Noticed/unnoticed/declined; no eye-contact inference | **Existing safeguard:** optional participation present. **Not drafted:** observable definitions for the four opportunity types; review the 2 eye-contact mentions | — | 2 single-case (7), 1 SR, 1 guidance |
| 29 | sharing 0.2 | Offers vs responses vs deferrals; property | **Existing safeguard:** refusal and personal property present. **Not drafted:** which counts feed the offer measure | — | 2 primary (36), 1 SR |
| 30 | taking-turns-and-waiting 0.2 | Wait duration, exchanges, sequence separate | **Existing safeguard:** no gaze requirement. **Draft material:** turn/wait visuals and sheet (preview). **Not drafted:** masking example | materials pilot | 2 single-case (5), 1 SR |
| 31 | using-toys-the-right-way 0.2 (shown as "Exploring new ways to play") | Descriptive canonical route; redirect | **Not done:** changing the slug changes the approval fingerprint, so it needs re-approval; decision listed in the handoff. Old title already redirects searches, saves and report links (formerTitles, tested) | — | 3 single-case (6), 1 SR |
| 32 | playing-independently-with-activity-schedules 0.2 | Schedule following vs engagement vs choice; intervals | **Not drafted:** interval definition and self-selected variations | — | 2 single-case (7), 1 SR, 1 guidance |
| 33 | simple-pretend-play 0.2 | Several endings; copied vs original variations | **Not drafted:** visual sequences with several endings | — | 4 primary (17), 1 SR |
| 34 | imitating-actions 0.2 | Foundational learning cross-listing; motor access | **Not drafted:** cross-listing (Browse layout) and motor-access line ★ (OT/PT input) | — | 3 single-case (10), 1 SR |
| 35 | matching 0.2 | Example arrays, positions, printable sets | **Existing safeguard:** identical and nonidentical already separate. **Draft material:** arrays and position layouts (preview) | materials pilot | 2 primary (2), 1 SR |

## Newer programs

None: the published set is these 35 (79 more are backlog drafts and were not reviewed here).
