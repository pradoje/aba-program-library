// Reviewer identity (reviewers.yml), the validator's rules for reviewed programs, and the
// approve commands, all on throwaway fixtures with a synthetic reviewer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { makeFixture, markSyntheticReviewed, approveDefaultsSynthetic, readProgram, writeProgram, programPath, run, TEST_REVIEWERS } from "./fixture.js";
import { today } from "../scripts/lib/approval.js";

/// A fixture program with every ⚑ removed, still a draft, so approve can run on it.
function cleanDraft(slug = "greetings", { defaultsApproved = true } = {}) {
  const root = makeFixture([slug]);
  if (defaultsApproved) approveDefaultsSynthetic(root);
  const f = programPath(root, slug);
  writeFileSync(f, readFileSync(f, "utf8").replace(/ ?⚑/g, ""));
  return { root, f };
}

test("validator: reviewedBy must match reviewers.yml, as Name, Credential", () => {
  const root = makeFixture(["greetings"]);
  markSyntheticReviewed(root, "greetings");
  assert.equal(run(root, "validate.js", ["--offline"]).code, 0);
  for (const bad of ["BCBA", "Test Reviewer", "Someone Else, BCBA", "[PLACEHOLDER]", "pending"]) {
    const { data, body } = readProgram(root, "greetings");
    data.reviewedBy = bad;
    writeProgram(root, "greetings", data, body);
    const r = run(root, "validate.js", ["--offline"]);
    assert.notEqual(r.code, 0, bad);
    assert.match(r.out, /reviewedBy/, bad);
  }
});

test("validator: reviewedDate must be a real ISO date", () => {
  const root = makeFixture(["greetings"]);
  markSyntheticReviewed(root, "greetings");
  for (const bad of ["2026-02-30", "12/10/2026", "pending"]) {
    const { data, body } = readProgram(root, "greetings");
    data.reviewedDate = bad;
    writeProgram(root, "greetings", data, body);
    assert.notEqual(run(root, "validate.js", ["--offline"]).code, 0, bad);
  }
});

test("approve refuses while any ⚑ is left, and changes nothing", () => {
  const root = makeFixture(["greetings"]);
  const g = programPath(root, "greetings");
  writeFileSync(g, readFileSync(g, "utf8").replace("## Goal\n\n", "## Goal\n\n⚑ A flagged line. "));
  const before = readFileSync(programPath(root, "greetings"), "utf8");
  const r = run(root, "approve.js", ["greetings"]);
  assert.notEqual(r.code, 0);
  assert.match(r.out, /⚑ marker/);
  assert.equal(readFileSync(programPath(root, "greetings"), "utf8"), before);
});

test("approve refuses a [REVIEW] marker, even in reviewer notes", () => {
  const { root, f } = cleanDraft();
  writeFileSync(f, readFileSync(f, "utf8") + "\n- [REVIEW] check this\n");
  const r = run(root, "approve.js", ["greetings"]);
  assert.notEqual(r.code, 0);
  assert.match(r.out, /\[REVIEW\]/);
});

test("approve marks a clean program reviewed and touches only the review lines", () => {
  const { root, f } = cleanDraft();
  const before = readFileSync(f, "utf8");
  const r = run(root, "approve.js", ["greetings"]);
  assert.equal(r.code, 0, r.out);
  const after = readFileSync(f, "utf8");
  const { data } = readProgram(root, "greetings");
  assert.equal(data.status, "reviewed");
  assert.equal(data.reviewedBy, "Test Reviewer, BCBA");
  assert.equal(data.reviewedDate, today());
  assert.match(data.reviewedContentHash, /^[0-9a-f]{16}$/);
  const changed = after.split("\n").filter((l) => !before.split("\n").includes(l));
  assert.deepEqual(changed.map((l) => l.split(":")[0]).sort(), ["reviewedBy", "reviewedContentHash", "reviewedDate", "status"]);
  assert.equal(run(root, "validate.js", ["--offline"]).code, 0);
});

test("approve needs --reviewer when reviewers.yml lists more than one", () => {
  const { root } = cleanDraft();
  writeFileSync(join(root, "reviewers.yml"), TEST_REVIEWERS + `  - id: second-reviewer
    name: Second Reviewer
    credential: BCBA-D
    certifyingBody: BACB
    certificationNumber: "0-00-00001"
`);
  assert.match(run(root, "approve.js", ["greetings"]).out, /--reviewer/);
  assert.equal(run(root, "approve.js", ["greetings", "--reviewer", "second-reviewer"]).code, 0);
  assert.equal(readProgram(root, "greetings").data.reviewedBy, "Second Reviewer, BCBA-D");
});

test("approve refuses a program that uses unapproved clinical defaults", () => {
  // The fixture's copy of the real clinical-defaults.yml, still unapproved; greetings uses it.
  const { root } = cleanDraft("greetings", { defaultsApproved: false });
  assert.match(readFileSync(join(root, "clinical-defaults.yml"), "utf8"), /^status: unapproved$/m);
  const r = run(root, "approve.js", ["greetings"]);
  assert.notEqual(r.code, 0);
  assert.match(r.out, /clinical defaults/);

  assert.equal(run(root, "approve-defaults.js").code, 0);
  const d = readFileSync(join(root, "clinical-defaults.yml"), "utf8");
  assert.match(d, /^status: approved$/m);
  assert.match(d, /^approvedBy: "Test Reviewer, BCBA"$/m);
  assert.match(d, new RegExp(`^approvedDate: ${today()}$`, "m"));
  assert.match(d, /^approvedContentHash: "[0-9a-f]{16}"$/m);
  assert.equal(run(root, "approve.js", ["greetings"]).code, 0);
});

test("a reviewed program shows the reviewer with certification on the site and in programs.json", () => {
  const root = makeFixture(["greetings"]);
  markSyntheticReviewed(root, "greetings");
  assert.equal(run(root, "build-site.js", ["--out", "site"]).code, 0);
  const page = readFileSync(join(root, "site/programs/greetings.html"), "utf8");
  assert.match(page, /Reviewed by Test Reviewer, BCBA \(BACB certification 0-00-00000\) on 2000-01-01\. Covers version /);
  const about = readFileSync(join(root, "site/about.html"), "utf8");
  assert.match(about, /Test Reviewer, BCBA \(BACB certification 0-00-00000\)/);
  assert.match(about, /verified in the BACB certificant registry/);
  const json = JSON.parse(readFileSync(join(root, "site/programs.json"), "utf8"));
  assert.equal(json.reviewers[0].certificationNumber, "0-00-00000");
  assert.equal(json.programs[0].reviewer.certificationNumber, "0-00-00000");
  // The number lives only in reviewers.yml, never in the program file.
  assert.doesNotMatch(readFileSync(programPath(root, "greetings"), "utf8"), /0-00-00000/);
});
