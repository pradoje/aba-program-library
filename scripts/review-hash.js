#!/usr/bin/env node
// Prints the content fingerprint a BCBA reviewer records when approving a program.
//
//   npm run review:hash -- <slug> [<slug> …]
//
// Only the reviewer should copy this into reviewedContentHash, together with status: reviewed,
// reviewedBy and reviewedDate, after reading the current Protocol, Simplified and Sources views.
// It never edits files.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { load as yamlLoad } from "js-yaml";
import { ROOT, loadPrograms } from "./lib/programs.js";
import { contentHash } from "./lib/review.js";

const slugs = process.argv.slice(2);
if (!slugs.length) {
  console.error("Usage: npm run review:hash -- <slug> [<slug> …]");
  process.exit(1);
}
const files = new Map(loadPrograms({ includeBacklog: true, withFile: true }).map((p) => [p.slug, p.file]));
for (const slug of slugs) {
  const file = files.get(slug);
  if (!file) { console.error(`No program with slug "${slug}".`); process.exitCode = 1; continue; }
  const m = readFileSync(join(ROOT, file), "utf8").replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  console.log(`${slug}: reviewedContentHash: "${contentHash(yamlLoad(m[1]), m[2])}"`);
}
