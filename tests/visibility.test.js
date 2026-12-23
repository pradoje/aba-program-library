// Which programs each build publishes (scripts/lib/programs.js loadPrograms), and that the
// website, programs.json and the app's bundle agree. "Reviewed" programs here are synthetic
// fixtures in a temp folder, never real approvals.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { makeFixture, markSyntheticReviewed, readProgram, writeProgram, setRelease, run, REPO } from "./fixture.js";

const slugsIn = (root, dir) => readdirSync(join(root, dir, "programs")).map((f) => f.replace(/\.html$/, "")).sort();
const jsonSlugs = (file) => JSON.parse(readFileSync(file, "utf8")).programs.map((p) => p.slug).sort();

function setup() {
  // greetings: launch + reviewed; sharing: launch draft; handwashing: backlog + reviewed; matching: backlog draft.
  const root = makeFixture(["greetings", "sharing", "handwashing", "matching"]);
  markSyntheticReviewed(root, "greetings");
  markSyntheticReviewed(root, "handwashing");
  setRelease(root, "handwashing", "backlog");
  setRelease(root, "matching", "backlog");
  return root;
}

test("default build: launch AND reviewed only, on the site and in programs.json", () => {
  const root = setup();
  assert.equal(run(root, "build-site.js", ["--out", "site"]).code, 0);
  assert.deepEqual(slugsIn(root, "site"), ["greetings"]);
  assert.deepEqual(jsonSlugs(join(root, "site/programs.json")), ["greetings"]);
  assert.equal(run(root, "build-index.js", ["--out", "index.json"]).code, 0);
  assert.deepEqual(jsonSlugs(join(root, "index.json")), ["greetings"]);
});

test("--include-drafts: launch programs in any status, never backlog", () => {
  const root = setup();
  assert.equal(run(root, "build-site.js", ["--include-drafts", "--out", "site"]).code, 0);
  assert.deepEqual(slugsIn(root, "site"), ["greetings", "sharing"]);
  const index = readFileSync(join(root, "site/index.html"), "utf8");
  // Search knows unpublished programs by title only (to say "in development"): no card, link or slug.
  const [, data] = index.match(/<script type="application\/json" id="search-data">([\s\S]*?)<\/script>/);
  assert.doesNotMatch(index.replace(data, ""), /handwashing|data-slug="matching"/);
  const search = JSON.parse(data);
  assert.deepEqual(search.programs.map((p) => p.slug).sort(), ["greetings", "sharing"]);
  for (const t of search.terms) assert.ok(![...t.programs, ...t.related].some((s) => s === "handwashing" || s === "matching"));
  assert.ok(search.terms.some((t) => t.development.includes("Matching (Identical, then Similar Items)")));
  assert.match(index, /2 programs/);
  const browse = readFileSync(join(root, "site/browse.html"), "utf8");
  assert.doesNotMatch(browse, /programs\/handwashing\.html|programs\/matching\.html/);
  assert.equal(run(root, "build-index.js", ["--include-drafts", "--out", "index.json"]).code, 0);
  assert.deepEqual(jsonSlugs(join(root, "index.json")), ["greetings", "sharing"]);
});

test("--include-backlog: every program", () => {
  const root = setup();
  assert.equal(run(root, "build-site.js", ["--include-backlog", "--out", "site"]).code, 0);
  assert.deepEqual(slugsIn(root, "site"), ["greetings", "handwashing", "matching", "sharing"]);
});

test("backlog programs are still validated", () => {
  const root = setup();
  const { data, body } = readProgram(root, "matching");
  delete data.summary;
  writeProgram(root, "matching", data, body);
  const r = run(root, "validate.js", ["--offline"]);
  assert.notEqual(r.code, 0);
  assert.match(r.out, /matching\.md/);
});

test("release is required and must be launch or backlog", () => {
  const root = setup();
  const { data, body } = readProgram(root, "sharing");
  data.release = "soon";
  writeProgram(root, "sharing", data, body);
  assert.match(run(root, "validate.js", ["--offline"]).out, /release/);
  delete data.release;
  writeProgram(root, "sharing", data, body);
  assert.match(run(root, "validate.js", ["--offline"]).out, /release/);
});

test("a link to an unpublished program renders as plain text, labeled in development", () => {
  const root = setup();
  const { data, body } = readProgram(root, "sharing");
  writeProgram(root, "sharing", data, body.replace("## Goal\n\n", "## Goal\n\nSee [Handwashing](handwashing.html) and [Greetings](greetings.html). "));
  assert.equal(run(root, "build-site.js", ["--include-drafts", "--out", "site"]).code, 0);
  const page = readFileSync(join(root, "site/programs/sharing.html"), "utf8");
  assert.match(page, /See Handwashing <span class="in-development">\[in development\]<\/span> and <a href="greetings\.html">Greetings<\/a>/);
  const json = JSON.parse(readFileSync(join(root, "site/programs.json"), "utf8"));
  assert.match(json.programs.find((p) => p.slug === "sharing").goal, /See Handwashing \[in development\] and \[Greetings\]\(greetings\.html\)/);
});

test("the default build with nothing reviewed shows the empty state", () => {
  const root = makeFixture(["sharing"]);
  assert.equal(run(root, "build-site.js", ["--out", "site"]).code, 0);
  assert.equal(slugsIn(root, "site").length, 0);
  for (const f of ["index.html", "browse.html"]) {
    assert.match(readFileSync(join(root, "site", f), "utf8"), /No programs published yet/);
  }
  assert.ok(existsSync(join(root, "site/programs.json")));
});

test("CI, deploys and npm scripts never build the backlog", () => {
  const files = [
    "package.json", "vercel.json",
    ...readdirSync(join(REPO, ".github/workflows")).map((f) => `.github/workflows/${f}`),
  ];
  for (const f of files) assert.doesNotMatch(readFileSync(join(REPO, f), "utf8"), /--include-backlog/, f);
});
