// "Teach first" and "Teach next" links (teaching-order.yml): the data, the site and programs.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { makeFixture, markSyntheticReviewed, run, REPO } from "./fixture.js";
import { loadPrograms, loadInDevelopment } from "../scripts/lib/programs.js";
import { loadTeachingOrder } from "../scripts/lib/teaching-order.js";

const ORDER = (links) => `links:\n${links.map((l) => `  - ${JSON.stringify(l)}`).join("\n")}\n`;
const link = (first, next, extra = {}) => ({ first, next, reason: "Because.", basis: "named", ...extra });
const published = loadPrograms();
const known = new Set([...published, ...loadInDevelopment()].map((p) => p.slug));

test("the real file is valid, and every link reaches a published program", () => {
  const { links, errors } = loadTeachingOrder(REPO, known);
  assert.deepEqual(errors, []);
  const shown = new Set(published.map((p) => p.slug));
  for (const l of links) assert.ok(shown.has(l.next), `${l.next} is not published`);
});

test("a way to refuse and getting-lost safety never wait on a suggested link", () => {
  const { links } = loadTeachingOrder(REPO, known);
  for (const slug of ["asking-for-a-break-or-saying-no", "getting-lost"]) assert.ok(!links.some((l) => l.next === slug), slug);
});

test("validation refuses unknown programs, repeats, loops and missing reasons", () => {
  const root = makeFixture(["matching", "finding-items", "toothbrushing"]);
  const errorsFor = (links) => {
    writeFileSync(join(root, "teaching-order.yml"), ORDER(links));
    const r = run(root, "validate.js", ["--offline"]);
    return r.code === 0 ? "" : r.out;
  };
  assert.equal(errorsFor([link("matching", "finding-items")]), "");
  assert.match(errorsFor([link("matching", "no-such-program")]), /unknown program "no-such-program"/);
  assert.match(errorsFor([link("matching", "finding-items"), link("matching", "finding-items")]), /listed twice/);
  assert.match(errorsFor([link("matching", "finding-items"), link("finding-items", "matching")]), /loop/);
  assert.match(errorsFor([link("matching", "finding-items", { reason: "" })]), /reason/);
  assert.match(errorsFor([link("matching", "finding-items", { basis: "guess" })]), /basis/);
});

test("both pages show the link, and an unpublished program is only labeled", () => {
  const root = makeFixture(["matching", "finding-items", "toothbrushing"]);
  for (const s of ["matching", "finding-items"]) markSyntheticReviewed(root, s);
  writeFileSync(join(root, "teaching-order.yml"), ORDER([
    link("matching", "finding-items", { reason: "Matches first", note: "Only an example" }), link("toothbrushing", "finding-items"),
  ]));
  assert.equal(run(root, "build-site.js", ["--out", "site"]).code, 0);
  const card = (slug) => (readFileSync(join(root, `site/programs/${slug}.html`), "utf8").match(/<section class="card section teaching-order"[\s\S]*?<\/section>/) || [""])[0];
  const items = card("finding-items"), matching = card("matching");
  assert.match(items, /<h4>Teach first<\/h4>/);
  assert.doesNotMatch(items, /Teach next/);
  assert.match(items, /<a href="matching\.html">/);
  assert.match(items, /Matches first/);
  assert.match(items, /Only an example/);
  assert.match(items, /\[in development\]/);
  assert.doesNotMatch(items, /toothbrushing\.html/);
  assert.match(items, /A suggested order\. The supervising BCBA decides\./);
  assert.match(matching, /<h4>Teach next<\/h4>[\s\S]*<a href="finding-items\.html">/);

  assert.equal(run(root, "build-index.js", ["--out", "index.json"]).code, 0);
  const index = JSON.parse(readFileSync(join(root, "index.json"), "utf8"));
  const p = index.programs.find((x) => x.slug === "finding-items");
  assert.deepEqual(p.teachFirst.map((x) => x.slug), ["matching", undefined]);
  assert.equal(p.teachNext, undefined);
});

test("a program with no links has no card", () => {
  const root = makeFixture(["matching"]);
  assert.equal(run(root, "build-site.js", ["--include-drafts", "--out", "site"]).code, 0);
  assert.ok(!readFileSync(join(root, "site/programs/matching.html"), "utf8").includes("teaching-order"));
});
