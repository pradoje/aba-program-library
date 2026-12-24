// The one search index (website/assets/search.js) used by Search and by Report's Paste a list,
// run against the real published programs and search-terms.yml. Regression cases are from the
// December 19, 2026 public review. Pasted lines here are synthetic.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPrograms, loadInDevelopment, ROOT } from "../scripts/lib/programs.js";
import { loadSearchLib, loadSearchTerms, searchData } from "../scripts/lib/search.js";

// The library runs in its own context, so plain copies are compared, not its arrays.
const lib = loadSearchLib(ROOT);
const plain = (v) => JSON.parse(JSON.stringify(v));
const S = { ...lib, tokens: (s) => plain(lib.tokens(s)) };
const programs = loadPrograms({ includeDrafts: true });
const slugs = new Set(programs.map((p) => p.slug));
const { terms, errors } = loadSearchTerms(ROOT, null);
const index = S.buildIndex(searchData(programs, terms, loadInDevelopment()));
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
  assert.equal(S.matchLine(index, "Toileting").status, "development");
  assert.equal(S.matchLine(index, "Math").status, "planned");
  assert.equal(S.matchLine(index, "Client JD goal 3 baseline 20%").status, "none");
  // A former title still finds a renamed program.
  assert.equal(S.matchLine(index, "Using Toys the Right Way").slug, "using-toys-the-right-way");
});

// ---------- Outside review, December 23, 2026 (Phase 2) ----------

const inDevelopment = loadInDevelopment();
const titles = (r) => plain(r.development);

test("everyday names of programs in development say so, and never list them as available", () => {
  const shown = new Set(index.programs.map((p) => p.slug));
  for (const [q, title] of [
    ["transitions", "Transitions and Changes"],
    ["accepting no", 'Accepting "No" and Waiting (Delay and Denial Tolerance)'],
    ["tolerance", 'Accepting "No" and Waiting (Delay and Denial Tolerance)'],
    ["denied access", 'Accepting "No" and Waiting (Delay and Denial Tolerance)'],
    ["shoe tying", "Fasteners"], ["haircut", "Haircuts, Nails and Doctor Visits"], ["picky eating", "Trying New Foods"],
  ]) {
    const r = S.search(index, q);
    assert.ok(titles(r).includes(title), `${q}: ${titles(r)}`);
    for (const m of [...r.matches.map((x) => x.slug), ...r.related]) assert.ok(shown.has(m), `${q} lists unpublished ${m}`);
  }
});

test("every program in development is found by its own title, as in development only", () => {
  assert.ok(inDevelopment.length > 0);
  for (const p of inDevelopment) {
    const r = S.search(index, p.title);
    assert.ok(titles(r).includes(p.title), p.title);
    assert.ok(!r.matches.some((m) => m.slug === p.slug), p.title);
    assert.notEqual(S.matchLine(index, p.title).slug, p.slug, p.title);
  }
});

test("feelings finds Emotions first, and tells it apart from Telling How They Feel", () => {
  for (const q of ["emotions", "feelings", "emotoins"]) {
    const r = S.search(index, q);
    assert.equal(r.matches[0]?.slug, "emotions", q);
    assert.deepEqual(plain(r.related), ["telling-how-they-feel"], q);
    assert.match(r.note, /how someone else might feel/, q);
  }
});

test("an unfinished word finds a program in development when nothing published matches", () => {
  assert.deepEqual(titles(S.search(index, "transiti")), ["Transitions and Changes"]);
});

test("method abbreviations: DTT explains itself, MFI finds asking questions", () => {
  const dtt = S.search(index, "DTT");
  assert.ok(dtt.related.length > 0);
  assert.match(dtt.note, /way of teaching/);
  assert.equal(top("MFI"), "asking-questions");
  assert.equal(top("mands for information"), "asking-questions");
});

