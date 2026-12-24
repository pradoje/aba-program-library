// Website output: review status survives every view, placeholders never ship, renamed programs
// stay findable under their old name and old link.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { makeFixture, markSyntheticReviewed, readProgram, writeProgram, run } from "./fixture.js";

function build(root, drafts = true) {
  const r = run(root, "build-site.js", drafts ? ["--include-drafts", "--out", "out"] : ["--out", "out"]);
  return { ...r, read: (f) => readFileSync(join(root, "out", f), "utf8") };
}

test("report and program pages keep each program's own review status", () => {
  const root = makeFixture(["toothbrushing", "using-toys-the-right-way"]);
  markSyntheticReviewed(root, "toothbrushing");
  const b = build(root);
  assert.equal(b.code, 0, b.out);
  const report = b.read("report.html");
  const art = (slug) => report.slice(report.indexOf(`id="r-${slug}"`), report.indexOf("</article>", report.indexOf(`id="r-${slug}"`)));
  const reviewed = art("toothbrushing");
  const pending = art("using-toys-the-right-way");
  assert.match(reviewed, /Status:<\/strong> BCBA reviewed · 1 reviewer \(version [^,]+, 2000-01-01\)/);
  assert.doesNotMatch(reviewed, /review pending/);
  assert.match(pending, /Status:<\/strong> Draft, BCBA review pending/);
  for (const a of [reviewed, pending]) {
    assert.match(a, /Version /);
    assert.match(a, /Run under the supervision of a BCBA\./);
    assert.match(a, /Safety and stopping:/);
  }
  assert.match(report, /latest content on this site/);

  const page = b.read("programs/using-toys-the-right-way.html");
  assert.match(page, /BCBA review pending/);
  assert.doesNotMatch(page, /Reviewed by pending|Date pending/);
  assert.doesNotMatch(b.read("programs/toothbrushing.html"), /review pending/);
});

test("the public build lists only reviewed programs", () => {
  const root = makeFixture(["toothbrushing", "using-toys-the-right-way"]);
  markSyntheticReviewed(root, "toothbrushing");
  const b = build(root, false);
  assert.equal(b.code, 0, b.out);
  assert.ok(existsSync(join(root, "out/programs/toothbrushing.html")));
  assert.ok(!existsSync(join(root, "out/programs/using-toys-the-right-way.html")));
});

test("earlier approvals are shown with the version they covered, never as current", () => {
  const root = makeFixture(["accepting-no-and-waiting"]);
  const b = build(root);
  assert.equal(b.code, 0, b.out);
  const page = b.read("programs/accepting-no-and-waiting.html");
  assert.match(page, /BCBA review pending/);
  assert.match(page, /Earlier reviews covered earlier versions only/);
  assert.match(page, /href="\.\.\/how-programs-are-made\.html#early-approvals"/);
  assert.match(page, /<strong>Version 1\.0<\/strong>, reviewed by BCBA on 2026-12-10/);
  // The later version is still waiting, so the history says so instead of "addressed".
  assert.match(page, /Version 1\.1 is awaiting review\./);
});

test("the build refuses to publish an unresolved placeholder", () => {
  const root = makeFixture(["toothbrushing"]);
  const { data, body } = readProgram(root, "toothbrushing");
  writeProgram(root, "toothbrushing", data, body.replace("## Goal\n\n", "## Goal\n\n[PLACEHOLDER] "));
  const b = build(root);
  assert.notEqual(b.code, 0);
  assert.match(b.out, /PLACEHOLDER/);
});

test("a renamed program keeps its id and link, and its old title still finds it", () => {
  const root = makeFixture(["using-toys-the-right-way"]);
  const { data } = readProgram(root, "using-toys-the-right-way");
  assert.equal(data.id, "prog-using-toys-the-right-way-001");
  assert.equal(data.title, "Exploring new ways to play");
  assert.deepEqual(data.formerTitles, ["Using Toys the Right Way"]);
  const b = build(root);
  assert.equal(b.code, 0, b.out);
  assert.match(b.read("programs/using-toys-the-right-way.html"), /<h1>Exploring new ways to play<\/h1>/);
  assert.match(b.read("index.html"), /data-search="[^"]*Using Toys the Right Way/);
  assert.match(b.read("report.html"), /data-former="Using Toys the Right Way"/);
  const json = JSON.parse(b.read("programs.json"));
  assert.deepEqual(json.programs[0].formerTitles, ["Using Toys the Right Way"]);
});

test("the Report page tells users what is shared and what pasted text is kept", () => {
  const root = makeFixture(["toothbrushing"]);
  const report = build(root).read("report.html");
  assert.match(report, /Sharing sends a link with only the program names/);
  assert.match(report, /your text is not shown again, saved, put in links or sent anywhere/);
  assert.match(report, /<strong>Program names only\.<\/strong>/);
  assert.match(report, /textarea id="paste-text" aria-describedby="paste-warning paste-help" autocomplete="off"/);
});

