#!/usr/bin/env node
// Prints every launch program with its review status and how many ⚑ and [PLACEHOLDER] markers
// are still open, so the reviewer can see what is left before release.
//
//   npm run review:status              table of launch programs
//   npm run review:status -- --json    the same as JSON
//   npm run review:status -- --all     include backlog programs
//
// Counts cover the whole file (front matter, protocol, simplified protocol and Notes for
// reviewers), which is what `npm run approve` checks. Read-only: it changes no files.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { load as yamlLoad } from "js-yaml";
import { ROOT } from "./lib/programs.js";

const args = process.argv.slice(2);
const AS_JSON = args.includes("--json");
const ALL = args.includes("--all");

function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith(".md")) out.push(p);
  }
  return out;
}

const count = (text, re) => (text.match(re) || []).length;
const rows = [];
for (const file of walk(join(ROOT, "programs"))) {
  const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) continue;
  const data = yamlLoad(m[1]);
  if (!ALL && data.release !== "launch") continue;
  rows.push({
    slug: data.slug,
    domain: data.domain,
    release: data.release,
    status: data.status,
    version: String(data.version),
    flags: count(text, /⚑/g),
    placeholders: count(text, /\[PLACEHOLDER/g),
    unconfirmed: count(m[1], /:\s*"?unconfirmed"?\s*$/gm),
    file: relative(ROOT, file),
  });
}

if (AS_JSON) {
  console.log(JSON.stringify(rows, null, 2));
} else {
  const head = ["Program", "Status", "Version", "⚑", "[PLACEHOLDER]", "Unconfirmed"];
  const body = rows.map((r) => [r.slug + (ALL ? ` (${r.release})` : ""), r.status, r.version, String(r.flags), String(r.placeholders), String(r.unconfirmed)]);
  const widths = head.map((h, i) => Math.max(h.length, ...body.map((b) => b[i].length)));
  const line = (cells) => cells.map((c, i) => (i === 0 ? c.padEnd(widths[i]) : c.padStart(widths[i]))).join("  ");
  console.log(line(head));
  console.log(widths.map((w) => "-".repeat(w)).join("  "));
  for (const b of body) console.log(line(b));
  const total = (k) => rows.reduce((n, r) => n + r[k], 0);
  const reviewed = rows.filter((r) => r.status === "reviewed").length;
  console.log(`\n${rows.length} program(s): ${reviewed} reviewed, ${rows.length - reviewed} draft. ` +
    `Open: ${total("flags")} ⚑, ${total("placeholders")} [PLACEHOLDER], ${total("unconfirmed")} unconfirmed evidence field(s).`);
}
