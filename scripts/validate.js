#!/usr/bin/env node
// Checks every program file against the project rules.
//
//   node scripts/validate.js            all checks, including DOIs online
//   node scripts/validate.js --offline  skip the online DOI check
//
// Checks:
//   1. YAML front matter matches schema/program.schema.json
//   2. slug matches the file name, domain matches the folder, ids and slugs are unique
//   3. body has the required sections, in order, and the supervision disclaimer; the optional
//      "For the BCBA" section (scoring, measurement, fidelity) uses its fixed "### " parts; the
//      "Simplified protocol" (plain-language version for behavior technicians) uses its fixed
//      "### " parts and has numbered steps
//   4. a program marked "reviewed" has no [PLACEHOLDER], ⚑ or [REVIEW] markers left, its
//      reviewedContentHash still matches its content (a substantive revision loses the approval),
//      its reviewedBy is "Name, Credential" of a reviewer in reviewers.yml, and its reviewedDate
//      is a real YYYY-MM-DD date. reviewers.yml itself is checked too.
//   4b. no program (draft or reviewed) has a [PLACEHOLDER] or [REVIEW] marker in anything that is
//      published (front matter or body, except the unpublished "Notes for reviewers")
//   4c. no program uses a version number that was withdrawn (withdrawn-versions.yml)
//   5. no PDF files anywhere in the repository
//   6. every DOI resolves at doi.org

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, basename, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { load as yamlLoad } from "js-yaml";
import Ajv2020 from "ajv/dist/2020.js";
import { contentHash, publishedBody, PLACEHOLDER_RE } from "./lib/review.js";
import { loadReviewers, findReviewer, reviewerLabel, isIsoDate, REVIEWERS_FILE } from "./lib/reviewers.js";
import { loadLibrarySettings } from "./lib/library.js";
import { loadDefaults, tokensIn, DEFAULTS_FILE } from "./lib/defaults.js";
import { loadWithdrawn, isWithdrawn, WITHDRAWN_FILE } from "./lib/withdrawn.js";
import { BCBA_HEADING, BCBA_PARTS } from "./lib/programs.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OFFLINE = process.argv.includes("--offline");

const DISCLAIMER = "Run under the supervision of a BCBA.";
// Every body section, in order. The two safety sections are required for launch programs and
// optional for backlog programs; when present they must sit in these positions.
const SECTIONS = [
  "Goal",
  "When not to use this",
  "Teaching procedure",
  "Prompting strategy",
  "Error correction",
  "Assent and stopping",
  "Reinforcement",
  "Generalization",
];
const LAUNCH_ONLY_SECTIONS = new Set(["When not to use this", "Assent and stopping"]);
const OPTIONAL_LAST_SECTION = "Notes for reviewers";
// Optional plain-language version for behavior technicians. Comes right after Generalization.
const SIMPLIFIED_SECTION = "Simplified protocol";
const SIMPLIFIED_PARTS = [
  "What you're teaching",
  "Get ready",
  "Steps",
  "If they get it wrong or don't respond",
  "When to stop and tell your BCBA",
  "Rewards",
  "When it's learned",
];
const LAUNCH_ONLY_PARTS = new Set(["When to stop and tell your BCBA"]);
const FOLDERS = {
  Language: "language",
  Social: "social",
  "Daily Living": "daily-living",
  Play: "play",
  Academic: "academic",
};
const SKIP_DIRS = new Set([".git", "node_modules", "dist", "_site"]);

/// Text under a heading, up to the next heading of the same level.
function sectionText(markdown, title, level = "## ") {
  const lines = markdown.split("\n");
  const start = lines.findIndex((l) => l.trim() === level + title);
  if (start < 0) return "";
  const end = lines.findIndex((l, i) => i > start && l.startsWith(level));
  return lines.slice(start + 1, end < 0 ? undefined : end).join("\n");
}

const errors = [];
const fail = (file, msg) => errors.push(`${file}: ${msg}`);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

function splitFrontMatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  return m ? { header: m[1], body: m[2] } : null;
}

import { loadSearchTerms } from "./lib/search.js";
import { loadTeachingOrder } from "./lib/teaching-order.js";
const schema = JSON.parse(readFileSync(join(ROOT, "schema/program.schema.json"), "utf8"));
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateSchema = ajv.compile(schema);

