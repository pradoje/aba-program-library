# Contributing to the ABA Program Library

Thank you for helping. This library only works if every program is accurate, written in plain language and backed by real research. Please read this page before you open a pull request.

> Every program must be run under the supervision of a BCBA. Contributions are general teaching guides, not individualized treatment plans.

## Ways to contribute

- **Suggest a program:** open a [New program request](../../issues/new?template=new-program-request.md) issue. You don't need to write the program yourself.
- **Report a mistake:** open a [Correction](../../issues/new?template=correction.md) issue: a wrong citation, a broken link, an unclear step or a clinical concern.
- **Write or edit a program:** open a pull request (steps below).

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
2. Fill in the data header at the top. Keep `status: draft`, and leave `reviewedBy` and `reviewedDate` as `[PLACEHOLDER]`. The reviewer fills those in.
3. Write the body sections in this order: **Goal, When not to use this, Teaching procedure, Prompting strategy, Error correction, Assent and stopping, Reinforcement, Generalization.** The two safety sections (When not to use this, Assent and stopping) are required for launch programs and optional for backlog programs. Put open questions in an optional **Notes for reviewers** section at the end; it is never published. After Generalization add a **Simplified protocol**: the same protocol in plain language for behavior technicians, with the `###` parts shown in the template (What you're teaching, Get ready, Steps, If they get it wrong or don't respond, When to stop and tell your BCBA, Rewards, When it's learned). Launch programs must have it, including the "When to stop and tell your BCBA" part. The app and website show it in a Simplified tab and can export it as a PDF.
4. For each source, write a one- or two-sentence summary of what the study found, in your own words, and set its `role`: Primary study, Replication or Review.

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
- each source summary matches the cited paper, and each citation is correct;
- the text is original, not copied;
- ⚑ items are either supported by a source or acceptable as written;
- the supervision disclaimer is present.

The reviewer may ask for changes. When they approve, they set `status: reviewed`, add their name with credential (for example, `Jane Doe, BCBA`) and the review date, and resolve or remove every `[PLACEHOLDER]`, ⚑ and `[REVIEW]` marker. The automatic check won't accept a reviewed program that still has any of them. After merge, the program appears on the website and in the app.

## Code of conduct

Everyone taking part is expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
