// Evidence details per source (design, participants, ages, population) and the one-line
// summary shown on program cards. Shared by validate.js and the builds; the app reads the
// derived `evidenceSummary` from programs.json, so the wording is written once, here.
//
// There is deliberately no grade, score or star rating: the fields describe what was studied,
// not how strong a protocol is.

export const DESIGNS = [
  "randomized controlled trial",
  "group comparison",
  "single-case experimental design",
  "case study without experimental control",
  "systematic review or meta-analysis",
  "narrative review",
  "other",
];
/// Short labels for the card line and the design filter ("2 single-case, 1 randomized trial").
export const DESIGN_SHORT = {
  "randomized controlled trial": "randomized trial",
  "group comparison": "group comparison",
  "single-case experimental design": "single-case",
  "case study without experimental control": "case study",
  "systematic review or meta-analysis": "systematic review",
  "narrative review": "narrative review",
  other: "other",
};
export const EVIDENCE_FIELDS = ["design", "participants", "ages", "population"];
export const UNCONFIRMED = "unconfirmed";

/// Studies are every source except guidance pages (role Guideline).
export const studiesOf = (p) => p.sources.filter((s) => s.role !== "Guideline");

/// "3 studies: 2 single-case, 1 randomized trial, 44 participants". Falls back to the old
/// "N studies cited" for programs without evidence details (backlog drafts).
export function evidenceSummary(p) {
  const studies = studiesOf(p);
  const n = studies.length;
  const count = n === 1 ? "1 study" : `${n} studies`;
  if (!n) return "No studies cited";
  if (!studies.every((s) => DESIGNS.includes(s.design))) return n === 1 ? "1 study cited" : `${n} studies cited`;
  const byDesign = new Map();
  for (const s of studies) byDesign.set(DESIGN_SHORT[s.design], (byDesign.get(DESIGN_SHORT[s.design]) || 0) + 1);
  const designs = [...byDesign.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([d, k]) => `${k} ${d}`);
  const counted = studies.filter((s) => Number.isInteger(s.participants));
  const total = counted.reduce((a, s) => a + s.participants, 0);
  const unknown = studies.some((s) => s.participants === UNCONFIRMED);
  const people = counted.length ? `${unknown ? "at least " : ""}${total} participant${total === 1 ? "" : "s"}` : null;
  return `${count}: ${[...designs, people].filter(Boolean).join(", ")}`;
}

/// Short design labels a program's studies use, for the design filter.
export const studyDesigns = (p) => [...new Set(studiesOf(p).map((s) => DESIGN_SHORT[s.design]).filter(Boolean))];

/// "Single-case experimental design · 3 participants · 6–18 years · developmental disabilities"
export function sourceEvidenceLine(s) {
  if (!s.design) return "";
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const show = (v) => (v === UNCONFIRMED ? "not confirmed" : v);
  const parts = [cap(s.design)];
  if (Number.isInteger(s.participants)) parts.push(`${s.participants} participant${s.participants === 1 ? "" : "s"}`);
  else if (s.participants && s.participants !== "not applicable") parts.push(`participants ${show(s.participants)}`);
  if (s.ages && s.ages !== "not applicable") parts.push(s.ages === UNCONFIRMED ? "ages not confirmed" : s.ages);
  if (s.population && !/^not applicable/.test(s.population)) parts.push(show(s.population));
  return parts.join(" · ");
}
