// Programs that name other programs: unpublished ones are labeled "[in development]" in every
// output, published ones become links on the website, and the approved files are never changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { makeFixture, readProgram, writeProgram, run, REPO } from "./fixture.js";
import { loadPrograms, mapProgramText } from "../scripts/lib/programs.js";
import { findMentions, mentionIndex, labelUnpublished, linkPublished, IN_DEVELOPMENT } from "../scripts/lib/mentions.js";

const sample = mentionIndex([
  { slug: "matching", title: "Matching (Identical, then Similar Items)" },
  { slug: "role-play", title: "Role Play" },
  { slug: "undressing", title: "Undressing" },
  { slug: "accepting-no-and-waiting", title: 'Accepting "No" and Waiting (Delay and Denial Tolerance)' },
]);
const label = (t) => labelUnpublished(t, sample, new Set(["matching"]));

test("names of unpublished programs get the label, after quotes and the word program", () => {
  assert.equal(label("teach Undressing first."), "teach Undressing [in development] first.");
  assert.equal(label('(see "Role play" and Matching)'), '(see "Role play" [in development] and Matching)');
  assert.equal(label("see the Role Play program."), "see the Role Play program [in development].");
  assert.equal(label("(see Accepting no and waiting)"), "(see Accepting no and waiting [in development])");
});

test("ordinary words are not mistaken for program names", () => {
  for (const t of ["Teach it with role play.", "pants and shirt (with undressing)", "1. Undressing comes first.", "Undressing, then dressing", "**Role play.** Show it."]) {
    assert.equal(label(t), t);
  }
});

test("published names become links, and text already in a link is left alone", () => {
  const href = (slug) => (slug === "matching" ? "matching.html" : null);
  assert.equal(linkPublished("(see Matching)", sample, href), "(see [Matching](matching.html))");
  assert.equal(linkPublished("See [the Matching page](matching.html).", sample, href), "See [the Matching page](matching.html).");
});

test("website and programs.json label the unpublished program and link the published one", () => {
  const root = makeFixture(["getting-dressed", "undressing", "following-a-schedule"]);
  for (const [slug, title] of [["getting-dressed", "Getting dressed"], ["undressing", "Undressing"]]) {
    const { data, body } = readProgram(root, slug);
    writeProgram(root, slug, { ...data, title, release: slug === "undressing" ? "backlog" : "launch" }, body);
  }
  const before = readFileSync(join(root, "programs/daily-living/getting-dressed.md"), "utf8");
  const r = run(root, "build-site.js", ["--include-drafts", "--out", "site"]);
  assert.equal(r.code, 0, r.out);
  const read = (f) => readFileSync(join(root, "site", f), "utf8");
  assert.match(read("programs/getting-dressed.html"), /see Undressing <span class="in-development">\[in development\]<\/span>/);
  assert.match(read("programs/following-a-schedule.html"), /<a href="getting-dressed\.html">Getting dressed<\/a>/);
  assert.match(read("report.html"), /<a href="programs\/getting-dressed\.html">Getting dressed<\/a>/);
  const p = JSON.parse(read("programs.json")).programs.find((x) => x.slug === "getting-dressed");
  assert.ok(p.prerequisites.some((t) => t.includes(`see Undressing ${IN_DEVELOPMENT}`)));
  assert.equal(readFileSync(join(root, "programs/daily-living/getting-dressed.md"), "utf8"), before, "program file unchanged");
});

// The real library: every cross-reference must be recognized, so none can be shown without a label
// or a link. If this fails, the text names a program in a way mentions.js doesn't know: add the
// name to OTHER_NAMES there. Don't edit an approved program to fix it.
test("every cross-reference in a published program is recognized, and unpublished ones are labeled", () => {
  const all = loadPrograms({ includeBacklog: true, onWarning: () => {} });
  const published = loadPrograms({ onWarning: () => {} });
  const slugs = new Set(published.map((p) => p.slug));
  const index = mentionIndex(all);
  const OWN = /^(?:Prompting|Teaching procedure|Reinforcement|Generalization|Error correction|Targets|Sources|When not to use this|Step\b)/;
  const unknown = [], unlabeled = [];
  for (const p of published) mapProgramText(p, (text) => {
    const found = findMentions(text, index);
    const starts = new Set(found.map((m) => m.start));
    for (const m of text.matchAll(/\b(?:[Ss]ee(?: also)?|taught in|start with|teach(?=[^.;]* first\b))(?: the)? ["“]?(?=[A-Z])/g)) {
      const at = m.index + m[0].length;
      if (!starts.has(at) && !OWN.test(text.slice(at))) unknown.push(`${p.slug}: ${text.slice(m.index, at + 40)}`);
    }
    for (const m of found) {
      if (!slugs.has(m.slug) && !/^["”]?(?: program)? \[in development\]/.test(text.slice(m.end))) unlabeled.push(`${p.slug}: ${m.slug}`);
    }
    return text;
  });
  assert.deepEqual(unknown, []);
  assert.deepEqual(unlabeled, []);
});

test("no link on the live site points at a program page that isn't built", () => {
  const out = mkdtempSync(join(tmpdir(), "aba-links-"));
  assert.equal(run(REPO, "build-site.js", ["--out", out]).code, 0);
  const pages = new Set(readdirSync(join(out, "programs")));
  for (const f of pages) {
    const html = readFileSync(join(out, "programs", f), "utf8");
    for (const m of html.matchAll(/<a href="([a-z0-9-]+\.html)">/g)) assert.ok(pages.has(m[1]), `${f} links to ${m[1]}`);
    assert.equal((html.match(/<span\b/g) || []).length, (html.match(/<\/span>/g) || []).length, `${f}: unbalanced <span>`);
  }
});
