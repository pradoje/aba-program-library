# Contributing to the ABA Program Library

Thank you for helping. This library only works if every program is accurate, written in plain language and backed by real research. Please read this page before you open a pull request.

> Every program must be run under the supervision of a BCBA. Contributions are general teaching guides, not individualized treatment plans.

## Ways to contribute

- **Suggest a program** or **report a mistake** (a wrong citation, a broken link, an unclear step or a clinical concern): [open an issue on GitHub](https://github.com/pradoje/aba-program-library/issues/new/choose) and pick *New program request* or *Correction*. Issues are public. No GitHub account? Email abaprogramlibrary@gmail.com instead.
- **Write or edit a program:** open a pull request (steps below).

Never include anything that could identify a learner or family: no names, initials, ages, locations, schools, diagnosis details, photos or session notes.

You don't need to be a BCBA to contribute. Every program is reviewed by a BCBA before it is published.

## Ground rules

1. **Your own words only.** Summarize procedures in plain language. Never copy or closely paraphrase passages from an article, a book, a training manual or an assessment.
2. **No PDFs or copied articles.** Add citations, DOIs and links only. Pull requests that add a PDF fail the automatic check.
3. **Real citations.** Every source needs a DOI or a PubMed/publisher link that resolves. If you can't confirm a detail, write `[PLACEHOLDER]`. Never guess or invent a citation.
4. **Assessment tags are names only.** The optional `assessmentTags` field stores public area and subdomain names (for example, VB-MAPP "Tact" or Vineland-3 "Expressive"). Never include milestone, task or item wording from any assessment.
5. **Flag clinical recommendations.** If a line recommends a specific clinical choice that isn't taken from a cited source (a prompt delay, a mastery percentage, a schedule), mark it with ⚑ so the reviewer can check it.
6. **Licence.** By contributing program content, you agree it is published under [CC BY 4.0](LICENSE-CONTENT). Code is under [MIT](LICENSE).

## Writing a program

1. Copy [`templates/program-template.md`](templates/program-template.md) to `programs/<folder>/<slug>.md`.
   - Folders: `language`, `social`, `daily-living`, `play`, `academic`.
   - `slug` must match the file name, and `domain` must match the folder.
2. Fill in the data header at the top. Keep `release: backlog` and `status: draft`, and leave `reviewedBy` and `reviewedDate` as `pending`. Only a maintainer moves a program to `release: launch`, and only the approve command (below) records a review.
3. Write the body sections in this order: **Goal, When not to use this, Teaching procedure, Prompting strategy, Error correction, Assent and stopping, Reinforcement, Generalization.** The two safety sections (When not to use this, Assent and stopping) are required for launch programs and optional for backlog programs. Put open questions in an optional **Notes for reviewers** section at the end; the website and app don't show it, but the file is public on GitHub. After Generalization add a **Simplified protocol**: the same protocol in plain language for behavior technicians, with the `###` parts shown in the template (What you're teaching, Get ready, Steps, If they get it wrong or don't respond, When to stop and tell your BCBA, Rewards, When it's learned). Launch programs must have it, including the "When to stop and tell your BCBA" part. The app and website show it in a Simplified tab and can export it as a PDF. An optional **For the BCBA** section can follow it, with these `###` parts in this order: Response definitions, Measurement, If progress stalls, Sample goals, Fidelity checklist, Adaptations. It may also have only Response definitions: what a correct and an incorrect response look like. It is clinical content, so adding it to an approved program needs a fresh review.
4. For each source, write a one- or two-sentence summary of what the study found, in your own words, and set its `role`: Primary study, Replication, Review or Guideline. Also give its `design` (single-case, randomized trial, group comparison, case study, review, other), `participants` (a number, `"not applicable"` or `"unconfirmed"`), `ages` and `population`. These are required for launch programs. If the paper doesn't confirm a detail, write `"unconfirmed"`; never guess.

### Check your file before you open a pull request (optional)

If you have Node.js 20 or later installed:

```sh
npm ci
npm run validate          # schema, sections, PDFs and DOI checks
npm run validate:offline  # same, without checking DOIs online
npm run build:index:ios   # after changing a program: refresh the app's bundled programs.json
```

The same checks run automatically on every pull request, so you can skip this step.

## Opening a pull request

1. Fork the repository and create a branch.
2. Add or edit your program file.
3. Open a pull request and tick every item in the checklist.
4. Wait for the automatic checks. If they fail, the log lists each problem with the file and field.

## What happens next: BCBA review

A BCBA reviewer checks that:

- the procedure is clinically accurate and safe, and fits the skill;
- each source summary and its evidence details agree with the cited paper as far as it could be read, details that couldn't be checked say "not confirmed from the full text", and each citation is correct;
- the text is original, not copied;
- ⚑ items are either supported by a source or acceptable as written;
- the safety sections ("When not to use this", "Assent and stopping", "When to stop and tell your BCBA") fit the skill;
- the supervision disclaimer is present.

The reviewer may ask for changes. A program is published only when it is `release: launch` and `status: reviewed`.

## For reviewers

Reviewers are listed in [`reviewers.yml`](reviewers.yml) with their name, credential and BACB certification number. That file is the only place a reviewer's name or number is written; program files and reviewer notes say "the reviewing BCBA".

**How an approval is recorded.** Reviewers never edit `status`, `reviewedBy`, `reviewedDate` or `reviewedContentHash` by hand. When a reviewer approves a program, the maintainer runs:

```sh
npm run approve -- <slug>                       # one reviewer listed
npm run approve -- <slug> --reviewer <id>       # several reviewers listed
```

It refuses while the file still has a ⚑, `[PLACEHOLDER]` or `[REVIEW]` marker, a source whose design, participants, ages or population is exactly `"unconfirmed"`, a clinical default (`{{default:…}}`) that hasn't been approved yet, or any other validation error. When it succeeds it writes `status: reviewed`, `reviewedBy: "Name, Credential"`, today's date and the content hash, and changes nothing else. Committing is a separate step. It does not refuse a detail written out as "not confirmed from the full text"; the source's entry shows that wording, and the site counts those sources on its [How programs are made](https://www.abaprogramlibrary.com/how-programs-are-made.html) page.

Before approval, replace any "DRAFT for BCBA review" line in **Notes for reviewers** (`npm test` checks this). Those notes are not part of the content hash, so editing them never affects an approval.

**What the badge says.** "BCBA reviewed · 1 reviewer" until a reviewer who does not maintain the library has also approved the same version, recorded in `additionalReviews`. Then it says "Independently reviewed".

**Shared clinical defaults.** Wording used by many programs (mastery, maintenance probes, assent core and so on) lives once in [`clinical-defaults.yml`](clinical-defaults.yml), and programs include it with a token such as `{{default:assent-core}}`. The reviewer approves those defaults once; the maintainer records it with `npm run approve:defaults`. Until then, previews highlight default text as pending, and no program that uses a default can be approved. See the notes at the top of that file for the tokens and the flag-once rule.

**After approval.** Any later change to a reviewed program's content makes validation fail until it is reviewed again. Set it back to `status: draft`, bump `version`, and add an entry to `reviewHistory` noting what the earlier approval covered.

**Where things stand.** `npm run review:status` lists every launch program with its status and the number of open ⚑ and `[PLACEHOLDER]` markers.

## Code of conduct

Everyone taking part is expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
