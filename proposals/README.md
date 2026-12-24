# Proposed clinical revisions

Each `.yml` file here is a **proposed patch**: an exact excerpt of approved text, the replacement
someone suggests, why, and the decision the reviewing BCBA has to make. Nothing in this folder is
published. The website, `programs.json`, the app, print, Report and shared links are built from
`programs/` and `clinical-defaults.yml` only, so approved text stays live until a reviewer
decides.

```
npm run proposals:check    # every excerpt still matches the approved text exactly once
npm run proposals:packet   # review packet: dist/review-packet/index.html (never deployed)
```

## How a proposal becomes live

1. The reviewing BCBA reads the packet and decides: accept, accept with changes, or decline.
   Record the outcome in the proposal (`status`, `decision`, `decidedBy`, `decidedDate`).
2. A maintainer applies accepted text to the program or default **in its own pull request**,
   following the normal rules: the program goes back to `status: draft` with its old approval
   kept in `reviewHistory` (or `clinical-defaults.yml` goes back to `status: unapproved`).
3. The reviewer approves the new version with `npm run approve -- <slug>` or
   `npm run approve:defaults`. Only then is it published.

A change to shared text in `clinical-defaults.yml` reopens review of **every program that uses
it**. Plan those as one batch.

## Fields

| Field | Meaning |
|---|---|
| `id` | Stable id, lowercase-with-hyphens |
| `title` | One line |
| `kind` | `substantive` (goal, response definition, prompt, criterion, safety rule, source reading or technician procedure: needs BCBA review) or `presentation` (wording or layout only, same meaning) |
| `target` | `{ default: <id> }` for clinical-defaults.yml, or `{ program: <slug>, section: <heading> }` |
| `baseVersion` | The approved version the excerpt was taken from (program version, or the defaults' approvedContentHash) |
| `original` | Exact text that would be replaced. Must appear exactly once in the target |
| `proposed` | Exact replacement text |
| `rationale` | Why |
| `basis` | The source, or "clinical judgment" |
| `decisionNeeded` | The question for the reviewer |
| `flags` | Program-specific situations the reviewer should look at one by one |
| `status` | `proposed`, `accepted`, `accepted-with-changes`, `declined`, `applied`, `withdrawn` (was applied, then taken out again; see `withdrawn-versions.yml`) |
