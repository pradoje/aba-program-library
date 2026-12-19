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

const REVIEW_DESIGNS = new Set(["systematic review or meta-analysis", "narrative review"]);

/// How a source is counted: "primary" (an investigation with its own participants, replications
/// included), "review" (systematic or narrative review: its participants are other studies' and are
/// never added to the primary total) or "guidance" (professional guidance, role Guideline).
export function sourceKind(s) {
  if (s.role === "Guideline") return "guidance";
  if (s.role === "Review" || REVIEW_DESIGNS.has(s.design)) return "review";
  return "primary";
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/// Card line, e.g. "2 single-case studies (5 participants) · 1 systematic review · 2 guidance sources".
/// Participants are added up from primary studies only, and only where a study's count is known;
/// "at least" marks a total with an unknown count. Samples are not checked for overlap (the
/// methodology page says so). Falls back to "N sources cited" without evidence details.
export function evidenceSummary(p) {
  const sources = p.sources || [];
  if (!sources.length) return "No sources cited";
  if (!sources.every((s) => s.role === "Guideline" || DESIGNS.includes(s.design))) {
    const n = studiesOf(p).length;
    return n ? (n === 1 ? "1 study cited" : `${n} studies cited`) : "No studies cited";
  }
  const primary = sources.filter((s) => sourceKind(s) === "primary");
  const reviews = sources.filter((s) => sourceKind(s) === "review");
  const guidance = sources.filter((s) => sourceKind(s) === "guidance");
  const parts = [];
  if (primary.length) {
    const byDesign = new Map();
    for (const s of primary) byDesign.set(DESIGN_SHORT[s.design], (byDesign.get(DESIGN_SHORT[s.design]) || 0) + 1);
    const counted = primary.filter((s) => Number.isInteger(s.participants));
    const total = counted.reduce((a, s) => a + s.participants, 0);
    const unknown = primary.some((s) => !Number.isInteger(s.participants));
    const people = counted.length ? `${unknown ? "at least " : ""}${plural(total, "participant", "participants")}` : "participants not confirmed";
    const label = byDesign.size === 1
      ? `${plural(primary.length, `${[...byDesign.keys()][0]} study`, `${[...byDesign.keys()][0]} studies`)}`
      : `${plural(primary.length, "primary study", "primary studies")} (${[...byDesign.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([d, k]) => `${k} ${d}`).join(", ")})`;
    parts.push(byDesign.size === 1 ? `${label} (${people})` : label.replace(/\)$/, `; ${people})`));
  } else {
    parts.push("No primary studies");
  }
  const byReview = new Map();
  for (const s of reviews) byReview.set(DESIGN_SHORT[s.design] || "review", (byReview.get(DESIGN_SHORT[s.design] || "review") || 0) + 1);
  for (const [d, k] of [...byReview.entries()].sort((a, b) => a[0].localeCompare(b[0]))) parts.push(plural(k, d, `${d}s`));
  if (guidance.length) parts.push(plural(guidance.length, "guidance source", "guidance sources"));
  return parts.join(" · ");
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
