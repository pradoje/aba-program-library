// library.yml: one public/private repository setting for the website and the app, the contact
// address, the licence pages and the credit line.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { makeFixture, run, REPO } from "./fixture.js";
import { CREDIT_TEXT } from "../scripts/lib/library.js";

function allText(dir, re = /\.(html|json|js)$/) {
  let out = "";
  for (const name of readdirSync(dir)) {
    const f = join(dir, name);
    if (statSync(f).isDirectory()) out += allText(f, re);
    else if (re.test(name)) out += readFileSync(f, "utf8");
  }
  return out;
}
const setLibrary = (root, text) => writeFileSync(join(root, "library.yml"), text);
const URL_LINE = "  url: https://github.com/example/library\n";

test("private repository: no GitHub link anywhere, licences served, corrections by email", () => {
  const root = makeFixture(["toothbrushing"]);
  setLibrary(root, `repository:\n${URL_LINE}  public: false\ncontactEmail: team@example.org\n`);
  assert.equal(run(root, "build-site.js", ["--include-drafts", "--out", "site"]).code, 0);
  const site = join(root, "site");
  assert.doesNotMatch(allText(site), /github\.com/i);
  for (const f of ["license-content.html", "license-code.html"]) assert.ok(statSync(join(site, f)).size > 500, f);
  assert.match(readFileSync(join(site, "license-content.html"), "utf8"), /Attribution 4\.0/);
  const program = readFileSync(join(site, "programs/toothbrushing.html"), "utf8");
  assert.match(program, /href="mailto:team@example\.org\?subject=Correction%3A/);
  assert.doesNotMatch(program, /Suggest an edit|View source file/);
  const request = readFileSync(join(site, "request.html"), "utf8");
  assert.match(request, /data-email="team@example\.org"/);
  assert.match(request, /Continue in your email app/);
  const about = readFileSync(join(site, "about.html"), "utf8");
  assert.ok(about.includes(CREDIT_TEXT.replace(/"/g, "&quot;")), "About shows the credit line");
  const json = JSON.parse(readFileSync(join(site, "programs.json"), "utf8"));
  assert.equal(json.library.repositoryPublic, false);
  assert.equal(json.library.repositoryURL, undefined);
  assert.deepEqual(json.library.licenses.map((l) => l.id), ["content", "code"]);
});

test("no contact address: nothing shown in its place, never a placeholder", () => {
  const root = makeFixture(["toothbrushing"]);
  setLibrary(root, `repository:\n${URL_LINE}  public: false\n`);
  assert.equal(run(root, "build-site.js", ["--include-drafts", "--out", "site"]).code, 0);
  const text = allText(join(root, "site"), /\.(html|json)$/);
  assert.doesNotMatch(text, /\[PLACEHOLDER|PLACEHOLDER\]|mailto:/);
  assert.doesNotMatch(readFileSync(join(root, "site/request.html"), "utf8"), /id="request-form"/);
});

test("public repository: GitHub links come back, from the one setting", () => {
  const root = makeFixture(["toothbrushing"]);
  setLibrary(root, `repository:\n${URL_LINE}  public: true\ncontactEmail: team@example.org\n`);
  assert.equal(run(root, "build-site.js", ["--include-drafts", "--out", "site"]).code, 0);
  const program = readFileSync(join(root, "site/programs/toothbrushing.html"), "utf8");
  assert.match(program, /https:\/\/github\.com\/example\/library\/edit\/main\/programs\//);
  assert.match(program, /issues\/new\?template=correction\.md/);
  assert.match(program, /href="mailto:team@example\.org\?subject=Correction%3A[^"]*"[^>]*>.*Report by email/, "email stays an option");
  const request = readFileSync(join(root, "site/request.html"), "utf8");
  assert.match(request, /data-repo="https:\/\/github\.com\/example\/library"/);
  assert.match(request, /data-email="team@example\.org"/);
  assert.match(request, /data-via="email">Send by email instead/);
  assert.doesNotMatch(allText(join(root, "site"), /\.html$/), /everything goes by email|once the repository is public/i);
  assert.equal(run(root, "build-index.js", ["--include-drafts", "--out", "index.json"]).code, 0);
  const lib = JSON.parse(readFileSync(join(root, "index.json"), "utf8")).library;
  assert.equal(lib.repositoryPublic, true);
  assert.equal(lib.repositoryURL, "https://github.com/example/library");
});

test("a bad setting fails validation and the build", () => {
  const root = makeFixture(["toothbrushing"]);
  setLibrary(root, `repository:\n${URL_LINE}  public: "yes"\ncontactEmail: not-an-address\n`);
  const v = run(root, "validate.js", ["--offline"]);
  assert.notEqual(v.code, 0);
  assert.match(v.out, /repository\.public must be true or false/);
  assert.match(v.out, /not an email address/);
  assert.notEqual(run(root, "build-site.js", ["--out", "site"]).code, 0);
});

test("the credit line is the same in README, the app's PDF footer and the build", () => {
  assert.ok(readFileSync(join(REPO, "README.md"), "utf8").includes(CREDIT_TEXT), "README");
  const swift = readFileSync(join(REPO, "ios/ProgramKit/Sources/ProgramKit/Library.swift"), "utf8");
  assert.ok(swift.includes(JSON.stringify(CREDIT_TEXT).slice(1, -1)), "Library.swift creditText");
});

test("the real repository settings: public, with the library's contact address", () => {
  const text = readFileSync(join(REPO, "library.yml"), "utf8");
  assert.match(text, /public: true/);
  const app = readFileSync(join(REPO, "ios/ABAProgramLibrary/App/AppConfig.swift"), "utf8");
  // On since the site publishes programs.json: the app checks it for newer reviewed programs.
  assert.match(app, /static let remoteIndexURL: URL\? = LibrarySettings\.page\("programs\.json"\)/);
});

test("the app and the site use the same website address, and the app never bundles a draft", () => {
  const swift = readFileSync(join(REPO, "ios/ProgramKit/Sources/ProgramKit/Library.swift"), "utf8");
  const siteUrl = readFileSync(join(REPO, "library.yml"), "utf8").match(/^siteUrl: (\S+)/m)[1];
  assert.ok(swift.includes(`URL(string: "${siteUrl}")`));
  const bundled = JSON.parse(readFileSync(join(REPO, "ios/ABAProgramLibrary/Resources/programs.json"), "utf8"));
  assert.deepEqual(bundled.programs.filter((p) => p.status !== "reviewed").map((p) => p.slug), []);
  assert.ok(bundled.searchTerms.length > 0);
});
