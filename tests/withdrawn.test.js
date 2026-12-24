// Withdrawn versions stay on the public record, and their version numbers are never used again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { loadPrograms, ROOT } from "../scripts/lib/programs.js";
import { loadWithdrawn } from "../scripts/lib/withdrawn.js";
import { makeFixture, readProgram, writeProgram, markSyntheticReviewed, run } from "./fixture.js";

const SLUG = "toothbrushing";
const record = (version) => `withdrawals:
  - date: "2000-01-02"
    note: "Test note: published, then withdrawn."
    programs:
      - { slug: ${SLUG}, version: "${version}", approved: "2000-01-01", contentHash: "0000000000000000" }
`;

test("the real record names real programs, and none is published at a withdrawn version", () => {
  const programs = loadPrograms({});
  const { withdrawals, errors } = loadWithdrawn(ROOT);
  assert.deepEqual(errors, []);
  const now = new Map(programs.map((p) => [p.slug, String(p.version)]));
  for (const w of withdrawals) for (const p of w.programs) assert.notEqual(now.get(p.slug), p.version, p.slug);
});

test("validation refuses a program that uses a withdrawn version number", () => {
  const root = makeFixture([SLUG]);
  const { data, body } = readProgram(root, SLUG);
  writeProgram(root, SLUG, { ...data, version: "9.8" }, body);
  writeFileSync(join(root, "withdrawn-versions.yml"), record("9.7"));
  assert.equal(run(root, "validate.js", ["--offline"]).code, 0);
  writeFileSync(join(root, "withdrawn-versions.yml"), record("9.8"));
  const r = run(root, "validate.js", ["--offline"]);
  assert.notEqual(r.code, 0);
  assert.match(r.out, /version 9\.8 was withdrawn/);
});

test("the methods page shows the note and the withdrawn versions", () => {
  const root = makeFixture([SLUG]);
  markSyntheticReviewed(root, SLUG);
  writeFileSync(join(root, "withdrawn-versions.yml"), record("9.7"));
  const r = run(root, "build-site.js", ["--out", "site"]);
  assert.equal(r.code, 0, r.out);
  const html = readFileSync(join(root, "site/how-programs-are-made.html"), "utf8");
  assert.match(html, /id="early-approvals"/);
  assert.match(html, /first approvals, in December 2026, were done in large groups/);
  assert.match(html, /Test note: published, then withdrawn\./);
  assert.match(html, /Withdrawn on January 2, 2000 \(1\)/);
  assert.match(html, /version 9\.7, approved 2000-01-01/);
});
