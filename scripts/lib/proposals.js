// Proposed clinical revisions (proposals/*.yml). See proposals/README.md.
// Read-only: nothing here edits a program, a default or an approval.

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { load as yamlLoad } from "js-yaml";
import { DEFAULTS_FILE, DEFAULT_TOKEN } from "./defaults.js";
import { programFile } from "./approval.js";

export const PROPOSALS_DIR = "proposals";
const STATUSES = ["proposed", "accepted", "accepted-with-changes", "declined", "applied", "withdrawn"];
const KINDS = ["substantive", "presentation"];
const REQUIRED = ["id", "title", "kind", "target", "baseVersion", "original", "proposed", "rationale", "basis", "decisionNeeded", "status"];

export function loadProposals(root) {
  const dir = join(root, PROPOSALS_DIR);
  if (!existsSync(dir)) return { proposals: [], errors: [] };
  const errors = [];
  const seen = new Set();
  const proposals = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".yml")).sort()) {
    let p;
    try {
      p = yamlLoad(readFileSync(join(dir, file), "utf8"));
    } catch (e) {
      errors.push(`proposals/${file}: not valid YAML: ${e.message.split("\n")[0]}`);
      continue;
    }
    for (const k of REQUIRED) if (p?.[k] == null || p[k] === "") errors.push(`proposals/${file}: "${k}" is required`);
    if (p?.kind && !KINDS.includes(p.kind)) errors.push(`proposals/${file}: kind must be ${KINDS.join(" or ")}`);
    if (p?.status && !STATUSES.includes(p.status)) errors.push(`proposals/${file}: status must be one of ${STATUSES.join(", ")}`);
    if (p?.id && seen.has(p.id)) errors.push(`proposals/${file}: id "${p.id}" is used twice`);
    if (p?.id) seen.add(p.id);
    if (p?.id && `${p.id}.yml` !== file) errors.push(`proposals/${file}: file name must be ${p.id}.yml`);
    if (p) proposals.push({ ...p, file, baseVersion: String(p.baseVersion ?? ""), original: String(p.original ?? ""), proposed: String(p.proposed ?? "") });
  }
  return { proposals, errors };
}

/// The approved text a proposal targets: { label, text, version, affected } or { error }.
export function resolveTarget(root, p) {
  const t = p.target || {};
  if (t.default) {
    const data = yamlLoad(readFileSync(join(root, DEFAULTS_FILE), "utf8"));
    const d = (data.defaults || []).find((x) => x.id === t.default);
    if (!d) return { error: `no default "${t.default}" in ${DEFAULTS_FILE}` };
    const token = `{{default:${t.default}}}`;
    const affected = [];
    for (const dom of readdirSync(join(root, "programs"))) {
      const dir = join(root, "programs", dom);
      if (!existsSync(dir) || !dir) continue;
      let names = [];
      try { names = readdirSync(dir); } catch { continue; }
      for (const f of names.filter((x) => x.endsWith(".md"))) {
        const text = readFileSync(join(dir, f), "utf8");
        if (text.includes(token) && /^release: launch$/m.test(text) && /^status: reviewed$/m.test(text)) affected.push(f.replace(/\.md$/, ""));
      }
    }
    return { label: `${DEFAULTS_FILE} → ${t.default}`, text: d.text, version: String(data.approvedContentHash || "unapproved"), affected: affected.sort() };
  }
  if (t.program) {
    const file = programFile(root, t.program);
    if (!file) return { error: `no program "${t.program}"` };
    const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
    const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    const data = yamlLoad(m[1]);
    let section = text;
    if (t.section) {
      const parts = m[2].split(/^(#{2,3} .+?)\s*$/m);
      const i = parts.findIndex((x) => x.replace(/^#+ /, "") === t.section);
      if (i < 0) {
        // A front-matter field such as masteryCriteria or summary.
        if (data[t.section] == null) return { error: `program "${t.program}" has no section or field "${t.section}"` };
        section = Array.isArray(data[t.section]) ? data[t.section].join("\n") : String(data[t.section]);
      } else section = parts[i + 1];
    }
    return { label: `${t.program}${t.section ? ` → ${t.section}` : ""} (version ${data.version}, ${data.status})`, text: section, version: String(data.version), affected: [t.program] };
  }
  return { error: "target needs a default or a program" };
}

/// { target, affected, errors, warnings }
export function checkProposal(root, p) {
  const errors = [];
  const warnings = [];
  const target = resolveTarget(root, p);
  if (target.error) return { target: { label: "?" }, affected: [], errors: [target.error], warnings };
  const count = target.text.split(p.original).length - 1;
  if (["proposed", "accepted", "accepted-with-changes"].includes(p.status)) {
    if (count === 0) errors.push(`the original excerpt is no longer in ${target.label}. Update the proposal against the current approved text.`);
    if (count > 1) errors.push(`the original excerpt appears ${count} times in ${target.label}; quote more text so it is unique.`);
    if (target.version !== p.baseVersion) warnings.push(`based on ${p.baseVersion}, but ${target.label} is now ${target.version}. Re-check the proposal.`);
  }
  if (p.original === p.proposed) errors.push("proposed text is the same as the original");
  DEFAULT_TOKEN.lastIndex = 0;
  return { target, affected: target.affected || [], errors, warnings };
}

/// Word-level diff: [["=", text] | ["-", text] | ["+", text]].
export function wordDiff(a, b) {
  const x = a.split(/(\s+)/), y = b.split(/(\s+)/);
  const n = x.length, m = y.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [];
  const push = (op, t) => (out.length && out[out.length - 1][0] === op ? (out[out.length - 1][1] += t) : out.push([op, t]));
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) { push("=", x[i]); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) push("-", x[i++]);
    else push("+", y[j++]);
  }
  while (i < n) push("-", x[i++]);
  while (j < m) push("+", y[j++]);
  return out;
}
