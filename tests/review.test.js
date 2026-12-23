// A substantive revision must lose its approval; placeholders must never be published.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { contentHash } from "../scripts/lib/review.js";
import { makeFixture, markSyntheticReviewed, readProgram, writeProgram, run, REPO } from "./fixture.js";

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
  const root = makeFixture(["toothbrushing"]);
  markSyntheticReviewed(root, "toothbrushing");
  let r = run(root, "validate.js", ["--offline"]);
  assert.equal(r.code, 0, r.out);

  const { data, body } = readProgram(root, "toothbrushing");
  writeProgram(root, "toothbrushing", data, body.replace("## Goal\n\n", "## Goal\n\nChanged after review. "));
  r = run(root, "validate.js", ["--offline"]);
  assert.notEqual(r.code, 0, "edited content must not stay reviewed");
  assert.match(r.out, /content changed after its review/);
});

test("an unresolved placeholder in published text fails validation, even in a draft", () => {
  const root = makeFixture(["toothbrushing"]);
  const { data, body } = readProgram(root, "toothbrushing");
  data.masteryCriteria = "[PLACEHOLDER] mastery";
  writeProgram(root, "toothbrushing", data, body);
  const r = run(root, "validate.js", ["--offline"]);
  assert.notEqual(r.code, 0);
  assert.match(r.out, /PLACEHOLDER/);
});

test("a placeholder in the unpublished reviewer notes is allowed", () => {
  const root = makeFixture(["toothbrushing"]);
  const { data, body } = readProgram(root, "toothbrushing");
  const withNotes = /## Notes for reviewers/.test(body) ? body.replace("## Notes for reviewers\n", "## Notes for reviewers\n\n- [PLACEHOLDER] check this\n") : body + "\n## Notes for reviewers\n\n- [PLACEHOLDER] check this\n";
  writeProgram(root, "toothbrushing", data, withNotes);
  const r = run(root, "validate.js", ["--offline"]);
  assert.equal(r.code, 0, r.out);
});

test("reviewed programs' notes don't call themselves a draft (View source file opens them on GitHub)", () => {
  for (const domain of readdirSync(join(REPO, "programs"))) {
    for (const f of readdirSync(join(REPO, "programs", domain)).filter((n) => n.endsWith(".md"))) {
      const text = readFileSync(join(REPO, "programs", domain, f), "utf8");
      if (!/^status: reviewed$/m.test(text)) continue;
      assert.doesNotMatch(text, /DRAFT for BCBA review/, `${f}: update the first line of Notes for reviewers (not part of the approval fingerprint)`);
    }
  }
});