test("the public build has SEO files, canonical links and a root-relative 404 page", () => {
  const root = makeFixture(["toothbrushing", "using-toys-the-right-way"]);
  markSyntheticReviewed(root, "toothbrushing");
  const b = build(root, false);
  assert.equal(b.code, 0, b.out);
  const site = "https://www.abaprogramlibrary.com";
  assert.match(b.read("robots.txt"), new RegExp(`Allow: /\\n\\nSitemap: ${site}/sitemap.xml`));
  const sitemap = b.read("sitemap.xml");
  assert.match(sitemap, new RegExp(`<loc>${site}/</loc>`));
  assert.match(sitemap, new RegExp(`<loc>${site}/programs/toothbrushing.html</loc><lastmod>2000-01-01</lastmod>`));
  assert.doesNotMatch(sitemap, /using-toys-the-right-way|saved\.html|404\.html/);
  const page = b.read("programs/toothbrushing.html");
  assert.match(page, new RegExp(`<link rel="canonical" href="${site}/programs/toothbrushing.html">`));
  assert.match(page, /<meta property="og:image" content="https:\/\/www\.abaprogramlibrary\.com\/assets\/social-card\.png">/);
  assert.doesNotMatch(page, /name="robots"/);
  assert.match(b.read("index.html"), new RegExp(`<link rel="canonical" href="${site}/">`));
  const notFound = b.read("404.html");
  assert.match(notFound, /href="\/assets\/style\.css\?v=[0-9a-f]{10}"/);
  assert.match(notFound, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(notFound, /aba-program-library\//);
  assert.match(b.read("privacy.html"), /No accounts and no cookies/);
  assert.match(b.read("about.html"), /<a href="mailto:/);
  assert.doesNotMatch(b.read("about.html"), /\]\(mailto:/);
  const methods = b.read("how-programs-are-made.html");
  assert.match(methods, /no independent or peer review/);
  assert.match(methods, /Use of AI tools/);
  assert.match(methods, /personally reviews every program before it is published/);
  assert.doesNotMatch(methods, /Claude|Anthropic/);
  assert.match(methods, /\d+ different sources/);
  assert.match(sitemap, /how-programs-are-made\.html/);
  assert.match(b.read("about.html"), /href="how-programs-are-made\.html"/);
  assert.match(page, /href="\.\.\/how-programs-are-made\.html"/);
});

test("preview builds are never indexed", () => {
  const root = makeFixture(["toothbrushing"]);
  const b = build(root, true);
  assert.equal(b.code, 0, b.out);
  assert.equal(b.read("robots.txt"), "User-agent: *\nDisallow: /\n");
  assert.ok(!existsSync(join(root, "out/sitemap.xml")));
  assert.match(b.read("index.html"), /<meta name="robots" content="noindex">/);
});

test("the program header keeps Share and Save together (no stray closing tag)", () => {
  const root = makeFixture(["toothbrushing"]);
  const html = build(root).read("programs/toothbrushing.html");
  const bar = html.slice(html.indexOf('<div class="nav-bar">'), html.indexOf("<main"));
  assert.equal((bar.match(/<span\b/g) || []).length, (bar.match(/<\/span>/g) || []).length);
  assert.match(bar, /<\/span>\s*<button class="bookmark"[^]*<\/button>\s*<\/span>\s*<\/div>/);
});

test("the methods page is accurate about unconfirmed study details and re-reviews", () => {
  const root = makeFixture(["toothbrushing", "greetings"]);
  markSyntheticReviewed(root, "toothbrushing");
  markSyntheticReviewed(root, "greetings");
  for (const [slug, reviewHistory] of [["toothbrushing", [{ version: "0.0.1", reviewedBy: "Test Reviewer, BCBA", reviewedDate: "1999-12-01" }]], ["greetings", undefined]]) {
    const { data, body } = readProgram(root, slug);
    delete data.reviewHistory; // review fields are not part of the fingerprint
    writeProgram(root, slug, { ...data, ...(reviewHistory ? { reviewHistory } : {}) }, body);
  }
  const b = build(root, false);
  assert.equal(b.code, 0, b.out);
  const html = b.read("how-programs-are-made.html");
  assert.doesNotMatch(html, /or a study detail marked unconfirmed/);
  assert.match(html, /does <strong>not<\/strong> refuse a detail written out as &quot;not confirmed from the full text&quot;/);
  assert.match(html, /January 1, 2000:<\/strong> 2 programs \(1 reviewed for the first time, 1 reviewed again after a change\)/);
  assert.match(html, /Reviewed again after a change \(1\)<\/summary>[^]*version 0\.0\.1 on 1999-12-01; now/);
  assert.match(html, /Reviewed once so far \(1\)/);
  assert.match(html, /How long each review took is not recorded/);
});
