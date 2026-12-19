// Proposed clinical revisions stay proposals: they must quote the approved text exactly, and no
// build output (site, programs.json) may contain proposed wording before it is approved.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, writeFileSync, cpSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { makeFixture, run, REPO } from "./fixture.js";
import { loadProposals, checkProposal, wordDiff } from "../scripts/lib/proposals.js";

test("every real proposal quotes the current approved text exactly once", () => {
  const { proposals, errors } = loadProposals(REPO);
  assert.deepEqual(errors, []);
  for (const p of proposals) assert.deepEqual(checkProposal(REPO, p).errors, [], p.id);
});

function allText(dir) {
  let out = "";
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out += allText(p);
    else if (/\.(html|json|txt|xml)$/.test(f)) out += readFileSync(p, "utf8");
  }
  return out;
}

test("no build output contains proposed wording", () => {
  // Every program a proposal targets, plus one that only uses the shared defaults.
  const targets = loadProposals(REPO).proposals.map((p) => p.target.program).filter(Boolean);
  const root = makeFixture([...new Set(["greetings", ...targets])]);
  cpSync(join(REPO, "proposals"), join(root, "proposals"), { recursive: true });
  assert.equal(run(root, "build-site.js", ["--include-drafts", "--out", "site"]).code, 0);
  assert.equal(run(root, "build-index.js", ["--include-drafts", "--out", "site/index-copy.json"]).code, 0);
  const text = allText(join(root, "site"));
  for (const p of loadProposals(REPO).proposals.filter((p) => p.status !== "applied")) {
    // The longest run of new words in the proposal must not appear anywhere in the build.
    const added = wordDiff(p.original, p.proposed).filter(([op]) => op === "+").map(([, t]) => t.trim()).sort((a, b) => b.length - a.length)[0];
    assert.ok(added && added.length > 12, p.id);
    assert.ok(!text.includes(added), `${p.id} leaked into the site: "${added}"`);
  }
});

test("a proposal whose excerpt no longer matches is refused", () => {
  const root = makeFixture(["greetings"]);
  mkdirSync(join(root, "proposals"), { recursive: true });
  writeFileSync(join(root, "proposals/synthetic-default.yml"), [
    "id: synthetic-default", "title: Synthetic", "kind: presentation", "target:", "  default: assent-core",
    "baseVersion: unapproved", 'original: "Tell the BCBA the same day"', 'proposed: "Tell the BCBA today"',
    "rationale: test", "basis: test", "decisionNeeded: test", "status: proposed", ""].join("\n"));
  const f = join(root, "clinical-defaults.yml");
  writeFileSync(f, readFileSync(f, "utf8").replace("Tell the BCBA the same day", "Tell the BCBA soon"));
  const r = run(root, "proposals.js");
  assert.notEqual(r.code, 0);
  assert.match(r.out, /no longer in clinical-defaults\.yml/);
});

test("word diff marks removed and added words", () => {
  const d = wordDiff("end the session calmly", "end this activity calmly");
  const del = d.filter(([op]) => op === "-").map(([, t]) => t).join(" ");
  const ins = d.filter(([op]) => op === "+").map(([, t]) => t).join(" ");
  assert.match(del, /the/); assert.match(del, /session/);
  assert.match(ins, /this/); assert.match(ins, /activity/);
  assert.equal(d.filter(([op]) => op !== "+").map(([, t]) => t).join(""), "end the session calmly");
});
