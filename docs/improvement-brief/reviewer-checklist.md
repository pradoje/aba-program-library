# Clinical review checklist

For the reviewing BCBA, for every new program and every new version. Tick each line or write
what needs to change. A program is approved only with `npm run approve -- <slug>`, after this
checklist, never by editing review fields.

## 1. Research scope
- [ ] Each source's design, participants, ages and population match the paper (full text, or marked "not confirmed from the full text").
- [ ] Primary studies, reviews and guidance are labelled as such; review counts are not added to primary participant totals.
- [ ] The "How this fits the research" note says what the studies show and what the library adapted.
- [ ] The protocol separates the observed research procedure, the library's adaptation and the decisions left to the supervising BCBA.

## 2. Applicability and risks
- [ ] "When not to use this" covers medical, safety, distress and access situations for this skill.
- [ ] Physical guidance only with the learner's acceptance; nothing the learner needs (food, water, bathroom, comfort, communication) is ever withheld.
- [ ] Safety, intimate care, physical assistance and behavior-reduction content is flagged for independent or specialist review.

## 3. Individualized decisions
- [ ] Every number that is a clinical choice (criteria, delays, session size) is labelled as an example or as "set by the supervising BCBA"; no number is imported from another program.
- [ ] The simplified protocol gives the real number, or tells staff to use the BCBA's written rule. No "almost every time".

## 4. Communication accessibility
- [ ] Speech, sign, picture/card and AAC responses are accepted wherever the skill allows, or the scope is labelled (for example "spoken answers only").
- [ ] An understandable communication response is not scored as a failure because of its form.
- [ ] Refusal and withdrawal of assent are honored without requiring another response.

## 5. Measurement
- [ ] What counts as an opportunity, what is excluded, and the denominator are stated.
- [ ] Declines, partner failures and invalid opportunities are recorded separately from errors.
- [ ] Staff fidelity is separate from learner performance.

## 6. Generalization
- [ ] People, places, materials and untaught items; maintenance checks with a schedule set by the BCBA.

## 7. Plain-language fidelity
- [ ] The simplified protocol says the same thing as the regular protocol: response forms, stop rules, exclusions and numbers match.
- [ ] Stop instructions sit with the procedure they apply to, including in print.

## 8. Print and views
- [ ] Protocol, Simplified, Sources, print (regular and simplified) and Report all show the same version and review state.

## 9. Correction history
- [ ] Earlier approvals are in `reviewHistory`; corrections and retracted or corrected sources are recorded.

## Illustrative example (not an approved review)

> *Example only, invented to show the format.* **Program:** Asking for Help, version 0.3 (hypothetical).
> 3. Individualized decisions: ✗ simplified says "almost every time"; change to the 11 of 12 rule.
> 5. Measurement: ✗ unclear whether 11 of 12 is per session or pooled; state "pooled across two sessions".
> All other items ✓. Decision: revise and resubmit.

## When reviewers disagree
Record both views in the program's reviewer notes. The reviewing BCBA of record decides for that
version; if a second qualified reviewer is available, the two settle it together, and an
unresolved disagreement keeps the program in draft. Safety disagreements default to the more
protective option until resolved.

## Corrections, retractions and revisiting evidence
- A correction reopens review of the affected program (new version; old approval kept in history).
- If a cited study is retracted or corrected, mark the source, reopen review, and say so in the program's history.
- Revisit each program's evidence at least yearly, and whenever a new systematic review appears.

## Priorities for independent review
1. Getting lost (safety) 2. Toothbrushing and Handwashing (health routines) 3. Getting dressed (intimate care, physical assistance) 4. Any future toileting, feeding or behavior-reduction program.
