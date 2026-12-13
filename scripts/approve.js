#!/usr/bin/env node
// Marks one program as reviewed by a BCBA reviewer listed in reviewers.yml.
//
//   npm run approve -- <slug>                      (one reviewer in reviewers.yml)
//   npm run approve -- <slug> --reviewer <id>      (required when there is more than one)
//
// Run it only after reading the program's current Protocol, Simplified and Sources views.
// It refuses when the program still has any ⚑, [PLACEHOLDER] or [REVIEW] marker (anywhere in the
// file, reviewer notes included), when it uses a library-wide clinical default while the defaults
// file is not approved, or when validation fails. Otherwise it sets
//   status: reviewed
//   reviewedBy: "<Name>, <Credential>"
//   reviewedDate: <today, YYYY-MM-DD>
//   reviewedContentHash: <fingerprint of the approved content>
// and leaves every other line of the file as it is. It changes files only: commit separately.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { load as yamlLoad } from "js-yaml";
import { ROOT } from "./lib/programs.js";
import { contentHash } from "./lib/review.js";
import { pickReviewer, today, setHeaderField, programFile, usesDefaults, defaultsStatus } from "./lib/approval.js";

const args = process.argv.slice(2);
const ri = args.indexOf("--reviewer");
const reviewerId = ri >= 0 ? args[ri + 1] : null;
const slug = args.filter((a, i) => !a.startsWith("--") && (ri < 0 || i !== ri + 1))[0];
const die = (msg) => { console.error(msg); process.exit(1); };
if (!slug) die("Usage: npm run approve -- <slug> [--reviewer <id>]");

const reviewer = pickReviewer(ROOT, reviewerId, die);
const file = programFile(ROOT, slug) || die(`No program with slug "${slug}".`);
const original = readFileSync(file, "utf8");
const m = original.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) || die(`${slug}: missing front matter.`);

const problems = [];
for (const [marker, label] of [["⚑", "⚑"], ["[PLACEHOLDER", "[PLACEHOLDER]"], ["[REVIEW", "[REVIEW]"]]) {
  const n = original.split(marker).length - 1;
  if (n) problems.push(`${n} ${label} marker(s) left`);
}
const unconfirmed = (data0) => (data0.sources || []).filter((s) => ["participants", "ages", "population", "design"].some((k) => s[k] === "unconfirmed")).length;
const n0 = unconfirmed(yamlLoad(m[1]));
if (n0) problems.push(`${n0} source(s) with evidence details still "unconfirmed"`);
if (usesDefaults(original)) {
  const d = defaultsStatus(ROOT);
  if (!d.approved) problems.push(`it uses library-wide clinical defaults, and ${d.file} is not approved yet (run npm run approve:defaults first)`);
}
if (problems.length) die(`Not approved: ${slug} has ${problems.join("; ")}.`);

let header = m[1];
const data = yamlLoad(header);
const date = today();
header = setHeaderField(header, "status", "reviewed");
header = setHeaderField(header, "reviewedBy", JSON.stringify(`${reviewer.name}, ${reviewer.credential}`));
header = setHeaderField(header, "reviewedDate", date);
header = setHeaderField(header, "reviewedContentHash", JSON.stringify(contentHash(data, m[2])), "reviewedDate");
writeFileSync(file, `---\n${header}\n---\n${m[2]}`);

const v = spawnSync(process.execPath, [join(ROOT, "scripts/validate.js"), "--offline"], { cwd: ROOT, encoding: "utf8" });
if (v.status !== 0) {
  writeFileSync(file, original);
  die(`Not approved: validation failed, so ${slug} was left unchanged.\n${(v.stdout || "") + (v.stderr || "")}`);
}
console.log(`Approved ${slug}: reviewed by ${reviewer.name}, ${reviewer.credential} on ${date}. File changed; commit it separately.`);
