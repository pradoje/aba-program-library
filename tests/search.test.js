// The one search index (website/assets/search.js) used by Search and by Report's Paste a list,
// run against the real published programs and search-terms.yml. Regression cases are from the
// December 19, 2026 public review. Pasted lines here are synthetic.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPrograms, ROOT } from "../scripts/lib/programs.js";
import { loadSearchLib, loadSearchTerms, searchData } from "../scripts/lib/search.js";

// The library runs in its own context, so plain copies are compared, not its arrays.
const lib = loadSearchLib(ROOT);
const plain = (v) => JSON.parse(JSON.stringify(v));
const S = { ...lib, tokens: (s) => plain(lib.tokens(s)) };
const programs = loadPrograms({ includeDrafts: true });
const slugs = new Set(programs.map((p) => p.slug));
const { terms, errors } = loadSearchTerms(ROOT, null);
const index = S.buildIndex(searchData(programs, terms));
const top = (q) => S.search(index, q).matches[0]?.slug;
const all = (q) => { const r = S.search(index, q); return [...r.matches.map((m) => m.slug), ...r.related]; };

test("search-terms.yml names only real programs", () => {
  assert.deepEqual(errors, []);
});

test("normalizes case, accents, punctuation, hyphens, spacing and plurals", () => {
  assert.deepEqual(S.tokens("  Brushing-TEETH!! "), S.tokens("brushing teeth"));
  assert.deepEqual(S.tokens("mands"), S.tokens("mand"));
  assert.deepEqual(S.tokens("ADLs"), S.tokens("adl"));
  assert.deepEqual(S.tokens("préposition"), ["preposition"]);
});

test("regression queries from the public review", { skip: !slugs.has("toothbrushing") && "launch set not present" }, () => {
  for (const q of ["brushing teeth", "tooth brushing", "toothbrushing"]) assert.equal(top(q), "toothbrushing", q);
  for (const q of ["receptive ID", "receptive identification"]) assert.equal(top(q), "finding-items", q);
  assert.equal(top("Matching"), "matching");
  for (const q of ["mand", "mands", "manding"]) {
    const r = all(q);
    assert.ok(r.includes("requesting-favorite-items"), q);
    for (const s of r) assert.ok(programs.find((p) => p.slug === s).skillType.includes("Mand") || /request|asking/.test(s), `${q}: ${s}`);
  }
  for (const q of ["FCT", "functional communication training"]) {
    const r = S.search(index, q);
    assert.ok(r.related.length > 0, q);
    assert.match(r.note, /None of them is a complete FCT plan/);
  }
  const aac = S.search(index, "AAC");
  assert.equal(aac.matches.length, 0, "AAC only through curated related programs, never boilerplate mentions");
  assert.ok(aac.related.length > 0);
  for (const q of ["LR", "listener responding"]) assert.ok(all(q).includes("finding-items"), q);
  assert.match(S.search(index, "LR").note, /listener responding/);
  for (const q of ["tacting", "tacts"]) assert.ok(all(q).includes("naming-objects-and-pictures"), q);
  assert.ok(all("ADLs").includes("handwashing") && all("ADLs").includes("toothbrushing"));
  assert.ok(all("NET").length > 0);
  assert.ok(all("intraverbals").includes("answering-wh-questions"));
  const toileting = S.search(index, "toileting");
  assert.equal(toileting.planned, "Toileting");
  assert.equal(toileting.matches.length + toileting.related.length, 0);
});

test("whole words only: no substring collisions", () => {
  // "command" and "demand" must never match a search for "mand".
  const fake = S.buildIndex({ programs: [
    { slug: "a", title: "Following commands", text: "on demand" },
    { slug: "b", title: "Requesting", text: "Mand" },
  ], terms: [] });
  assert.deepEqual(plain(S.search(fake, "mand").matches.map((m) => m.slug)), ["b"]);
  // An unfinished last word still finds a title while typing.
  assert.deepEqual(plain(S.search(fake, "follow").matches.map((m) => m.slug)), ["a"]);
});

test("paste a list: five synthetic lines give four exact matches and a suggestion for FCT", { skip: !slugs.has("toothbrushing") && "launch set not present" }, () => {
  const lines = "Handwashing\nMatching\nReceptive ID\nBrushing teeth\nFCT".split("\n").map((l) => S.matchLine(index, l));
  assert.deepEqual(plain(lines.slice(0, 4).map((r) => [r.status, r.slug])), [["exact", "handwashing"], ["exact", "matching"], ["exact", "finding-items"], ["exact", "toothbrushing"]]);
  assert.equal(lines[4].status, "suggest");
  assert.ok(lines[4].slugs.length > 0);
});

test("paste a list: bullets, numbers, blanks, planned topics and unknown lines", () => {
  assert.equal(S.matchLine(index, "  1. Matching").slug, "matching");
  assert.equal(S.matchLine(index, "• Handwashing").slug, "handwashing");
  assert.equal(S.matchLine(index, "- brushing-teeth.").slug, "toothbrushing");
  assert.equal(S.matchLine(index, "a) Greetings").slug, "greetings");
  assert.equal(S.matchLine(index, "   ").status, "empty");
  assert.equal(S.matchLine(index, "Toileting").status, "planned");
  assert.equal(S.matchLine(index, "Client JD goal 3 baseline 20%").status, "none");
  // A former title still finds a renamed program.
  assert.equal(S.matchLine(index, "Using Toys the Right Way").slug, "using-toys-the-right-way");
});
