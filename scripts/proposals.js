#!/usr/bin/env node
// Proposed clinical revisions (proposals/*.yml): check them against the approved text, and build
// a local review packet. Never changes a program, a default or an approval, and never writes into
// the website build.
//
//   npm run proposals:check            every proposal's excerpt still matches exactly once
//   npm run proposals:packet           dist/review-packet/index.html (local review only)
//   node scripts/proposals.js --packet --out <dir>

import { writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { load as yamlLoad } from "js-yaml";
import { ROOT } from "./lib/programs.js";
import { loadProposals, resolveTarget, checkProposal, wordDiff } from "./lib/proposals.js";

const args = process.argv.slice(2);
const PACKET = args.includes("--packet");
const outIndex = args.indexOf("--out");
const OUT = outIndex >= 0 ? resolve(args[outIndex + 1]) : join(ROOT, "dist/review-packet");

const { proposals, errors } = loadProposals(ROOT);
const results = proposals.map((p) => ({ p, ...checkProposal(ROOT, p) }));
for (const r of results) for (const e of r.errors) errors.push(`proposals/${r.p.file}: ${e}`);
const warnings = results.flatMap((r) => r.warnings.map((w) => `proposals/${r.p.file}: ${w}`));

for (const w of warnings) console.warn(`  ! ${w}`);
if (errors.length) {
  console.error(`${errors.length} problem(s) in proposals:`);
  for (const e of errors) console.error(`  ✗ ${e}`);
  process.exit(1);
}
console.log(`Checked ${proposals.length} proposal(s): every excerpt matches the approved text exactly once.`);

if (PACKET) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "index.html"), packetHTML(results));
  console.log(`Review packet: ${join(OUT, "index.html")} (local only; not part of the website build)`);
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function packetHTML(results) {
  const byStatus = (s) => results.filter((r) => r.p.status === s).length;
  const items = results
    .map(({ p, target, affected }) => {
      const diff = wordDiff(p.original, p.proposed)
        .map(([op, t]) => (op === "=" ? esc(t) : op === "-" ? `<del>${esc(t)}</del>` : `<ins>${esc(t)}</ins>`))
        .join("");
      return `<article class="proposal" id="${esc(p.id)}">
<h2>${esc(p.title)}</h2>
<p class="meta"><span class="tag ${p.kind === "substantive" ? "sub" : "pres"}">${esc(p.kind)}</span> <span class="tag">${esc(p.status)}</span> · ${esc(target.label)} · base ${esc(p.baseVersion)}</p>
${affected.length ? `<p><strong>Affects ${affected.length} published program${affected.length === 1 ? "" : "s"}:</strong> ${affected.map(esc).join(", ")}</p>` : ""}
<div class="cols"><div><h3>Approved text now</h3><p class="box">${esc(p.original)}</p></div><div><h3>Proposed</h3><p class="box">${esc(p.proposed)}</p></div></div>
<h3>Changes</h3><p class="box diff">${diff}</p>
<h3>Why</h3><p>${esc(p.rationale)}</p>
<h3>Basis</h3><p>${esc(p.basis)}</p>
<h3>Decision needed</h3><p class="decision">${esc(p.decisionNeeded)}</p>
${p.flags?.length ? `<h3>Look at these one by one</h3><ul>${p.flags.map((f) => `<li><strong>${esc(f.program)}:</strong> ${esc(f.question)}</li>`).join("")}</ul>` : ""}
<p class="record">Reviewer decision: ☐ Accept ☐ Accept with changes ☐ Decline &nbsp; Initials ______ Date ______</p>
</article>`;
    })
    .join("\n");
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Review packet · proposed clinical revisions</title>
<style>
body{font:16px/1.5 -apple-system,system-ui,sans-serif;max-width:960px;margin:0 auto;padding:24px;color:#1c1c1e}
.banner{background:#fff4e5;border:1px solid #f0b46b;padding:12px 16px;border-radius:10px}
.proposal{border-top:2px solid #ddd;margin-top:32px;padding-top:8px;break-inside:avoid-page}
.meta{color:#555}.tag{display:inline-block;border:1px solid #999;border-radius:6px;padding:0 6px;font-size:13px}
.tag.sub{border-color:#b3261e;color:#b3261e}.cols{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.box{background:#f6f6f8;border-radius:8px;padding:10px 12px;margin:0}del{background:#fde2e1;color:#8a1c14}ins{background:#dcf5e3;color:#0b5d2a;text-decoration:none}
.decision{font-weight:600}.record{margin-top:16px;border:1px dashed #999;padding:8px}
@media (max-width:640px){.cols{grid-template-columns:1fr}}
@media print{body{padding:0}.banner{border-color:#000}}
</style></head><body>
<h1>Proposed clinical revisions</h1>
<p class="banner"><strong>Not published, not approved.</strong> This packet lists proposed replacements for approved text. The live site still shows the approved text. Nothing here takes effect until the reviewing BCBA decides and a new version is approved with the normal approval scripts.</p>
<p>${results.length} proposal(s): ${byStatus("proposed")} awaiting a decision. Generated ${new Date().toISOString().slice(0, 10)} by <code>npm run proposals:packet</code>.</p>
${items}
</body></html>
`;
}
