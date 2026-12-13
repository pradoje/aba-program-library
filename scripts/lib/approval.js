// Helpers for npm run approve and npm run approve:defaults. They edit single header lines in
// place, so nothing else in a file is reflowed.

import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { load as yamlLoad } from "js-yaml";
import { loadReviewers } from "./reviewers.js";
import { DEFAULTS_FILE, DEFAULT_TOKEN, defaultsContentHash } from "./defaults.js";

/// The reviewer to record: the one named by --reviewer, or the only one in reviewers.yml.
export function pickReviewer(root, id, die) {
  const { reviewers, errors } = loadReviewers(root);
  if (errors.length) die(`reviewers.yml has problems:\n  ${errors.join("\n  ")}`);
  if (id) return reviewers.find((r) => r.id === id) || die(`No reviewer with id "${id}" in reviewers.yml.`);
  if (reviewers.length === 1) return reviewers[0];
  return die(`reviewers.yml lists ${reviewers.length} reviewers. Name one with --reviewer <id> (${reviewers.map((r) => r.id).join(", ")}).`);
}

/// Today's date on this computer, YYYY-MM-DD.
export function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/// Sets a top-level `key: value` line in a YAML header. Adds it after `after` (or at the end)
/// when it is missing.
export function setHeaderField(header, key, value, after) {
  const re = new RegExp(`^${key}:.*$`, "m");
  if (re.test(header)) return header.replace(re, `${key}: ${value}`);
  if (after) {
    const a = new RegExp(`^${after}:.*$`, "m");
    if (a.test(header)) return header.replace(a, (line) => `${line}\n${key}: ${value}`);
  }
  return `${header}\n${key}: ${value}`;
}

export function programFile(root, slug) {
  for (const d of readdirSync(join(root, "programs"))) {
    const f = join(root, "programs", d, `${slug}.md`);
    if (existsSync(f)) return f;
  }
  return null;
}

export const usesDefaults = (text) => new RegExp(DEFAULT_TOKEN.source).test(text);

/// Whether the clinical defaults file is approved for its current content.
export function defaultsStatus(root) {
  const file = join(root, DEFAULTS_FILE);
  if (!existsSync(file)) return { file: DEFAULTS_FILE, approved: false };
  const data = yamlLoad(readFileSync(file, "utf8"));
  return {
    file: DEFAULTS_FILE,
    approved: data?.status === "approved" && data?.approvedContentHash === defaultsContentHash(data),
  };
}
