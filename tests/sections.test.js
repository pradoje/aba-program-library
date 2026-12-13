// Task 5 safety sections: "When not to use this", "Assent and stopping" and the simplified part
// "When to stop and tell your BCBA" are required for launch programs and optional for backlog ones.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { makeFixture, programPath, setRelease, run } from "./fixture.js";

const readText = (root, slug) => readFileSync(programPath(root, slug), "utf8");
const writeText = (root, slug, text) => writeFileSync(programPath(root, slug), text);

const drop = (text, heading, level = "## ") => {
  const start = text.indexOf(`\n${level}${heading}\n`);
  assert.ok(start >= 0, `fixture has ${heading}`);
  const next = text.indexOf(`\n${level}`, start + 1);
  return text.slice(0, start) + text.slice(next);
};

test("launch programs must have both safety sections and the stop part", () => {
  for (const [heading, level, msg] of [
    ["When not to use this", "## ", /missing body section\(s\): When not to use this \(required for release: launch\)/],
    ["Assent and stopping", "## ", /missing body section\(s\): Assent and stopping/],
    ["When to stop and tell your BCBA", "### ", /When to stop and tell your BCBA/],
  ]) {
    const root = makeFixture(["toothbrushing"]);
    writeText(root, "toothbrushing", drop(readText(root, "toothbrushing"), heading, level));
    const r = run(root, "validate.js", ["--offline"]);
    assert.notEqual(r.code, 0, `${heading} missing should fail`);
    assert.match(r.out, msg);
    // The same file passes once it is moved to the backlog.
    setRelease(root, "toothbrushing", "backlog");
    assert.equal(run(root, "validate.js", ["--offline"]).code, 0, `${heading} is optional for backlog`);
  }
});

test("safety sections must sit in their template positions", () => {
  const root = makeFixture(["toothbrushing"]);
  let text = readText(root, "toothbrushing");
  const block = text.slice(text.indexOf("\n## When not to use this\n"), text.indexOf("\n## Teaching procedure\n"));
  text = text.replace(block, "");
  text = text.replace("\n## Reinforcement\n", block + "\n## Reinforcement\n");
  writeText(root, "toothbrushing", text);
  const r = run(root, "validate.js", ["--offline"]);
  assert.notEqual(r.code, 0);
  assert.match(r.out, /in this order/);
});

test("site and programs.json carry the safety sections in order", () => {
  const root = makeFixture(["toothbrushing"]);
  assert.equal(run(root, "build-site.js", ["--include-drafts", "--out", "site"]).code, 0);
  const page = readFileSync(join(root, "site/programs/toothbrushing.html"), "utf8");
  const at = (s) => page.indexOf(s);
  for (const s of [">When not to use this<", ">Assent and stopping<", ">When to stop and tell your BCBA<"]) assert.ok(at(s) > 0, s);
  assert.ok(at(">Goal<") < at(">When not to use this<") && at(">When not to use this<") < at(">Teaching procedure<"));
  assert.ok(at(">Error correction<") < at(">Assent and stopping<") && at(">Assent and stopping<") < at(">Reinforcement<"));
  const json = JSON.parse(readFileSync(join(root, "site/programs.json"), "utf8")).programs[0];
  assert.match(json.whenNotToUse, /dentist/);
  assert.match(json.assentAndStopping, /pulling away/);
  assert.match(json.simplifiedProtocol, /### When to stop and tell your BCBA/);
});
