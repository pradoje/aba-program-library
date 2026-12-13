#!/usr/bin/env node
// Approves the library-wide clinical defaults (clinical-defaults.yml).
//
//   npm run approve:defaults                       (one reviewer in reviewers.yml)
//   npm run approve:defaults -- --reviewer <id>    (required when there is more than one)
//
// Run it only after reading every default in the file. It sets status: approved, approvedBy
// ("Name, Credential"), approvedDate (today) and approvedContentHash, and leaves the rest of the
// file as it is. If a default's wording changes later, validation fails until it is approved again.
// It changes the file only: commit separately.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { load as yamlLoad } from "js-yaml";
import { ROOT } from "./lib/programs.js";
import { DEFAULTS_FILE, defaultsContentHash } from "./lib/defaults.js";
import { pickReviewer, today, setHeaderField } from "./lib/approval.js";

const args = process.argv.slice(2);
const ri = args.indexOf("--reviewer");
const die = (msg) => { console.error(msg); process.exit(1); };
const reviewer = pickReviewer(ROOT, ri >= 0 ? args[ri + 1] : null, die);

const file = join(ROOT, DEFAULTS_FILE);
if (!existsSync(file)) die(`${DEFAULTS_FILE} not found.`);
const text = readFileSync(file, "utf8");
const data = yamlLoad(text);
const markers = ["⚑", "[PLACEHOLDER", "[REVIEW"].filter((m) => JSON.stringify(data.defaults || []).includes(m));
if (markers.length) die(`Not approved: ${DEFAULTS_FILE} still has ${markers.join(", ")} in a default.`);

let out = text;
const date = today();
out = setHeaderField(out, "status", "approved");
out = setHeaderField(out, "approvedBy", JSON.stringify(`${reviewer.name}, ${reviewer.credential}`));
out = setHeaderField(out, "approvedDate", date);
out = setHeaderField(out, "approvedContentHash", JSON.stringify(defaultsContentHash(data)), "approvedDate");
writeFileSync(file, out);
console.log(`Approved ${DEFAULTS_FILE}: ${reviewer.name}, ${reviewer.credential} on ${date}. File changed; commit it separately.`);