test("small typos are corrected, and the search says what it looked for", () => {
  for (const [q, slug, corrected] of [["toothbrsh", "toothbrushing", "toothbrushing"], ["handwahsing", "handwashing", "handwashing"], ["macthing", "matching", "matching"], ["asking for hlep", "asking-for-help", null]]) {
    const r = S.search(index, q);
    if (corrected === null) { assert.equal(r.corrected, "", "words under 5 letters are not guessed"); continue; }
    assert.equal(r.matches[0]?.slug, slug, q);
    assert.equal(r.corrected, corrected, q);
  }
  assert.deepEqual(titles(S.search(index, "transitoins")), ["Transitions and Changes"]);
  assert.equal(S.search(index, "toothbrushing").corrected, "", "a real match is never replaced");
  const nothing = S.search(index, "xylophone quartet");
  assert.equal(nothing.matches.length + nothing.related.length + nothing.development.length, 0);
  assert.equal(nothing.corrected, "");
});

test("paste a list: weaker matches and typos are suggested, never added", () => {
  const help = S.matchLine(index, "Mand for help");
  assert.equal(help.status, "suggest");
  assert.equal(help.slugs[0], "asking-for-help");
  assert.equal(S.matchLine(index, "biting").status, "none", "a word that is only somewhere in a program's text is no suggestion");
  const typo = S.matchLine(index, "Toothbrsh");
  assert.equal(typo.status, "suggest");
  assert.deepEqual(plain(typo.slugs), ["toothbrushing"]);
});

test("paste a list: a program in development is named, not offered", () => {
  const r = S.matchLine(index, "Shoe tying");
  assert.equal(r.status, "development");
  assert.deepEqual(plain(r.development), ["Fasteners"]);
  const mixed = S.matchLine(index, "Joint attention");
  assert.equal(mixed.status, "suggest");
  assert.deepEqual(plain(mixed.slugs), ["asking-for-attention", "following-a-point-or-look"]);
  assert.deepEqual(plain(mixed.development), ["Showing and Sharing Interest (Starting Joint Attention)"]);
});

test("a term flips from in development to available when its program is published", () => {
  const terms = [{ terms: ["feelings"], programs: ["emotions"], related: [], note: "", planned: "Feelings" }];
  const p = { slug: "emotions", title: "Emotions", summary: "", domain: "", subsection: "", skillType: [], targets: [] };
  const before = S.buildIndex(searchData([], terms, [p]));
  assert.deepEqual(plain(S.search(before, "feelings").development), ["Emotions"]);
  assert.equal(S.search(before, "feelings").planned, "Feelings");
  const after = S.buildIndex(searchData([p], terms, []));
  assert.equal(S.search(after, "feelings").matches[0].slug, "emotions");
  assert.equal(S.search(after, "feelings").planned, "");
  assert.deepEqual(plain(S.search(after, "feelings").development), []);
});

test("teaching procedures and behavior plans say what the library covers, and are never corrected", () => {
  for (const [q, says] of [["shaping", /not guides to general teaching procedures/], ["token economy", /not guides/], ["prompting", /not guides/], ["behavior reduction", /no behavior reduction programs/], ["tantrums", /no behavior reduction programs/]]) {
    const r = S.search(index, q);
    assert.match(r.message, says, q);
    assert.equal(r.matches.length + r.related.length, 0, q);
    assert.equal(r.corrected, "", q);
    assert.equal(S.matchLine(index, q).status, "message", q);
  }
  for (const q of ["sharring", "shaing"]) assert.equal(S.search(index, q).corrected, "sharing", q);
});

test("private parts is not answered with the body sensations program", () => {
  const r = S.search(index, "private parts");
  assert.equal(r.matches.length + r.related.length + r.development.length, 0);
  assert.match(r.message, /no program about private parts/);
  assert.equal(top("private events"), "telling-how-they-feel");
});

test("stranger danger names the Strangers draft, and tacting emotions suggests Emotions", () => {
  const r = S.search(index, "stranger danger");
  assert.deepEqual(titles(r), ["Strangers"]);
  assert.equal(r.matches.length, 0);
  const m = S.matchLine(index, "Tacting emotions");
  assert.equal(m.status, "suggest");
  assert.equal(m.slugs[0], "emotions");
});
