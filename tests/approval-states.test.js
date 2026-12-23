// Review states as the builds see them: current, outdated, missing, changed shared defaults,
// archived reviews and a genuinely independent second review. Every "review" here is a synthetic
// fixture in a temp folder (test reviewers, year 2000), never a real approval.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { makeFixture, markSyntheticReviewed, readProgram, writeProgram, run, TEST_REVIEWERS } from "./fixture.js";
import { contentHash } from "../scripts/lib/review.js";

const built = (root) => readdirSync(join(root, "site/programs")).map((f) => f.replace(/\.html$/, "")).sort();
const page = (root, slug) => readFileSync(join(root, "site/programs", `${slug}.html`), "utf8");

test("current approval is published with who, when and which version", () => {
  const root = makeFixture(["greetings"]);
  markSyntheticReviewed(root, "greetings");
  assert.equal(run(root, "build-site.js", ["--out", "site"]).code, 0);
  assert.deepEqual(built(root), ["greetings"]);
  const html = page(root, "greetings");
  assert.match(html, /<\/svg>BCBA reviewed · 1 reviewer<\/span>/);
  assert.match(html, /class="review-note">Reviewed by Test Reviewer, BCBA on 2000-01-01 · version/);
  assert.match(html, /No independent second review yet/);
  assert.doesNotMatch(html, /Independently reviewed/);
});

test("outdated approval (content edited after review) is never published, even if validation is skipped", () => {
  const root = makeFixture(["greetings"]);
  markSyntheticReviewed(root, "greetings");
  const { data, body } = readProgram(root, "greetings");
  writeProgram(root, "greetings", data, body.replace("## Goal", "## Goal\n\nAn edit made after the review."));
  const r = run(root, "build-site.js", ["--out", "site"]);
  assert.equal(r.code, 0);
  assert.match(r.out, /not treated as reviewed \(content changed after the review/);
  assert.deepEqual(readdirSync(join(root, "site/programs")), []);
  assert.equal(JSON.parse(readFileSync(join(root, "site/programs.json"), "utf8")).programs.length, 0);
  // Previews show it as pending, not reviewed.
  assert.equal(run(root, "build-site.js", ["--include-drafts", "--out", "site"]).code, 0);
  assert.match(page(root, "greetings"), /BCBA review pending/);
  assert.doesNotMatch(page(root, "greetings"), /badge-reviewed">[^<]*<\/svg>BCBA reviewed/);
  assert.notEqual(run(root, "validate.js", ["--offline"]).code, 0);
});

test("missing approval: a draft is not published, and a hand-typed reviewed status without a fingerprint is refused", () => {
  const root = makeFixture(["greetings", "sharing"]);
  const { data, body } = readProgram(root, "sharing");
  writeProgram(root, "sharing", { ...data, status: "reviewed", reviewedBy: "Test Reviewer, BCBA", reviewedDate: "2000-01-01" }, body.replace(/ ?⚑/g, ""));
  const r = run(root, "build-site.js", ["--out", "site"]);
  assert.match(r.out, /sharing\.md: not treated as reviewed/);
  assert.deepEqual(readdirSync(join(root, "site/programs")), []);
});

test("an approval naming a reviewer who is not in reviewers.yml is not published", () => {
  const root = makeFixture(["greetings"]);
  markSyntheticReviewed(root, "greetings");
  const { data, body } = readProgram(root, "greetings");
  writeProgram(root, "greetings", { ...data, reviewedBy: "Someone Else, BCBA" }, body);
  run(root, "build-site.js", ["--out", "site"]);
  assert.deepEqual(readdirSync(join(root, "site/programs")), []);
});

test("changed shared clinical defaults take every program that uses them out of the build", () => {
  const root = makeFixture(["greetings"]);
  markSyntheticReviewed(root, "greetings");
  assert.match(readFileSync(join(root, "programs/social/greetings.md"), "utf8"), /\{\{default:/);
  const f = join(root, "clinical-defaults.yml");
  writeFileSync(f, readFileSync(f, "utf8").replace("Tell the BCBA the same day", "Tell the BCBA this week"));
  const r = run(root, "build-site.js", ["--out", "site"]);
  assert.match(r.out, /clinical defaults that are not approved/);
  assert.deepEqual(readdirSync(join(root, "site/programs")), []);
});

test("archived reviews are collapsed, dated, and shown as addressed by the later review", () => {
  const root = makeFixture(["greetings"]);
  markSyntheticReviewed(root, "greetings");
  let { data, body } = readProgram(root, "greetings");
  data.reviewHistory = [{ version: "0.1", reviewedBy: "Test Reviewer, BCBA", reviewedDate: "1999-12-01", note: "Version 0.2 needs a fresh review." }];
  data.version = "0.2";
  writeProgram(root, "greetings", data, body);
  assert.equal(run(root, "build-site.js", ["--out", "site"]).code, 0);
  const html = page(root, "greetings");
  assert.match(html, /<details class="review-history"><summary>Review history \(1 earlier version\)/);
  assert.match(html, /Note recorded with that review: “Version 0\.2 needs a fresh review\.”/);
  assert.match(html, /Addressed: version 0\.2 was reviewed on 2000-01-01\./);
  // Current status comes before the history.
  assert.ok(html.indexOf("Review status:") < html.indexOf("review-history"));
});

test("an independent second review counts only for a non-maintainer reviewer on the exact current content", () => {
  const root = makeFixture(["greetings"]);
  writeFileSync(join(root, "reviewers.yml"), TEST_REVIEWERS.replace("    certificationNumber: \"0-00-00000\"", "    certificationNumber: \"0-00-00000\"\n    maintainer: true") +
    `  - id: second-reviewer\n    name: Second Reviewer\n    credential: BCBA\n    certifyingBody: BACB\n    certificationNumber: "0-00-00001"\n`);
  markSyntheticReviewed(root, "greetings");
  let { data, body } = readProgram(root, "greetings");
  assert.equal(run(root, "build-site.js", ["--out", "site"]).code, 0);
  assert.match(page(root, "greetings"), /also maintains this library/);
  assert.doesNotMatch(page(root, "greetings"), /Independently reviewed/);

  data.additionalReviews = [{ reviewedBy: "Second Reviewer, BCBA", reviewedDate: "2000-02-01", reviewedContentHash: contentHash(data, body) }];
  writeProgram(root, "greetings", data, body);
  assert.equal(run(root, "validate.js", ["--offline"]).code, 0);
  assert.equal(run(root, "build-site.js", ["--out", "site"]).code, 0);
  assert.match(page(root, "greetings"), /<\/svg>Independently reviewed<\/span>/);
  assert.doesNotMatch(page(root, "greetings"), /1 reviewer/);
  assert.match(page(root, "greetings"), /Independently reviewed by Second Reviewer, BCBA \(2000-02-01\), who did not develop this edition/);

  // A second review of different content does not count, and validation refuses it.
  data.additionalReviews[0].reviewedContentHash = "0000000000000000";
  writeProgram(root, "greetings", data, body);
  assert.notEqual(run(root, "validate.js", ["--offline"]).code, 0);
  assert.equal(run(root, "build-site.js", ["--out", "site"]).code, 0);
  assert.doesNotMatch(page(root, "greetings"), /Independently reviewed/);
});
