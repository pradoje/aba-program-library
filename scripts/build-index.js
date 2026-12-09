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
//                   errorCorrection, reinforcement, generalization,
//                   simplifiedProtocol (optional: plain-language version, "### " parts) ]
//   }
// Body sections are kept as Markdown strings so no wording is lost; the app splits them into
// paragraphs, numbered steps and bullets. "Notes for reviewers" is never included.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { createHash } from "node:crypto";
import { ROOT, loadPrograms } from "./lib/programs.js";

const FORMAT_VERSION = 1;

const args = process.argv.slice(2);
const INCLUDE_DRAFTS = args.includes("--include-drafts");
const CHECK = args.includes("--check");
const outIndex = args.indexOf("--out");
const OUT = outIndex >= 0 ? join(process.cwd(), args[outIndex + 1]) : join(ROOT, "dist/programs.json");

const programs = loadPrograms({ includeDrafts: INCLUDE_DRAFTS });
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
