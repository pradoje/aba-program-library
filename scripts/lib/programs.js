// Reads every program file under programs/ into the shape used by programs.json.
// Shared by build-index.js (the app's programs.json) and build-site.js (the website).

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { load as yamlLoad } from "js-yaml";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

// Markdown heading -> JSON key. Order matches the template.
export const SECTIONS = {
  Goal: "goal",
  "Teaching procedure": "teachingProcedure",
  "Prompting strategy": "promptingStrategy",
  "Error correction": "errorCorrection",
  Reinforcement: "reinforcement",
  Generalization: "generalization",
};
// Optional plain-language version for behavior technicians ("## Simplified protocol", with fixed
// "### " parts). Kept as one Markdown string under `simplifiedProtocol`; left out when a program has none.
export const SIMPLIFIED_HEADING = "Simplified protocol";
export const DOMAIN_ORDER = ["Language", "Social", "Daily Living", "Play", "Academic"];

function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith(".md")) out.push(p);
  }
  return out;
}

export function parseProgram(file) {
  const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${relative(ROOT, file)}: missing front matter (run npm run validate)`);
  const data = yamlLoad(m[1]);
  const body = m[2];

  // Split the body on "## " headings; anything before the first heading (the disclaimer quote) is dropped.
  const sections = {};
  const parts = body.split(/^## (.+?)\s*$/m);
  for (let i = 1; i < parts.length; i += 2) {
    const key = SECTIONS[parts[i]];
    if (key) sections[key] = parts[i + 1].trim();
    if (parts[i] === SIMPLIFIED_HEADING) sections.simplifiedProtocol = parts[i + 1].trim();
  }
  for (const [heading, key] of Object.entries(SECTIONS)) {
    if (!sections[key]) throw new Error(`${relative(ROOT, file)}: missing "## ${heading}" (run npm run validate)`);
  }

  // Normalize types so the app's decoder sees one shape.
  const sources = (data.sources || []).map((s) => {
    const out = { ...s, year: String(s.year) };
    for (const k of ["volume", "issue", "pages", "pmid"]) if (out[k] != null) out[k] = String(out[k]);
    return out;
  });

  return {
    id: data.id,
    title: data.title,
    slug: data.slug,
    domain: data.domain,
    subsection: data.subsection,
    skillType: data.skillType,
    assessmentTags: data.assessmentTags || [],
    summary: data.summary,
    disclaimer: data.disclaimer,
    prerequisites: data.prerequisites.map(String),
    materials: data.materials.map(String),
    masteryCriteria: String(data.masteryCriteria),
    targets: data.targets.map(String),
    sources,
    contributors: data.contributors || [],
    status: data.status,
    reviewedBy: String(data.reviewedBy),
    reviewedDate: String(data.reviewedDate),
    version: String(data.version),
    // Earlier titles (so old links, saved lists and pasted names still find a renamed program)
    // and earlier approvals, each tied to the version it covered. Left out when empty.
    ...(data.formerTitles?.length ? { formerTitles: data.formerTitles.map(String) } : {}),
    ...(data.reviewHistory?.length
      ? { reviewHistory: data.reviewHistory.map((h) => ({ ...h, version: String(h.version), reviewedDate: String(h.reviewedDate) })) }
      : {}),
    ...sections,
  };
}

/// Every program, sorted by domain then title. `file` (path from the repo root) is kept
/// separately so programs.json stays unchanged; the website uses it for "Suggest an edit".
export function loadPrograms({ includeDrafts = false, withFile = false } = {}) {
  return walk(join(ROOT, "programs"))
    .map((file) => {
      const p = parseProgram(file);
      return withFile ? { ...p, file: relative(ROOT, file).split("\\").join("/") } : p;
    })
    .filter((p) => includeDrafts || p.status === "reviewed")
    .sort(
      (a, b) =>
        DOMAIN_ORDER.indexOf(a.domain) - DOMAIN_ORDER.indexOf(b.domain) ||
        a.title.localeCompare(b.title, "en")
    );
}
