#!/usr/bin/env node
// Builds programs.json, the single file the iOS app (and later the website) reads.
//
//   (default output: dist/programs.json)
//   node scripts/build-index.js                      launch programs a BCBA has reviewed (bundled in the app)
//   node scripts/build-index.js --include-drafts     launch programs in any review status (previews)
//   node scripts/build-index.js --include-backlog    every program, backlog too (local checks only;
//                                                    never used by CI, deploys or the app)
//   node scripts/build-index.js --out <file>         write somewhere else
//   node scripts/build-index.js --check              fail if <out> is not up to date (for CI)
//
// Which programs are included is decided in one place, loadPrograms() in scripts/lib/programs.js.
// npm run build:index:ios writes the copy bundled in the app
// (ios/ABAProgramLibrary/Resources/programs.json): reviewed launch programs only, so a draft can
// never ship in an App Store build.
//
// Output:
//   {
//     "formatVersion": 1,              bump only when the app must change to read the file
//     "contentVersion": "3f2a9c...",   hash of the programs; changes whenever any content changes
//     "reviewers": [ {name, credential, certifyingBody, certificationNumber} ]   from reviewers.yml
//     "searchTerms": [ {terms, programs, related, note, planned, development} ]   from search-terms.yml
//                                      (`development`: titles of programs that are not published)
//                                      (not part of contentVersion: an installed app gets new
//                                      terms with the next program change or app update)
//     "programs": [ ...front matter fields..., reviewer (reviewed programs only: the
//                   reviewers.yml entry matching reviewedBy), goal, teachingProcedure, promptingStrategy,
//                   errorCorrection, reinforcement, generalization,
//                   simplifiedProtocol (optional: plain-language version, "### " parts),
//                   beingReReviewed (only when true: approved before reReviewStarted in library.yml),
//                   forBCBA (optional: scoring, measurement and fidelity, "### " parts),
//                   teachFirst, teachNext (optional: [ {slug, title, reason, note} ] from
//                   teaching-order.yml; no slug when that program is not published) ]
//   }
// Body sections are kept as Markdown strings so no wording is lost; the app splits them into
// paragraphs, numbered steps and bullets. "Notes for reviewers" is never included.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { createHash } from "node:crypto";
import { ROOT, loadPrograms, loadInDevelopment, loadPublicReviewers } from "./lib/programs.js";
import { loadSearchTerms, searchData } from "./lib/search.js";
import { loadLibrarySettings, libraryIndexBlock } from "./lib/library.js";

const FORMAT_VERSION = 1;

const args = process.argv.slice(2);
const INCLUDE_DRAFTS = args.includes("--include-drafts");
const INCLUDE_BACKLOG = args.includes("--include-backlog");
const CHECK = args.includes("--check");
const outIndex = args.indexOf("--out");
const OUT = outIndex >= 0 ? join(process.cwd(), args[outIndex + 1]) : join(ROOT, "dist/programs.json");

const programs = loadPrograms({ includeDrafts: INCLUDE_DRAFTS, includeBacklog: INCLUDE_BACKLOG });
const contentVersion = createHash("sha256").update(JSON.stringify(programs)).digest("hex").slice(0, 12);
// SITE_CONTACT_EMAIL is a website setting; the app's address is AppConfig.contactEmail.
const { settings, errors } = loadLibrarySettings(ROOT, {});
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
const library = libraryIndexBlock(ROOT, settings);
const searchTerms = searchData(programs, loadSearchTerms(ROOT, null).terms, loadInDevelopment({ includeDrafts: INCLUDE_DRAFTS, includeBacklog: INCLUDE_BACKLOG })).terms;
const json = JSON.stringify({ formatVersion: FORMAT_VERSION, contentVersion, reviewers: loadPublicReviewers(), library, searchTerms, programs }, null, 2) + "\n";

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