const allFiles = walk(ROOT);

const { reviewers, errors: reviewerErrors } = loadReviewers(ROOT);
const withdrawn = loadWithdrawn(ROOT);
for (const e of reviewerErrors) errors.push(e);
for (const e of loadLibrarySettings(ROOT).errors) errors.push(e);
const defaults = loadDefaults(ROOT);
for (const e of defaults.errors) errors.push(e);

// 5. No PDFs anywhere.
for (const f of allFiles) {
  if (extname(f).toLowerCase() === ".pdf") {
    fail(relative(ROOT, f), "PDF files are not allowed. Link to the article instead.");
  }
}

const programFiles = allFiles.filter(
  (f) => f.startsWith(join(ROOT, "programs") + "/") && f.endsWith(".md")
);
const templateFile = join(ROOT, "templates/program-template.md");
const seenIds = new Map();
const seenSlugs = new Map();
const dois = new Map(); // doi -> [files]

for (const file of [...programFiles, templateFile]) {
  const rel = relative(ROOT, file);
  const isTemplate = file === templateFile;
  const parts = splitFrontMatter(readFileSync(file, "utf8"));
  if (!parts) {
    fail(rel, "missing YAML front matter (the file must start with --- and a closing ---)");
    continue;
  }

  let data;
  try {
    data = yamlLoad(parts.header);
  } catch (e) {
    fail(rel, `front matter is not valid YAML: ${e.message.split("\n")[0]}`);
    continue;
  }
  if (!data || typeof data !== "object") {
    fail(rel, "front matter is empty");
    continue;
  }

  // 1. Schema.
  if (!validateSchema(data)) {
    for (const e of validateSchema.errors) {
      const where = e.instancePath || "(top level)";
      const extra = e.params?.additionalProperty ? ` "${e.params.additionalProperty}"` : "";
      fail(rel, `${where} ${e.message}${extra}`);
    }
  }

  // 2. File name, folder, uniqueness.
  if (!isTemplate) {
    if (data.slug && data.slug !== basename(file, ".md")) {
      fail(rel, `slug "${data.slug}" must match the file name "${basename(file, ".md")}"`);
    }
    const folder = basename(dirname(file));
    if (data.domain && FOLDERS[data.domain] && FOLDERS[data.domain] !== folder) {
      fail(rel, `domain "${data.domain}" belongs in programs/${FOLDERS[data.domain]}/, not programs/${folder}/`);
    }
    for (const [key, seen] of [["id", seenIds], ["slug", seenSlugs]]) {
      if (!data[key]) continue;
      if (seen.has(data[key])) fail(rel, `${key} "${data[key]}" is already used by ${seen.get(data[key])}`);
      else seen.set(data[key], rel);
    }
  }

  // 3. Body sections and disclaimer.
  const headings = [...parts.body.matchAll(/^## (.+?)\s*$/gm)].map((m) => m[1]);
  const isLaunch = data.release === "launch";
  const expected = SECTIONS.filter((h) => isLaunch || !LAUNCH_ONLY_SECTIONS.has(h) || headings.includes(h));
  const required = headings.filter((h) => h !== OPTIONAL_LAST_SECTION && h !== SIMPLIFIED_SECTION && h !== BCBA_HEADING);
  const missing = expected.filter((s) => !headings.includes(s));
  if (missing.length) {
    const launchOnly = missing.filter((h) => LAUNCH_ONLY_SECTIONS.has(h));
    fail(rel, `missing body section(s): ${missing.join(", ")}${launchOnly.length ? " (required for release: launch)" : ""}`);
  } else if (required.join("|") !== expected.join("|")) {
    fail(rel, `body sections must be, in this order: ${SECTIONS.join(", ")} (the safety sections "When not to use this" and "Assent and stopping" are optional only for backlog programs), optionally followed by ${SIMPLIFIED_SECTION}, ${BCBA_HEADING} and ${OPTIONAL_LAST_SECTION}. Found: ${headings.join(", ")}`);
  }
  if (headings.includes(OPTIONAL_LAST_SECTION) && headings.at(-1) !== OPTIONAL_LAST_SECTION) {
    fail(rel, `"${OPTIONAL_LAST_SECTION}" must be the last section`);
  }
  if (isLaunch && !headings.includes(SIMPLIFIED_SECTION)) fail(rel, `launch programs need a "${SIMPLIFIED_SECTION}" section`);
  if (headings.includes(SIMPLIFIED_SECTION)) {
    const after = headings[headings.indexOf(SIMPLIFIED_SECTION) - 1];
    if (after !== SECTIONS.at(-1)) fail(rel, `"${SIMPLIFIED_SECTION}" must come right after ${SECTIONS.at(-1)}`);
    const text = sectionText(parts.body, SIMPLIFIED_SECTION);
    const subs = [...text.matchAll(/^### (.+?)\s*$/gm)].map((m) => m[1]);
    const expectedParts = SIMPLIFIED_PARTS.filter((h) => isLaunch || !LAUNCH_ONLY_PARTS.has(h) || subs.includes(h));
    if (subs.join("|") !== expectedParts.join("|")) {
      fail(rel, `"${SIMPLIFIED_SECTION}" must have these ### parts, in this order: ${expectedParts.join(", ")}` +
        `${isLaunch ? "" : ` ("When to stop and tell your BCBA" is required for launch programs)`}. Found: ${subs.join(", ") || "none"}`);
    }
    const steps = sectionText(text, "Steps", "### ");
    if ((steps.match(/^\d+\. /gm) || []).length < 3) fail(rel, `"${SIMPLIFIED_SECTION}" > Steps needs at least 3 numbered steps`);
  }
  if (headings.includes(BCBA_HEADING)) {
    if (headings[headings.indexOf(BCBA_HEADING) - 1] !== SIMPLIFIED_SECTION) fail(rel, `"${BCBA_HEADING}" must come right after ${SIMPLIFIED_SECTION}`);
    const subs = [...sectionText(parts.body, BCBA_HEADING).matchAll(/^### (.+?)\s*$/gm)].map((m) => m[1]);
    if (subs.join("|") !== BCBA_PARTS.join("|") && subs.join("|") !== BCBA_PARTS[0]) {
      fail(rel, `"${BCBA_HEADING}" must have these ### parts, in this order: ${BCBA_PARTS.join(", ")} (or only ${BCBA_PARTS[0]}). Found: ${subs.join(", ") || "none"}`);
    }
  }
  if (!parts.body.includes(DISCLAIMER)) {
    fail(rel, `body must include the disclaimer "${DISCLAIMER}"`);
  }

  // 3b. Clinical default tokens must name a default in clinical-defaults.yml, and a reviewed
  // program can only use defaults that are approved.
  {
    const ids = [...new Set(tokensIn(parts.header + "\n" + parts.body))];
    const unknown = ids.filter((id) => !defaults.byId.has(id));
    if (unknown.length) fail(rel, `unknown clinical default token(s): ${unknown.map((id) => `{{default:${id}}}`).join(", ")} (not in ${DEFAULTS_FILE})`);
    if (ids.length && data.status === "reviewed" && !defaults.approved) {
      fail(rel, `marked reviewed but uses clinical defaults (${ids.join(", ")}) that are not approved in ${DEFAULTS_FILE}`);
    }
  }

  // 4c. A withdrawn version number is never used again.
  if (!isTemplate && isWithdrawn(withdrawn.withdrawals, data.slug, data.version)) {
    fail(rel, `version ${data.version} was withdrawn (${WITHDRAWN_FILE}). Give the new version the next unused number.`);
  }

  // 4. Reviewed programs must be clean.
  if (data.status === "reviewed") {
    const whole = parts.header + "\n" + parts.body;
    for (const [marker, label] of [["[PLACEHOLDER", "[PLACEHOLDER]"], ["⚑", "⚑"], ["[REVIEW", "[REVIEW]"]]) {
      if (whole.includes(marker)) fail(rel, `marked reviewed but still contains ${label}`);
    }
  }

  if (!isTemplate && data.status === "reviewed") {
    if (!findReviewer(reviewers, data.reviewedBy)) {
      fail(rel, `reviewedBy "${data.reviewedBy}" must match a reviewer in ${REVIEWERS_FILE}, written "Name, Credential" ` +
        `(${reviewers.map(reviewerLabel).map((l) => `"${l}"`).join(" or ") || "none listed"}). Use npm run approve -- ${data.slug}.`);
    }
    if (!isIsoDate(data.reviewedDate)) fail(rel, `reviewedDate "${data.reviewedDate}" must be a real date written YYYY-MM-DD`);
    const hash = contentHash(data, parts.body);
    if (data.reviewedContentHash !== hash) {
      fail(rel, `content changed after its review (reviewedContentHash ${data.reviewedContentHash || "missing"}, content is now ${hash}). ` +
        `Set status: draft, reviewedBy: pending and reviewedDate: pending, move the old review into reviewHistory, and ask a BCBA to review the new version. ` +
        `Only the reviewer re-approves it (npm run approve -- ${data.slug}).`);
    }
  }

  // 4a. Second reviews must name a listed reviewer other than the main one and match the content.
  if (!isTemplate && Array.isArray(data.additionalReviews)) {
    const hash = contentHash(data, parts.body);
    for (const r of data.additionalReviews) {
      if (!findReviewer(reviewers, r.reviewedBy)) fail(rel, `additionalReviews: "${r.reviewedBy}" is not a reviewer in ${REVIEWERS_FILE}`);
      if (String(r.reviewedBy) === String(data.reviewedBy)) fail(rel, `additionalReviews: "${r.reviewedBy}" is already the main reviewer`);
      if (data.status !== "reviewed") fail(rel, "additionalReviews is only allowed on a reviewed program");
      if (r.reviewedContentHash !== hash) fail(rel, `additionalReviews: the review by "${r.reviewedBy}" covers different content (fingerprint ${r.reviewedContentHash}, content is now ${hash}). Move it into reviewHistory.`);
    }
  }

  // 4b. No unresolved placeholders in anything published.
  if (!isTemplate) {
    const header = JSON.stringify(data);
    const body = publishedBody(parts.body);
    for (const [where, text] of [["front matter", header], ["body", body]]) {
      const m = text.match(PLACEHOLDER_RE);
      if (m) fail(rel, `unresolved placeholder in published ${where}: "${m[0]}". Write in plain words what the supervising BCBA must decide instead.`);
    }
  }

  // Collect DOIs for the online check.
  if (!isTemplate && Array.isArray(data.sources)) {
    for (const s of data.sources) {
      if (typeof s?.doi === "string" && s.doi.startsWith("10.")) {
        if (!dois.has(s.doi)) dois.set(s.doi, []);
        dois.get(s.doi).push(rel);
      }
    }
  }
}

// 6. DOIs resolve (doi.org handle API: responseCode 1 = found, 100 = not found).
async function checkDoi(doi) {
  const url = `https://doi.org/api/handles/${encodeURIComponent(doi)}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (res.status === 404) return "not found";
      if (res.ok) {
        const body = await res.json();
        return body.responseCode === 1 ? null : `not found (responseCode ${body.responseCode})`;
      }
      if (res.status < 500 && res.status !== 429) return `doi.org answered HTTP ${res.status}`;
    } catch (e) {
      if (attempt === 3) return `could not reach doi.org (${e.message})`;
    }
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
  return "doi.org kept failing";
}

// 7. Curated search terms name real programs.
for (const e of loadWithdrawn(ROOT, new Set(seenSlugs.keys())).errors) errors.push(e);
for (const e of loadSearchTerms(ROOT, new Set(seenSlugs.keys())).errors) errors.push(e);

// 8. The suggested teaching order names real programs, gives a reason and has no loops.
for (const e of loadTeachingOrder(ROOT, new Set(seenSlugs.keys())).errors) errors.push(e);

if (OFFLINE) {
  console.log(`Skipped online DOI check for ${dois.size} DOI(s) (--offline).`);
} else {
  for (const [doi, files] of dois) {
    const problem = await checkDoi(doi);
    if (problem) for (const f of files) fail(f, `DOI ${doi} does not resolve: ${problem}`);
  }
  console.log(`Checked ${dois.size} DOI(s) online.`);
}

console.log(`Checked ${programFiles.length} program file(s) and the template.`);
if (errors.length) {
  console.error(`\n${errors.length} problem(s) found:\n`);
  for (const e of errors) console.error(`  ✗ ${e}`);
  process.exit(1);
}
console.log("All checks passed.");
