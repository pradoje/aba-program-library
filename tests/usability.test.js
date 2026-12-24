// Phase 2 of the outside review (December 23, 2026): phone layout, handout, skill filter,
// Program Sets name and link previews, checked on a build with synthetic fixtures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { makeFixture, markSyntheticReviewed, run, REPO } from "./fixture.js";
import { SKILL_LABELS } from "../scripts/lib/skills.js";
import { loadPrograms } from "../scripts/lib/programs.js";

const root = makeFixture(["toothbrushing", "asking-for-help", "matching"]);
markSyntheticReviewed(root, "toothbrushing");
const built = run(root, "build-site.js", ["--include-drafts", "--out", "site"]);
const read = (f) => readFileSync(join(root, "site", f), "utf8");
const page = built.code === 0 ? read("programs/toothbrushing.html") : "";
// The version comes from the program file, so approving a new version does not break these tests.
const VERSION = readFileSync(join(root, "programs/daily-living/toothbrushing.md"), "utf8").match(/^version: ["']?([^"'\n]+)/m)[1];
const between = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));

test("the build works", () => assert.equal(built.code, 0, built.out));

test("review and research details are collapsed; badge, version and supervision notice are not", () => {
  const header = between(page, '<header class="program-header">', "</header>");
  const details = between(header, '<details class="review-details">', "</details>");
  assert.match(details, /<summary>Review and research details<\/summary>/);
  assert.match(details, /class="review-note"/);
  assert.match(details, /class="studies"/);
  const open = header.replace(details, "");
  assert.match(open, /BCBA reviewed · 1 reviewer/);
  assert.ok(open.includes(`>v${VERSION}<`));
  assert.match(open, /class="disclaimer".*Run under the supervision of a BCBA\./);
});

test("the research note in Goal is collapsed with its wording unchanged", () => {
  const goal = between(page, 'id="s-goal"', "</section>");
  const note = between(goal, '<details class="research-note">', "</details>");
  assert.match(note, /<summary>How this fits the research<\/summary>/);
  assert.match(note, /examples of that practice, not proof that this exact protocol works for every learner/);
  assert.match(goal.replace(note, ""), /The learner will brush their teeth on their own/);
});

test("jump links point at sections that exist", () => {
  const navs = [...page.matchAll(/<nav class="jump-links"[\s\S]*?<\/nav>/g)].map((m) => m[0]);
  assert.equal(navs.length, 2);
  const targets = navs.flatMap((n) => [...n.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]));
  assert.ok(targets.includes("s-teaching-procedure") && targets.includes("s-assent-and-stopping"));
  assert.ok(targets.includes("simple-s-steps") && targets.includes("simple-s-when-to-stop-and-tell-your-bcba"));
  for (const t of targets) assert.ok(page.includes(`id="${t}"`), t);
});

test("the short handout keeps safety rules, version, review status, credit and a link to the sources", () => {
  assert.match(page, /data-print="handout"/);
  const simplified = between(page, '<div id="simplified"', '<div id="sources"');
  assert.match(simplified, /class="card section handout-only"[^>]*><h3>When not to use this<\/h3>/);
  assert.match(simplified, /<h3>When to stop and tell your BCBA<\/h3>/);
  const foot = between(simplified, '<div class="handout-only handout-foot">', "</div>");
  assert.ok(foot.includes(`version ${VERSION} (`));
  assert.match(foot, /BCBA reviewed · 1 reviewer/);
  assert.match(foot, /https:\/\/www\.abaprogramlibrary\.com\/programs\/toothbrushing\.html#sources/);
  assert.match(foot, /CC BY 4\.0/);
  assert.match(foot, /Run under the supervision of a BCBA/);
});

test("search filters by skill type, using the programs' own tags, not by study design", () => {
  const index = read("index.html");
  assert.match(index, /<select id="skill"/);
  assert.doesNotMatch(index, /id="design"|data-designs/);
  assert.match(index, /<option value="Mand">Mand \(requesting\)<\/option>/);
  assert.match(index, /data-slug="toothbrushing"[^>]*data-skills="Self-care\|Chaining"/);
  assert.doesNotMatch(index, /<option value="Tact"/, "only skill types some shown program has");
});

test("every published skill tag has a filter label", () => {
  for (const p of loadPrograms()) for (const s of p.skillType) assert.ok(SKILL_LABELS.has(s), `${p.slug}: ${s}`);
});

test("Report is called Program Sets, at its old address and with its old list", () => {
  const sets = read("report.html");
  assert.match(sets, /<title>[^<]*Program Sets<\/title>/);
  assert.match(sets, /<h1 class="large-title">Program Sets<\/h1>/);
  assert.match(read("index.html"), /href="report\.html"[^>]*>.*?<span class="wide-label">Program <\/span>Sets/);
  assert.match(readFileSync(join(REPO, "website/assets/site.js"), "utf8"), /"aba\.report"/, "lists saved before the rename stay");
  for (const f of ["index.html", "report.html", "privacy.html", "support.html"]) {
    assert.doesNotMatch(read(f), /\bReport page\b|\bReport's\b|report list|this report\b|build a report|<span>Report<\/span>/, f);
  }
});

test("home page title, description and wide preview image", () => {
  const index = read("index.html");
  assert.match(index, /<title>Free ABA Programs and Protocols for BCBAs<\/title>/);
  assert.match(index, /<meta name="twitter:card" content="summary_large_image">/);
  const [, image] = index.match(/og:image" content="https:\/\/www\.abaprogramlibrary\.com\/([^"]+)"/);
  const png = readFileSync(join(root, "site", image));
  assert.ok(existsSync(join(root, "site", image)));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.match(index, /og:image:width" content="1200"/);
});
