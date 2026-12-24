// Reads every program file under programs/ into the shape used by programs.json.
// Shared by build-index.js (the app's programs.json) and build-site.js (the website).

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { load as yamlLoad } from "js-yaml";
import { loadReviewers, findReviewer } from "./reviewers.js";
import { evidenceSummary } from "./evidence.js";
import { loadDefaults, substitute, tokensIn } from "./defaults.js";
import { contentHash } from "./review.js";
import { loadLibrarySettings } from "./library.js";
import { loadTeachingOrder, teachingOrderFor } from "./teaching-order.js";
import { mentionIndex, labelUnpublished, IN_DEVELOPMENT } from "./mentions.js";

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
// Safety sections: required for launch programs (validate.js), optional for backlog programs,
// so their keys are left out of programs.json when a program has none.
export const SAFETY_SECTIONS = {
  "When not to use this": "whenNotToUse",
  "Assent and stopping": "assentAndStopping",
};
// Optional plain-language version for behavior technicians ("## Simplified protocol", with fixed
// "### " parts). Kept as one Markdown string under `simplifiedProtocol`; left out when a program has none.
export const SIMPLIFIED_HEADING = "Simplified protocol";
// Optional sections for the supervising BCBA ("## For the BCBA", with fixed "### " parts): how to score,
// measure, adjust and check the program. Kept as one Markdown string under `forBCBA`. Shown collapsed
// at the end of the regular protocol, never in the simplified version or the short handout.
export const BCBA_HEADING = "For the BCBA";
// A program has either all of these parts, in order, or only the first one.
export const BCBA_PARTS = ["Response definitions", "Measurement", "If progress stalls", "Sample goals", "Fidelity checklist", "Adaptations"];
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
    const key = SECTIONS[parts[i]] ?? SAFETY_SECTIONS[parts[i]];
    if (key) sections[key] = parts[i + 1].trim();
    if (parts[i] === SIMPLIFIED_HEADING) sections.simplifiedProtocol = parts[i + 1].trim();
    if (parts[i] === BCBA_HEADING) sections.forBCBA = parts[i + 1].trim();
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
    release: data.release,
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

/// Adds the build-time card line ("3 studies: 2 single-case, 1 randomized trial, 44 participants").
const withEvidence = (p) => ({ ...p, evidenceSummary: evidenceSummary(p) });

/// Marks a reviewed program that has not been re-read since the re-review began (reReviewStarted in
/// library.yml), as `beingReReviewed`. Only a new approval, with its own date, clears it.
const withReReview = (p, started) =>
  started && p.status === "reviewed" && p.reviewedDate < started ? { ...p, beingReReviewed: true } : p;

/// Which programs a build publishes. This is the only place that decides it, so the website,
/// programs.json and the app's bundled copy always agree.
///
///   default            release: launch AND status: reviewed   (live site, the app's programs.json)
///   includeDrafts      release: launch, any status             (previews)
///   includeBacklog     every program                           (local checks only; never in CI or deploys)
///
/// Backlog programs are still validated by validate.js; they just never get a page, card,
/// search result, programs.json entry or count.
export function isPublished(p, { includeDrafts = false, includeBacklog = false } = {}) {
  if (includeBacklog) return true;
  return p.release === "launch" && (includeDrafts || p.status === "reviewed");
}

const BODY_KEYS = [...Object.values(SECTIONS), ...Object.values(SAFETY_SECTIONS), "simplifiedProtocol", "forBCBA"];
// A Markdown link to another program's page: [text](slug.html), (programs/slug.html) or (../programs/slug.html).
const PROGRAM_LINK = /\[([^\]]+)\]\((?:\.\.\/)?(?:programs\/)?([a-z0-9]+(?:-[a-z0-9]+)*)\.html\)/g;

/// The text fields where a program names other programs.
const MENTION_KEYS = [...BODY_KEYS, "summary", "masteryCriteria"];
const MENTION_LISTS = ["prerequisites", "materials", "targets"];

/// Applies `fn` to every text field that can name another program.
export function mapProgramText(p, fn) {
  const out = { ...p };
  for (const k of MENTION_KEYS) if (out[k] != null) out[k] = fn(out[k]);
  for (const k of MENTION_LISTS) if (out[k]) out[k] = out[k].map(fn);
  return out;
}

/// Marks every program this build does not publish as "[in development]" where another program
/// names it, and turns links to it into plain text, so no page or app screen points at a program
/// that isn't there. Only the build output changes, never the approved files.
export function markUnpublished(p, publishedSlugs, allSlugs, index) {
  return mapProgramText(p, (text) =>
    typeof text === "string"
      ? labelUnpublished(text, index, publishedSlugs)
          .replace(PROGRAM_LINK, (m, label, slug) => (allSlugs.has(slug) && !publishedSlugs.has(slug) ? `${label} ${IN_DEVELOPMENT}` : m))
      : text);
}

/// A reviewed program gets its reviewer's public details from reviewers.yml (the only place the
/// certification number is stored), as `reviewer`. Drafts get none.
function withReviewer(p, reviewers) {
  if (p.status !== "reviewed") return p;
  const r = findReviewer(reviewers, p.reviewedBy);
  return r ? { ...p, reviewer: publicReviewer(r) } : p;
}

export const publicReviewer = (r) => ({
  name: r.name, credential: r.credential, certifyingBody: r.certifyingBody, certificationNumber: r.certificationNumber,
  ...(r.maintainer ? { maintainer: true } : {}),
});

/// Every reviewer, for the About page and the app's About screen (programs.json "reviewers").
export const loadPublicReviewers = () => loadReviewers(ROOT).reviewers.map(publicReviewer);

