// Printable materials (preview only): blank templates and pilot sheets. They never become part
// of the website build, carry no learner data fields beyond a code, and the Asking for Help
// session layout matches the program's 3 tasks × (2 can't + 2 can).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { makeFixture, run } from "./fixture.js";

test("materials build into their own preview folder, never into the site", () => {
  const root = makeFixture(["asking-for-help", "handwashing", "matching", "yes-and-no"]);
  assert.equal(run(root, "build-materials.js", ["--out", "mat"]).code, 0);
  const files = readdirSync(join(root, "mat"));
  for (const t of [1, 2, 3, 4, 5]) assert.ok(files.some((f) => f.startsWith(`template-${t}-`)), `template ${t}`);
  assert.ok(files.includes("pilot-handwashing.html") && files.includes("pilot-matching.html") && files.includes("pilot-yes-and-no.html"));
  assert.equal(run(root, "build-site.js", ["--include-drafts", "--out", "site"]).code, 0);
  assert.ok(!existsSync(join(root, "site/materials-preview")));
  assert.doesNotMatch(readFileSync(join(root, "site/programs/handwashing.html"), "utf8"), /materials-preview|pilot-handwashing/);
  for (const f of files) {
    const html = readFileSync(join(root, "mat", f), "utf8");
    assert.match(html, /noindex/, f);
    if (f.startsWith("pilot-")) assert.match(html, /Draft material, not reviewed/, f);
  }
});

test("Asking for Help sheet: each task twice 'can't' and twice 'can', 6 of each per session", () => {
  const root = makeFixture(["asking-for-help"]);
  run(root, "build-materials.js", ["--out", "mat"]);
  const html = readFileSync(join(root, "mat/pilot-asking-for-help.html"), "utf8");
  const rows = [...html.matchAll(/<td>Task ([ABC])<\/td><td>(Can't|Can) do it<\/td>/g)].map((m) => [m[1], m[2]]);
  assert.equal(rows.length, 12);
  for (const t of ["A", "B", "C"]) {
    assert.equal(rows.filter(([x, k]) => x === t && k === "Can't").length, 2, t);
    assert.equal(rows.filter(([x, k]) => x === t && k === "Can").length, 2, t);
  }
});

test("Yes and No sheet never scores offers", () => {
  const root = makeFixture(["yes-and-no"]);
  run(root, "build-materials.js", ["--out", "mat"]);
  const html = readFileSync(join(root, "mat/pilot-yes-and-no.html"), "utf8");
  const offers = html.slice(html.indexOf("1. Offers"), html.indexOf("2. Pictures"));
  assert.doesNotMatch(offers, /✓ \/ ✗/);
  assert.match(offers, /Honored\?/);
});
