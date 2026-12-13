// npm run review:status: launch programs only, with status and open marker counts; read-only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makeFixture, programPath, setRelease, markSyntheticReviewed, run } from "./fixture.js";

test("lists launch programs with status and marker counts, and changes nothing", () => {
  const root = makeFixture(["greetings", "sharing", "matching"]);
  setRelease(root, "matching", "backlog");
  markSyntheticReviewed(root, "greetings");
  const before = readFileSync(programPath(root, "sharing"), "utf8");
  const r = run(root, "review-status.js", ["--json"]);
  assert.equal(r.code, 0);
  const rows = JSON.parse(r.out);
  assert.deepEqual(rows.map((x) => x.slug).sort(), ["greetings", "sharing"]);
  const greet = rows.find((x) => x.slug === "greetings");
  assert.equal(greet.status, "reviewed");
  assert.equal(greet.flags, 0);
  const sharing = rows.find((x) => x.slug === "sharing");
  assert.equal(sharing.flags, (before.match(/⚑/g) || []).length);
  assert.equal(sharing.placeholders, 0);
  assert.equal(readFileSync(programPath(root, "sharing"), "utf8"), before);
  const all = JSON.parse(run(root, "review-status.js", ["--json", "--all"]).out);
  assert.equal(all.length, 3);
  const table = run(root, "review-status.js").out;
  assert.match(table, /2 program\(s\): 1 reviewed, 1 draft/);
});
