#!/usr/bin/env node
// Builds programs.json, the single file the iOS app (and later the website) reads.
//
//   node scripts/build-index.js                      reviewed programs only -> dist/programs.json
//   node scripts/build-index.js --include-drafts     also include status: draft programs
//   node scripts/build-index.js --out <file>         write somewhere else
//   node scripts/build-index.js --check              fail if <out> is not up to date (for CI)
//
// npm run build:index:ios writes the copy bundled in the app
// (ios/ABAProgramLibrary/Resources/programs.json). It includes drafts for now,
// because no program is reviewed yet; the app marks them "BCBA review pending".
// Before an App Store release, rebuild it without --include-drafts.
//
// Output:
//   {
//     "formatVersion": 1,              bump only when the app must change to read the file
//     "contentVersion": "3f2a9c...",   hash of the programs; changes whenever any content changes
//     "programs": [ ...front matter fields..., goal, teachingProcedure, promptingStrategy,
//                   errorCorrection, reinforcement, generalization ]
//   }
// Body sections are kept as Markdown strings so no wording is lost; the app splits them into
// paragraphs, numbered steps and bullets. "Notes for reviewers" is never included.

import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { load as yamlLoad } from "js-yaml";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FORMAT_VERSION = 1;

const args = process.argv.slice(2);
const INCLUDE_DRAFTS = args.includes("--include-drafts");
const CHECK = args.includes("--check");
const outIndex = args.indexOf("--out");
const OUT = outIndex >= 0 ? join(process.cwd(), args[outIndex + 1]) : join(ROOT, "dist/programs.json");

// Markdown heading -> JSON key. Order matches the template.
const SECTIONS = {
  Goal: "goal",
  "Teaching procedure": "teachingProcedure",
  "Prompting strategy": "promptingStrategy",
  "Error correction": "errorCorrection",
  Reinforcement: "reinforcement",
  Generalization: "generalization",
};
const DOMAIN_ORDER = ["Language", "Social", "Daily Living", "Play", "Academic"];

function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith(".md")) out.push(p);
  }
  return out;
}

function parseProgram(file) {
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
    ...sections,
  };
}

const programs = walk(join(ROOT, "programs"))
  .map(parseProgram)
  .filter((p) => INCLUDE_DRAFTS || p.status === "reviewed")
  .sort(
    (a, b) =>
      DOMAIN_ORDER.indexOf(a.domain) - DOMAIN_ORDER.indexOf(b.domain) ||
      a.title.localeCompare(b.title, "en")
  );

const contentVersion = createHash("sha256").update(JSON.stringify(programs)).digest("hex").slice(0, 12);
const json = JSON.stringify({ formatVersion: FORMAT_VERSION, contentVersion, programs }, null, 2) + "\n";

if (CHECK) {
  let current = "";
  try {
    current = readFileSync(OUT, "utf8");
  } catch {}
  if (current !== json) {
    console.error(`${relative(ROOT, OUT)} is out of date. Run: npm run build:index:ios`);
    process.exit(1);
  }
  console.log(`${relative(ROOT, OUT)} is up to date (${programs.length} programs, ${contentVersion}).`);
} else {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, json);
  const drafts = programs.filter((p) => p.status === "draft").length;
  console.log(
    `Wrote ${relative(ROOT, OUT)}: ${programs.length} program(s)` +
      (drafts ? `, ${drafts} draft(s)` : "") +
      `, content version ${contentVersion}.`
  );
}
