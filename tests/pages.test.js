// Pages added for the December 19, 2026 brief: Contribute, attribution, display settings,
// corrections with program ID and version, honest request status, no guessed GitHub links.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { makeFixture, markSyntheticReviewed, run } from "./fixture.js";

function built() {
  const root = makeFixture(["handwashing"]);
  markSyntheticReviewed(root, "handwashing");
  const r = run(root, "build-site.js", ["--out", "out"]);
  assert.equal(r.code, 0, r.out);
  return (f) => readFileSync(join(root, "out", f), "utf8");
}

test("Contribute page exists, is linked from every page footer, and names no reviewer who hasn't joined", () => {
  const read = built();
  const c = read("contribute.html");
  assert.match(c, /How a contribution is handled/);
  assert.match(c, /None has happened yet/);
  assert.match(c, /Never send anything that could identify a client/);
  assert.match(read("index.html"), /href="contribute.html">Contribute</);
  assert.match(read("sitemap.xml"), /contribute\.html/);
});

test("program pages have Copy attribution with title, version, URL, licence and a change statement", () => {
  const read = built();
  const page = read("programs/handwashing.html");
  const m = page.match(/data-copy="([^"]*)" data-copy-label="Copy attribution"/);
  assert.ok(m, "Copy attribution button");
  const text = m[1].replace(/&quot;/g, '"');
  assert.match(text, /"Test fixture Handwashing" \(version [0-9.]+\), ABA Program Library contributors, https:\/\/www\.abaprogramlibrary\.com\/programs\/handwashing\.html\. Licensed under CC BY 4\.0 \(https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/\)\. Changes: \[describe/);
  assert.match(page, /href="\.\.\/about\.html#display-settings"/);
});

test("the content licence page adds a helper above the full, unchanged licence text", () => {
  const read = built();
  const page = read("license-content.html");
  assert.ok(page.indexOf("how to give credit") < page.indexOf("license-text"));
  const licence = readFileSync(join(process.cwd(), "LICENSE-CONTENT"), "utf8");
  const firstLine = licence.split("\n").find((l) => l.trim()).trim();
  assert.ok(page.includes(firstLine.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;")), "full licence text kept");
});

test("corrections carry the program ID and version; the request page never claims a message was sent", () => {
  const read = built();
  const page = read("programs/handwashing.html");
  const href = decodeURIComponent((page.match(/href="(mailto:[^"]*)"[^>]*>[^<]*<svg[^]*?Report a problem/) || page.match(/href="(mailto:[^"]*Correction[^"]*)"/))[1].replace(/&amp;/g, "&"));
  assert.match(href, /Program ID: prog-handwashing/);
  assert.match(href, /Version: [0-9.]+/);
  const req = read("request.html");
  assert.match(req, /posted only when you submit it there/);
  assert.doesNotMatch(req, /has been sent|was sent|request sent/i);
  assert.ok(req.indexOf("Don't include names") < req.indexOf('name="what"'), "privacy warning comes before the free-text fields");
});

test("About has the display settings and the founder introduction; GitHub links and the email address are both shown", () => {
  const read = built();
  const about = read("about.html");
  assert.match(about, /id="display-settings"/);
  assert.match(about, /id="show-tags"/);
  assert.match(about, /id="compact-setting"/);
  assert.match(about, /not affiliated with or endorsed by them/);
  assert.match(about, /I'm Juan Prado, a Board Certified Behavior Analyst/);
  assert.doesNotMatch(about, /clinical director/i);
  for (const f of ["index.html", "about.html", "contribute.html", "programs/handwashing.html"]) assert.match(read(f), /github\.com\/pradoje\/aba-program-library/, f);
  for (const f of ["about.html", "contribute.html", "programs/handwashing.html"]) assert.match(read(f), /href="mailto:abaprogramlibrary@gmail\.com/, f);
});

test("pages load the stylesheet and scripts by content fingerprint, so an old cached copy is never reused", () => {
  const read = built();
  for (const f of ["request.html", "programs/handwashing.html"]) {
    for (const name of ["style.css", "search.js", "site.js"]) {
      const v = createHash("sha256").update(read(`assets/${name}`)).digest("hex").slice(0, 10);
      assert.ok(read(f).includes(`assets/${name}?v=${v}"`), `${f}: ${name}`);
    }
  }
});

test("App support page and the app's privacy section are published for the App Store listing", () => {
  const read = built();
  assert.match(read("support.html"), /href="mailto:abaprogramlibrary@gmail\.com/);
  assert.match(read("support.html"), /not medical advice/);
  assert.match(read("privacy.html"), /The app collects no personal information/);
});
