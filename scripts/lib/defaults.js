// Library-wide clinical defaults (clinical-defaults.yml at the repo root).
//
// Decisions that recur across many programs (mastery criteria, maintenance probes, when to give a
// reinforcer, how often to review data, the shared core of "Assent and stopping") are written
// once in the defaults file. A program refers to one with a token on its own:
//
//   {{default:<id>}}
//
// loadPrograms() replaces each token with the default's text at build time, so the website,
// programs.json, the app and PDFs all show the full wording; the Swift code never sees a token.
// The defaults file carries its own approval (status, approvedBy, approvedDate,
// approvedContentHash), filled only by npm run approve:defaults.

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { load as yamlLoad } from "js-yaml";

export const DEFAULTS_FILE = "clinical-defaults.yml";
export const DEFAULT_TOKEN = /\{\{default:([a-z0-9]+(?:-[a-z0-9]+)*)\}\}/g;
// Wraps default text in previews while the defaults file is not approved, so it is highlighted
// like a placeholder. Never appears in a default (reviewed-only) build, because nothing that uses
// an unapproved default can be approved.
export const PENDING_OPEN = "[[default-pending]]";
export const PENDING_CLOSE = "[[/default-pending]]";

/// Fingerprint of the defaults' wording. Changes whenever any default's text changes.
export function defaultsContentHash(data) {
  const list = (data?.defaults || []).map((d) => ({ id: d.id, text: d.text }));
  return createHash("sha256").update(JSON.stringify(list)).digest("hex").slice(0, 16);
}

/// { file, data, approved, byId, errors }
export function loadDefaults(root) {
  const file = join(root, DEFAULTS_FILE);
  if (!existsSync(file)) return { file: DEFAULTS_FILE, data: null, approved: false, byId: new Map(), errors: [] };
  let data;
  try {
    data = yamlLoad(readFileSync(file, "utf8"));
  } catch (e) {
    return { file: DEFAULTS_FILE, data: null, approved: false, byId: new Map(), errors: [`${DEFAULTS_FILE} is not valid YAML: ${e.message.split("\n")[0]}`] };
  }
  const errors = [];
  const byId = new Map();
  if (!["approved", "unapproved"].includes(data?.status)) errors.push(`${DEFAULTS_FILE}: status must be "unapproved" or "approved"`);
  for (const [i, d] of (data?.defaults || []).entries()) {
    if (!d?.id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.id)) errors.push(`${DEFAULTS_FILE}: default ${i + 1} needs a lowercase-with-hyphens id`);
    else if (byId.has(d.id)) errors.push(`${DEFAULTS_FILE}: id "${d.id}" is used twice`);
    if (typeof d?.text !== "string" || !d.text.trim()) errors.push(`${DEFAULTS_FILE}: default "${d?.id}" needs text`);
    if (typeof d?.text === "string" && DEFAULT_TOKEN.test(d.text)) errors.push(`${DEFAULTS_FILE}: default "${d.id}" cannot contain another token`);
    DEFAULT_TOKEN.lastIndex = 0;
    if (d?.id) byId.set(d.id, d);
  }
  const approved = data?.status === "approved" && data?.approvedContentHash === defaultsContentHash(data);
  if (data?.status === "approved" && !approved) {
    errors.push(`${DEFAULTS_FILE}: the defaults changed after they were approved. Set status: unapproved, approvedBy: pending, approvedDate: pending, and ask a reviewer to run npm run approve:defaults.`);
  }
  return { file: DEFAULTS_FILE, data, approved, byId, errors };
}

/// Token ids used in a piece of text.
export const tokensIn = (text) => [...String(text).matchAll(DEFAULT_TOKEN)].map((m) => m[1]);

/// Replaces every token with its default's text. While the defaults are unapproved and
/// `markPending` is set, the text is wrapped so previews can highlight it.
export function substitute(text, defaults, { markPending = false } = {}) {
  if (typeof text !== "string") return text;
  return text.replace(DEFAULT_TOKEN, (token, id) => {
    const d = defaults.byId.get(id);
    if (!d) return token; // validate.js reports unknown tokens
    const t = d.text.trim();
    if (!markPending || defaults.approved) return t;
    // Wrap each line's text, leaving list markers outside so Markdown lists still parse.
    return t
      .split("\n")
      .map((line) => line.replace(/^(\s*(?:[-*]|\d+[.)])\s+)?(.*\S.*)$/, (m, lead = "", body) => `${lead}${PENDING_OPEN}${body}${PENDING_CLOSE}`))
      .join("\n");
  });
}

/// Removes preview markers (for programs.json, which the app reads).
export const stripPending = (text) =>
  typeof text === "string" ? text.split(PENDING_OPEN).join("").split(PENDING_CLOSE).join("") : text;