/// Published programs, sorted by domain then title. `file` (path from the repo root) is kept
/// separately so programs.json stays unchanged; the website uses it for "Suggest an edit".
/// Replaces {{default:<id>}} tokens (clinical-defaults.yml) in every text field of a program.
/// With markPending, unapproved default text is wrapped in PENDING_OPEN/PENDING_CLOSE so a
/// preview can highlight it; the website strips the markers before writing programs.json.
/// Adds `pendingDefaults` (ids) when the program uses defaults that are not approved yet.
export function withDefaults(p, defaults, { markPending = false } = {}) {
  const used = new Set();
  const sub = (v) => {
    if (typeof v === "string") {
      for (const id of tokensIn(v)) used.add(id);
      return substitute(v, defaults, { markPending });
    }
    if (Array.isArray(v)) return v.map(sub);
    return v;
  };
  const out = { ...p };
  for (const k of [...BODY_KEYS, "masteryCriteria", "summary"]) if (out[k] != null) out[k] = sub(out[k]);
  for (const k of ["prerequisites", "materials", "targets"]) if (out[k]) out[k] = sub(out[k]);
  if (used.size && !defaults.approved) out.pendingDefaults = [...used].sort();
  return out;
}

/// Why a program marked `status: reviewed` cannot count as reviewed in this build, or null when its
/// approval is current. validate.js reports the same problems; this is the build's own safety
/// net, so a build that skips validation still cannot publish an approval that no longer matches
/// the content, names an unknown reviewer, or rests on clinical defaults that are not approved.
export function approvalProblem(file, reviewers, defaults) {
  const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) return "missing front matter";
  const data = yamlLoad(m[1]);
  if (data.status !== "reviewed") return null;
  if (!findReviewer(reviewers, data.reviewedBy)) return `reviewer "${data.reviewedBy}" is not in reviewers.yml`;
  if (data.reviewedContentHash !== contentHash(data, m[2])) return "content changed after the review (fingerprint does not match)";
  if (tokensIn(m[1] + "\n" + m[2]).length && !defaults.approved) return "uses clinical defaults that are not approved";
  return null;
}

/// Second reviews recorded in `additionalReviews`. Only an entry whose reviewer is listed in
/// reviewers.yml, is not a maintainer of the library, and whose fingerprint matches the current
/// content counts as an independent review of this edition. Nothing here creates a review.
export function independentReviews(file, reviewers) {
  const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) return [];
  const data = yamlLoad(m[1]);
  const hash = contentHash(data, m[2]);
  return (data.additionalReviews || [])
    .map((r) => ({ r, reviewer: findReviewer(reviewers, r.reviewedBy) }))
    .filter(({ r, reviewer }) => reviewer && !reviewer.maintainer && r.reviewedContentHash === hash && String(r.reviewedBy) !== String(data.reviewedBy))
    .map(({ r, reviewer }) => ({ ...publicReviewer(reviewer), reviewedDate: String(r.reviewedDate), version: String(data.version) }));
}

/// Programs that exist as drafts but are not published by a build with these options: slug and
/// title only. Search uses them to say "in development" (scripts/lib/search.js).
export function loadInDevelopment({ includeDrafts = false, includeBacklog = false } = {}) {
  const shown = new Set(loadPrograms({ includeDrafts, includeBacklog, onWarning: () => {} }).map((p) => p.slug));
  return walk(join(ROOT, "programs")).map(parseProgram).filter((p) => !shown.has(p.slug))
    .map((p) => ({ slug: p.slug, title: p.title }))
    .sort((a, b) => a.title.localeCompare(b.title, "en"));
}

export function loadPrograms({ includeDrafts = false, includeBacklog = false, withFile = false, markPendingDefaults = false, onWarning = null } = {}) {
  const { reviewers } = loadReviewers(ROOT);
  const defaults = loadDefaults(ROOT);
  const { reReviewStarted } = loadLibrarySettings(ROOT).settings;
  const all = walk(join(ROOT, "programs")).map((file) => {
    let p = parseProgram(file);
    const problem = approvalProblem(file, reviewers, defaults);
    if (problem) {
      // Treated as a draft: never published by the default build, shown as "review pending" in previews.
      (onWarning || console.warn)(`${relative(ROOT, file)}: not treated as reviewed (${problem}). Run npm run validate.`);
      p = { ...p, status: "draft", reviewedBy: "pending", reviewedDate: "pending" };
    } else if (p.status === "reviewed") {
      const extra = independentReviews(file, reviewers);
      if (extra.length) p = { ...p, independentReviews: extra };
    }
    return withFile ? { ...p, file: relative(ROOT, file).split("\\").join("/") } : p;
  });
  const shown = all
    .filter((p) => isPublished(p, { includeDrafts, includeBacklog }))
    .map((p) => withDefaults(p, defaults, { markPending: markPendingDefaults }))
    .map((p) => withReReview(withEvidence(withReviewer(p, reviewers)), reReviewStarted));
  const allSlugs = new Set(all.map((p) => p.slug));
  const publishedSlugs = new Set(shown.map((p) => p.slug));
  const index = mentionIndex(all);
  const titles = new Map(all.map((p) => [p.slug, p.title]));
  const { links } = loadTeachingOrder(ROOT);
  return shown
    .map((p) => markUnpublished(p, publishedSlugs, allSlugs, index))
    .map((p) => ({ ...p, ...teachingOrderFor(p.slug, links, titles, publishedSlugs) }))
    .sort(
      (a, b) =>
        DOMAIN_ORDER.indexOf(a.domain) - DOMAIN_ORDER.indexOf(b.domain) ||
        a.title.localeCompare(b.title, "en")
    );
}
