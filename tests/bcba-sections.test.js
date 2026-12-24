// The optional "For the BCBA" section: where it goes, which parts it has, and that it shows in the
// regular protocol (collapsed) but never in the simplified version or the short handout.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { makeFixture, programPath, run, REPO } from "./fixture.js";
import { loadProposals } from "../scripts/lib/proposals.js";
import { BCBA_HEADING, BCBA_PARTS } from "../scripts/lib/programs.js";

const SLUG = "asking-for-help";
const section = (parts = BCBA_PARTS) => `## ${BCBA_HEADING}\n\nMarker intro.\n\n${parts.map((t) => `### ${t}\n\n- Marker ${t}.`).join("\n\n")}\n\n`;
// A copy of the program without the section, so these tests hold before and after it is published.
function bareFixture() {
  const root = makeFixture([SLUG]);
  const f = programPath(root, SLUG);
  writeFileSync(f, readFileSync(f, "utf8").replace(/\n## For the BCBA\n[\s\S]*?(?=\n## Notes for reviewers\n)/, ""));
  return root;
}
function fixtureWith(text, before = "\n## Notes for reviewers\n") {
  const root = bareFixture();
  const f = programPath(root, SLUG);
  writeFileSync(f, readFileSync(f, "utf8").replace(before, () => `\n${text}${before.trimStart()}`));
  return root;
}
const validate = (root) => run(root, "validate.js", ["--offline"]);

test("a program may have a For the BCBA section after the simplified protocol", () => {
  const r = validate(fixtureWith(section()));
  assert.equal(r.code, 0, r.out);
});

test("its parts must be complete and in order, and it must follow the simplified protocol", () => {
  const missing = validate(fixtureWith(section(BCBA_PARTS.slice(1))));
  assert.notEqual(missing.code, 0);
  assert.match(missing.out, /"For the BCBA" must have these ### parts/);
  const early = validate(fixtureWith(section(), "\n## Reinforcement\n"));
  assert.notEqual(early.code, 0);
  assert.match(early.out, /"For the BCBA" must come right after Simplified protocol/);
});

test("it may have only the response definitions, with a matching subtitle on the site", () => {
  const root = fixtureWith(section(["Response definitions"]));
  assert.equal(validate(root).code, 0);
  assert.equal(run(root, "build-site.js", ["--include-drafts", "--out", "site"]).code, 0);
  const page = readFileSync(join(root, `site/programs/${SLUG}.html`), "utf8");
  assert.ok(page.includes("What a correct and an incorrect response look like"));
  assert.ok(!page.includes("Scoring, measurement, goals and a fidelity checklist"));
});

test("the site shows it collapsed in the Protocol tab only, and programs.json carries it", () => {
  const root = fixtureWith(section());
  const r = run(root, "build-site.js", ["--include-drafts", "--out", "site"]);
  assert.equal(r.code, 0, r.out);
  const page = readFileSync(join(root, `site/programs/${SLUG}.html`), "utf8");
  const protocol = page.slice(page.indexOf('id="protocol"'), page.indexOf('id="simplified"'));
  const simplified = page.slice(page.indexOf('id="simplified"'), page.indexOf('id="sources"'));
  assert.match(protocol, /<details class="[^"]*bcba-sections[^"]*" id="s-for-the-bcba">/);
  assert.ok(!/<details class="[^"]*bcba-sections[^>]* open/.test(protocol), "closed at first");
  for (const t of BCBA_PARTS) assert.ok(protocol.includes(`Marker ${t}.`), t);
  assert.ok(!simplified.includes("Marker "), "not in the simplified version or handout");
  assert.match(page, /href="#s-for-the-bcba"/);
  const json = JSON.parse(readFileSync(join(root, "site/programs.json"), "utf8")).programs[0];
  assert.match(json.forBCBA, /### Response definitions/);
});

test("a program without the section has no empty box or link", () => {
  const root = bareFixture();
  assert.equal(run(root, "build-site.js", ["--include-drafts", "--out", "site"]).code, 0);
  assert.ok(!readFileSync(join(root, `site/programs/${SLUG}.html`), "utf8").includes("s-for-the-bcba"));
  assert.ok(!("forBCBA" in JSON.parse(readFileSync(join(root, "site/programs.json"), "utf8")).programs[0]));
});

test("the Asking for Help proposal passes validation once its text is applied", () => {
  const p = loadProposals(REPO).proposals.find((x) => x.id === "asking-for-help-for-the-bcba");
  assert.ok(p, "proposal exists");
  if (p.status === "applied") return;
  const root = makeFixture([SLUG]);
  const f = programPath(root, SLUG);
  const text = readFileSync(f, "utf8");
  assert.equal(text.split(p.original).length, 2);
  writeFileSync(f, text.replace(p.original, () => p.proposed));
  const r = validate(root);
  assert.equal(r.code, 0, r.out);
});
