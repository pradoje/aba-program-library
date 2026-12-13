// Clinical defaults (clinical-defaults.yml): token substitution, unknown tokens, pending
// highlighting in previews, and plain wording in programs.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { makeFixture, programPath, markSyntheticReviewed, run, REPO } from "./fixture.js";
import { loadDefaults, substitute, PENDING_OPEN } from "../scripts/lib/defaults.js";

const defaults = loadDefaults(REPO);

test("the real defaults file is valid, unapproved, and carries no ⚑ in its text", () => {
  assert.deepEqual(defaults.errors, []);
  assert.equal(defaults.approved, false);
  assert.match(readFileSync(join(REPO, "clinical-defaults.yml"), "utf8"), /^approvedBy: pending$/m);
  for (const d of defaults.byId.values()) assert.doesNotMatch(d.text, /⚑|\[PLACEHOLDER|\{\{default:/, d.id);
});

test("substitute keeps list markers outside the pending highlight", () => {
  const out = substitute("{{default:assent-core}}\n- Skill line.", defaults, { markPending: true });
  const lines = out.split("\n");
  assert.ok(lines.every((l) => l.startsWith("- ")), "still a Markdown list");
  assert.ok(lines[0].startsWith(`- ${PENDING_OPEN}`));
  assert.equal(lines.at(-1), "- Skill line.");
  assert.doesNotMatch(substitute("- {{default:maintenance-probes}}", defaults), /\[\[/);
});

test("an unknown token fails validation", () => {
  const root = makeFixture(["greetings"]);
  const f = programPath(root, "greetings");
  writeFileSync(f, readFileSync(f, "utf8").replace("## Generalization\n\n", "## Generalization\n\n- {{default:no-such-default}}\n"));
  const r = run(root, "validate.js", ["--offline"]);
  assert.notEqual(r.code, 0);
  assert.match(r.out, /unknown clinical default token\(s\): \{\{default:no-such-default\}\}/);
});

test("a reviewed program cannot use unapproved defaults", () => {
  const root = makeFixture(["greetings"]);
  markSyntheticReviewed(root, "greetings"); // also approves the fixture's defaults
  assert.equal(run(root, "validate.js", ["--offline"]).code, 0);
  const f = join(root, "clinical-defaults.yml");
  writeFileSync(f, readFileSync(f, "utf8").replace(/^status: approved$/m, "status: unapproved"));
  const r = run(root, "validate.js", ["--offline"]);
  assert.notEqual(r.code, 0);
  assert.match(r.out, /uses clinical defaults .* not approved/);
});

test("changing a default after approval fails validation", () => {
  const root = makeFixture(["greetings"]);
  markSyntheticReviewed(root, "greetings");
  const f = join(root, "clinical-defaults.yml");
  writeFileSync(f, readFileSync(f, "utf8").replace("Maintenance probes after mastery", "Maintenance checks after mastery"));
  const r = run(root, "validate.js", ["--offline"]);
  assert.notEqual(r.code, 0);
  assert.match(r.out, /changed after they were approved/);
});

test("preview highlights pending defaults; programs.json and the app's index get plain wording", () => {
  const root = makeFixture(["greetings"]);
  assert.equal(run(root, "build-site.js", ["--include-drafts", "--out", "site"]).code, 0);
  const page = readFileSync(join(root, "site/programs/greetings.html"), "utf8");
  assert.match(page, /<mark class="default-pending"[^>]*>Watch for signs the learner does not want to go on/);
  assert.doesNotMatch(page, /\{\{default:|\[\[\/?default-pending\]\]/);
  const json = JSON.parse(readFileSync(join(root, "site/programs.json"), "utf8")).programs[0];
  assert.match(json.assentAndStopping, /^- Watch for signs the learner/);
  assert.doesNotMatch(JSON.stringify(json), /\{\{default:|default-pending/);
  assert.deepEqual(json.pendingDefaults, ["assent-core", "maintenance-probes", "stop-core-simplified"]);
  assert.equal(run(root, "build-index.js", ["--include-drafts", "--out", "index.json"]).code, 0);
  const app = readFileSync(join(root, "index.json"), "utf8");
  assert.doesNotMatch(app, /\{\{default:|default-pending\]\]/);
});

test("once approved, defaults render without the pending highlight", () => {
  const root = makeFixture(["greetings"]);
  markSyntheticReviewed(root, "greetings");
  assert.equal(run(root, "build-site.js", ["--out", "site"]).code, 0);
  const page = readFileSync(join(root, "site/programs/greetings.html"), "utf8");
  assert.match(page, /Watch for signs the learner does not want to go on/);
  assert.doesNotMatch(page, /class="default-pending"/);
  assert.equal(JSON.parse(readFileSync(join(root, "site/programs.json"), "utf8")).programs[0].pendingDefaults, undefined);
});
