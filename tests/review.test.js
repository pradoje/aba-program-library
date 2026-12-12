// A substantive revision must lose its approval; placeholders must never be published.
import { test } from "node:test";
import assert from "node:assert/strict";
import { contentHash } from "../scripts/lib/review.js";
import { makeFixture, markSyntheticReviewed, readProgram, writeProgram, run } from "./fixture.js";

test("content hash ignores review fields and reviewer notes, but not content", () => {
  const data = { title: "T", summary: "S", status: "draft", reviewedBy: "pending", reviewedDate: "pending", version: "1.0" };
  const body = "## Goal\n\nDo it.\n";
  const h = contentHash(data, body);
  assert.equal(h, contentHash({ ...data, status: "reviewed", reviewedBy: "BCBA", reviewedDate: "2000-01-01" }, body));
  assert.equal(h, contentHash(data, body + "\n## Notes for reviewers\n\nInternal note.\n"));
  assert.notEqual(h, contentHash(data, "## Goal\n\nDo it twice.\n"));
  assert.notEqual(h, contentHash({ ...data, summary: "S2" }, body));
});

test("a reviewed program passes validation, then loses approval after a substantive edit", () => {
  const root = makeFixture(["handwashing"]);
  markSyntheticReviewed(root, "handwashing");
  let r = run(root, "validate.js", ["--offline"]);
  assert.equal(r.code, 0, r.out);

  const { data, body } = readProgram(root, "handwashing");
  writeProgram(root, "handwashing", data, body.replace("## Goal\n\n", "## Goal\n\nChanged after review. "));
  r = run(root, "validate.js", ["--offline"]);
  assert.notEqual(r.code, 0, "edited content must not stay reviewed");
  assert.match(r.out, /content changed after its review/);
});

test("an unresolved placeholder in published text fails validation, even in a draft", () => {
  const root = makeFixture(["handwashing"]);
  const { data, body } = readProgram(root, "handwashing");
  data.masteryCriteria = "[PLACEHOLDER] mastery";
  writeProgram(root, "handwashing", data, body);
  const r = run(root, "validate.js", ["--offline"]);
  assert.notEqual(r.code, 0);
  assert.match(r.out, /PLACEHOLDER/);
});

test("a placeholder in the unpublished reviewer notes is allowed", () => {
  const root = makeFixture(["handwashing"]);
  const { data, body } = readProgram(root, "handwashing");
  const withNotes = /## Notes for reviewers/.test(body) ? body.replace("## Notes for reviewers\n", "## Notes for reviewers\n\n- [PLACEHOLDER] check this\n") : body + "\n## Notes for reviewers\n\n- [PLACEHOLDER] check this\n";
  writeProgram(root, "handwashing", data, withNotes);
  const r = run(root, "validate.js", ["--offline"]);
  assert.equal(r.code, 0, r.out);
});
