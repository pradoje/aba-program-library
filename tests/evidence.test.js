// Evidence details per source: required for launch programs, shown on the site and summed on
// the card line, with a study-design filter. No grade or score anywhere.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { makeFixture, readProgram, writeProgram, programPath, run } from "./fixture.js";
import { evidenceSummary } from "../scripts/lib/evidence.js";

const src = (design, participants, role = "Primary study") => ({ role, design, participants });

test("card line separates primary studies, reviews and guidance; only primary participants are added", () => {
  assert.equal(evidenceSummary({ sources: [src("single-case experimental design", 3), src("single-case experimental design", 2), src("randomized controlled trial", 39), src("other", "not applicable", "Guideline")] }),
    "3 primary studies (2 single-case, 1 randomized trial; 44 participants) · 1 guidance source");
  assert.equal(evidenceSummary({ sources: [src("single-case experimental design", 3), src("single-case experimental design", "unconfirmed")] }),
    "2 single-case studies (at least 3 participants)");
  assert.equal(evidenceSummary({ sources: [{ role: "Primary study" }, { role: "Review" }] }), "2 studies cited");
  // Asking for a Break or Saying No, as reviewed on 2026-12-19: 2 primary studies with 5
  // participants, 1 systematic review and 2 guidance sources. The review's own counts stay in its entry.
  assert.equal(evidenceSummary({ sources: [src("single-case experimental design", 2), src("single-case experimental design", 3),
    src("systematic review or meta-analysis", "not applicable", "Review"), src("other", "not applicable", "Guideline"), src("other", "not applicable", "Guideline")] }),
    "2 single-case studies (5 participants) · 1 systematic review · 2 guidance sources");
  // A narrative review is a review even when its role says Primary study.
  assert.equal(evidenceSummary({ sources: [src("narrative review", "not applicable")] }), "No primary studies · 1 narrative review");
});

test("launch programs need design, participants, ages and population on every source; backlog does not", () => {
  const root = makeFixture(["greetings"]);
  const { data, body } = readProgram(root, "greetings");
  delete data.sources[0].design;
  writeProgram(root, "greetings", data, body);
  const r = run(root, "validate.js", ["--offline"]);
  assert.notEqual(r.code, 0);
  assert.match(r.out, /design/);
  data.release = "backlog";
  writeProgram(root, "greetings", data, body);
  assert.equal(run(root, "validate.js", ["--offline"]).code, 0);
  data.sources[0].design = "strong evidence";
  writeProgram(root, "greetings", data, body);
  assert.notEqual(run(root, "validate.js", ["--offline"]).code, 0, "only the fixed design list is allowed");
});

test("approve refuses while evidence details are unconfirmed", () => {
  const root = makeFixture(["greetings"]);
  const { data, body } = readProgram(root, "greetings");
  data.sources[0].ages = "unconfirmed";
  writeProgram(root, "greetings", data, body.replace(/ ?⚑/g, ""));
  const f = programPath(root, "greetings");
  const { writeFileSync } = await_fs();
  writeFileSync(f, readFileSync(f, "utf8").replace(/ ?⚑/g, ""));
  const r = run(root, "approve.js", ["greetings"]);
  assert.notEqual(r.code, 0);
  assert.match(r.out, /unconfirmed/);
});

test("the site shows evidence per source, the card line and a design filter", () => {
  const root = makeFixture(["greetings", "toothbrushing"]);
  assert.equal(run(root, "build-site.js", ["--include-drafts", "--out", "site"]).code, 0);
  const page = readFileSync(join(root, "site/programs/greetings.html"), "utf8");
  assert.match(page, /<strong>Evidence:<\/strong> Single-case experimental design · 4 participants · 10–13 years · severe intellectual disability/);
  assert.match(page, /2 single-case studies \(7 participants\) · 1 systematic review/);
  const index = readFileSync(join(root, "site/index.html"), "utf8");
  assert.match(index, /<select id="design"/);
  assert.match(index, /<option value="randomized trial">Randomized trial<\/option>/);
  assert.match(index, /data-slug="toothbrushing"[^>]*data-designs="[^"]*randomized trial/);
  for (const f of ["index.html", "programs/greetings.html", "programs/toothbrushing.html"]) {
    assert.doesNotMatch(readFileSync(join(root, "site", f), "utf8"), /evidence grade|strength (score|rating)|★|☆/i, f);
  }
});

import * as fs from "node:fs";
function await_fs() { return fs; }
