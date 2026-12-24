// Browser checks for the Report page and program pages, with synthetic data only.
// Needs Playwright (not a project dependency): run with `node tests/browser/report-checks.mjs`
// where Playwright and Chromium are installed. Prints one line per check and exits 1 on failure.

import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname } from "node:path";
import { makeFixture, markSyntheticReviewed, setRelease, run } from "../fixture.js";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch { console.log("SKIP: Playwright is not installed."); process.exit(0); }

const SHOTS = process.env.SHOTS_DIR || null;
const root = makeFixture(["handwashing", "using-toys-the-right-way", "accepting-no-and-waiting", "toothbrushing", "matching", "finding-items", "asking-for-help", "emotions", "fasteners"]);
// Not published in this build: search and Paste a list may only say they are in development.
for (const slug of ["emotions", "fasteners"]) setRelease(root, slug, "backlog");
markSyntheticReviewed(root, "handwashing");
const b = run(root, "build-site.js", ["--include-drafts", "--out", "out"]);
if (b.code) { console.error(b.out); process.exit(1); }
const OUT = join(root, "out");

const requests = [];
const server = createServer((req, res) => {
  requests.push(req.url);
  const f = join(OUT, decodeURIComponent(req.url.split("?")[0]).replace(/\/$/, "/index.html"));
  if (!existsSync(f)) { res.writeHead(404); return res.end(); }
  const type = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" }[extname(f)] || "application/octet-stream";
  res.writeHead(200, { "content-type": type });
  res.end(readFileSync(f));
}).listen(0);
const BASE = `http://localhost:${server.address().port}/`;

const CLIENT = "Jordan Fakeperson";
const NOTE = "made-up note: 3 tantrums at recess";
let failures = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`); if (!ok) failures++; };

const browser = await chromium.launch();
try {
  // ---------- Paste privacy ----------
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const outbound = [];
  page.on("request", (r) => { if (!r.url().startsWith(BASE)) outbound.push(r.url()); });
  await page.goto(BASE + "report.html");
  await page.click('[data-open="paste"]');
  await page.fill("#paste-text", [CLIENT, NOTE, "Handwashing", "Using Toys the Right Way"].join("\n"));
  const reqBefore = requests.length;
  await page.click("#paste-add");
  const previewText = await page.textContent("#paste-preview");
  const taAfterCheck = await page.inputValue("#paste-text");
  check("paste box emptied as soon as the list is checked", taAfterCheck === "");
  check("preview refers to lines by number, never echoes them", /Line 1/.test(previewText) && !/Fakeperson|tantrum/.test(previewText), previewText.slice(0, 120));
  check("preview counts ready and left-out lines", /2 ready to add · 0 to choose · 2 left out/.test(previewText), previewText.slice(0, 80));
  const storedBeforeConfirm = await page.evaluate(() => localStorage.getItem("aba.report"));
  check("nothing is added before confirming", !storedBeforeConfirm || storedBeforeConfirm === "[]", storedBeforeConfirm);
  await page.click("#paste-confirm");
  const stored = await page.evaluate(() => JSON.stringify(Object.assign({}, localStorage)) + JSON.stringify(Object.assign({}, sessionStorage)));
  const ta = await page.inputValue("#paste-text");
  const result = await page.textContent("#paste-result");
  const html = await page.content();
  // "tantrum" itself is a search term in the page's index, so look for it in what is shown.
  const shownText = await page.evaluate(() => document.body.innerText);
  const list = await page.evaluate(() => JSON.parse(localStorage.getItem("aba.report")));
  check("paste keeps only matched programs (old title matched)", JSON.stringify(list) === '["handwashing","using-toys-the-right-way"]', JSON.stringify(list));
  check("pasted client text not in browser storage", !stored.includes("Fakeperson") && !stored.includes("tantrum"));
  check("paste box emptied", ta === "");
  check("unmatched text not echoed on the page", !html.includes("Fakeperson") && !html.includes(NOTE) && !shownText.includes("tantrum"), result);
  check("result tells how many programs were added", /Added 2 programs/.test(result), result);
  check("paste sent no network requests", requests.length === reqBefore && outbound.length === 0, outbound.join(", "));

  await page.keyboard.press("Escape");
  const share = await page.evaluate(() => {
    let url = null;
    const orig = navigator.clipboard && navigator.clipboard.writeText;
    return new Promise((resolve) => {
      if (navigator.clipboard) navigator.clipboard.writeText = (t) => { url = t; resolve(url); return Promise.resolve(); };
      document.querySelector("[data-share-toggle]").click();
      document.querySelector("[data-copy-link]").click();
      setTimeout(() => resolve(url), 500);
    });
  });
  check("share link carries only program slugs", !!share && /report\.html\?p=handwashing,using-toys-the-right-way$/.test(share) && !/Fakeperson|tantrum/i.test(share), share);

  // Error path: saving throws, nothing is kept.
  await page.keyboard.press("Escape");
  await page.click('[data-open="paste"]');
  await page.evaluate(() => { const s = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new Error("boom"); }; window.__restore = () => (Storage.prototype.setItem = s); });
  await page.fill("#paste-text", CLIENT + "\nMatching");
  await page.click("#paste-add");
  if (await page.$("#paste-confirm")) await page.click("#paste-confirm");
  const ta2 = await page.inputValue("#paste-text");
  const stored2 = await page.evaluate(() => { window.__restore(); return JSON.stringify(Object.assign({}, localStorage)); });
  check("error path: paste box emptied and client text not stored", ta2 === "" && !stored2.includes("Fakeperson"));
  await page.keyboard.press("Escape");

  // The five-line paste from the public review: four exact matches, FCT needs a choice.
  await page.evaluate(() => localStorage.setItem("aba.report", "[]"));
  await page.reload();
  await page.click('[data-open="paste"]');
  await page.fill("#paste-text", "Handwashing\nMatching\nReceptive ID\nBrushing teeth\nFCT");
  await page.click("#paste-add");
  const five = await page.textContent("#paste-preview");
  check("five-line paste: 4 ready, 1 to choose", /4 ready to add · 1 to choose · 0 left out/.test(five), five.slice(0, 90));
  check("FCT row explains it is not a complete FCT plan", /None of them is a complete FCT plan/.test(five));
  await page.click("#paste-confirm");
  await page.keyboard.press("Escape");
  const fiveList = await page.evaluate(() => JSON.parse(localStorage.getItem("aba.report")));
  check("five-line paste adds the 4 confirmed programs only", JSON.stringify(fiveList) === '["handwashing","matching","finding-items","toothbrushing"]', JSON.stringify(fiveList));
  // A weaker match and a typo need a choice; a program in development is only named.
  await page.click('[data-open="paste"]');
  await page.fill("#paste-text", "Mand for help\nToothbrsh\nShoe tying");
  await page.click("#paste-add");
  const weak = await page.textContent("#paste-preview");
  check("weaker matches are offered, not added", /0 ready to add · 2 to choose · 1 left out/.test(weak) && /Asking for Help/.test(weak) && /In development, not available yet: Fasteners/.test(weak), weak.slice(0, 90));
  await page.click("#paste-confirm");
  check("confirming without choosing adds nothing", (await page.evaluate(() => JSON.parse(localStorage.getItem("aba.report")).length)) === 4);
  await page.keyboard.press("Escape");
  // Duplicates are flagged, not added twice.
  await page.click('[data-open="paste"]');
  await page.fill("#paste-text", "Matching\n- matching\n2) Handwashing");
  await page.click("#paste-add");
  const dup = await page.textContent("#paste-preview");
  check("duplicates are shown as already listed", /already in this set/.test(dup) && /0 ready to add/.test(dup), dup.slice(0, 90));
  await page.keyboard.press("Escape");
  // Clear, then undo.
  await page.click("#report-clear");
  await page.click("#report-undo-button");
  const undone = await page.evaluate(() => JSON.parse(localStorage.getItem("aba.report")).length);
  check("clear list can be undone", undone === 4, String(undone));
  await page.evaluate(() => localStorage.setItem("aba.report", JSON.stringify(["handwashing", "using-toys-the-right-way"])));

  // Reload: still only slugs.
  await page.reload();
  check("after reload, no client text anywhere on the page", !(await page.content()).includes("Fakeperson"));

  // Report contents: each program shows title, version and status in text.
  const articles = await page.$$eval(".report-program:not([hidden])", (as) => as.map((a) => a.innerText));
  check("two programs shown", articles.length === 2, String(articles.length));
  check("reviewed fixture shows reviewed status in words", /Status: BCBA reviewed · 1 reviewer \(version/.test(articles[0]));
  check("pending program shows pending status in words", /Status: Draft, BCBA review pending/.test(articles[1]));
  check("each program shows the supervision line and safety note", articles.every((a) => /Run under the supervision of a BCBA\./.test(a) && /Safety and stopping:/.test(a)));
  check("renamed program shows its new title", /Exploring new ways to play/.test(articles[1]));

  // Print preview (print media): status survives in black text.
  await page.emulateMedia({ media: "print" });
  const printText = await page.evaluate(() => document.body.innerText);
  check("print keeps both review statuses", /BCBA reviewed · 1 reviewer \(version/.test(printText) && /Draft, BCBA review pending/.test(printText));
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.pdf({ path: join(SHOTS, "report-print.pdf") }); }
  await page.emulateMedia({ media: "screen" });

  // Decorative bullets out of the accessibility tree.
  await page.goto(BASE + "report.html");
  const snap = await page.locator("body").ariaSnapshot();
  check("no decorative '•' in the accessibility tree", !snap.includes("•"));

  // ---------- Fresh session: shared link and old saved entry ----------
  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  await p2.goto(share);
  const l2 = await p2.evaluate(() => JSON.parse(localStorage.getItem("aba.report") || "[]"));
  check("shared link reopens the same list in a fresh session", JSON.stringify(l2) === '["handwashing","using-toys-the-right-way"]');
  check("reopened link shows statuses", /Draft, BCBA review pending/.test(await p2.evaluate(() => document.body.innerText)));
  const ctx3 = await browser.newContext();
  const p3 = await ctx3.newPage();
  await p3.goto(BASE + "report.html");
  await p3.evaluate(() => { localStorage.setItem("aba.report", '["using-toys-the-right-way"]'); localStorage.setItem("aba.saved", '["using-toys-the-right-way"]'); });
  await p3.reload();
  check("old saved Report entry opens the renamed program", /Exploring new ways to play/.test(await p3.locator(".report-program:not([hidden])").innerText()));
  await p3.goto(BASE + "saved.html");
  check("old bookmark shows the renamed program", /Exploring new ways to play/.test(await p3.evaluate(() => document.body.innerText)));
  await p3.goto(BASE + "report.html?p=using-toys-the-right-way");
  check("old share link for the renamed program works", /Exploring new ways to play/.test(await p3.locator(".report-program:not([hidden])").innerText()));
  await p3.goto(BASE + "index.html?q=" + encodeURIComponent("using toys the right way"));
  const visible = await p3.$$eval(".program-card", (cs) => cs.filter((c) => !c.hidden && c.offsetParent).map((c) => c.dataset.slug));
  check("searching the old title finds the renamed program", visible.includes("using-toys-the-right-way"), visible.join(","));

  // ---------- Keyboard ----------
  const k = await (await browser.newContext()).newPage();
  await k.goto(BASE + "index.html");
  await k.focus("#q");
  await k.keyboard.type("wash");
  const label = await k.textContent("#result-label");
  check("keyboard search updates the announced result count", /^1 program/.test(label), label);
  // Search regressions on the built page.
  for (const [q, slug] of [["brushing teeth", "toothbrushing"], ["tooth brushing", "toothbrushing"], ["receptive ID", "finding-items"], ["Matching", "matching"]]) {
    await k.goto(BASE + "index.html?q=" + encodeURIComponent(q));
    const first = await k.$$eval("#results .program-card", (cs) => (cs.find((c) => !c.hidden) || {}).dataset?.slug);
    check(`search "${q}" puts ${slug} first`, first === slug, String(first));
  }
  await k.goto(BASE + "index.html?q=FCT");
  const rel = await k.evaluate(() => [document.getElementById("related-wrap").hidden, document.getElementById("related-note").textContent]);
  check("FCT shows labeled related programs", rel[0] === false && /not|None/.test(rel[1]), rel[1]);
  await k.goto(BASE + "index.html?q=toileting");
  const planned = await k.evaluate(() => [document.getElementById("planned-note").hidden, document.getElementById("planned-note").textContent, document.getElementById("empty").hidden]);
  check("toileting says planned, with a request link, and nothing live", planned[0] === false && /planned topic/.test(planned[1]) && planned[2] === true, planned[1]);
  for (const [q, want, dev] of [["emotions", "", "Emotions"], ["shoe tying", "", "Fasteners"], ["toothbrsh", "toothbrushing", ""]]) {
    await k.goto(BASE + "index.html?q=" + encodeURIComponent(q));
    const [first, note, fixed, noResults] = await k.evaluate(() => [
      [...document.querySelectorAll("#results .program-card")].find((c) => !c.hidden)?.dataset.slug || "",
      document.getElementById("planned-note").textContent, document.getElementById("corrected-note").textContent, !document.getElementById("empty").hidden]);
    check(`search "${q}": ${dev ? "says in development, lists nothing" : "corrects the typo and says so"}`,
      first === want && (dev ? note.startsWith("In development, not available yet: ") && note.includes(dev) : /Showing results for “toothbrushing”/.test(fixed)) && !noResults, `${first} ${note}${fixed}`);
  }
  await k.goto(BASE + "index.html");
  await k.selectOption("#skill", "Self-care");
  const bySkill = await k.$$eval("#results .program-card", (cs) => cs.filter((c) => !c.hidden).map((c) => c.dataset.slug).sort().join(","));
  check("skill filter shows only programs with that tag", bySkill === "handwashing,toothbrushing", bySkill);
  await k.goto(BASE + "index.html?design=single-case");
  check("an old study-design link shows every program", /^7 programs/.test(await k.textContent("#result-label")));
  // The program page: collapsed details, jump links, remembered version, handout.
  await k.setViewportSize({ width: 390, height: 844 });
  await k.goto(BASE + "programs/toothbrushing.html");
  const fold = await k.evaluate(() => { const top = (s) => document.querySelector(s).getBoundingClientRect().top; return [top(".program-header .disclaimer"), top("#protocol .jump-links a")]; });
  check("supervision notice and jump links are on the first phone screen", fold.every((y) => y > 0 && y < 800), fold.map(Math.round).join(", "));
  await k.click('#protocol .jump-links a[href="#s-teaching-procedure"]');
  await k.waitForFunction(() => Math.abs(document.getElementById("s-teaching-procedure").getBoundingClientRect().top - 64) < 8, null, { timeout: 3000 }).catch(() => {});
  const stepsTop = await k.evaluate(() => document.getElementById("s-teaching-procedure").getBoundingClientRect().top);
  check("one tap reaches the teaching steps, clear of the top bar", stepsTop >= 48 && stepsTop < 120, String(Math.round(stepsTop)));
  await k.evaluate(() => scrollTo(0, 0));
  await k.click("#tab-simplified");
  await k.goto(BASE + "programs/matching.html");
  check("the next program opens on Simplified after choosing it", (await k.getAttribute("#tab-simplified", "aria-selected")) === "true");
  await k.goto(BASE + "programs/handwashing.html#sources");
  check("a link to Sources wins over the remembered version", (await k.getAttribute("#tab-sources", "aria-selected")) === "true");
  await k.goto(BASE + "programs/handwashing.html#s-teaching-procedure");
  check("a link to a protocol section opens Protocol", (await k.getAttribute("#tab-protocol", "aria-selected")) === "true");
  await k.goto(BASE + "programs/toothbrushing.html");
  await k.evaluate(() => { window.print = () => {}; document.querySelector('.aside-actions [data-print="handout"]').click(); });
  await k.emulateMedia({ media: "print" });
  const handout = await k.evaluate(() => document.body.innerText);
  const toothVersion = readFileSync(join(root, "programs/daily-living/toothbrushing.md"), "utf8").match(/^version: ["']?([^"'\n]+)/m)[1];
  check("handout keeps the safety and stopping rules, version and sources link, without the source list",
    /When not to use this/.test(handout) && /When to stop and tell your BCBA/.test(handout) && handout.includes(`version ${toothVersion}`) && /toothbrushing\.html#sources/.test(handout) && !/Horner, R\. D\./.test(handout));
  await k.emulateMedia({ media: "screen" });
  await k.setViewportSize({ width: 1280, height: 720 });
  await k.goto(BASE + "index.html?q=handwash&domain=Language");
  await k.click("#reset-filters");
  const resetCount = await k.textContent("#result-label");
  check("reset filters shows every program again", /^7 programs/.test(resetCount), resetCount);
  await k.goto(BASE + "programs/using-toys-the-right-way.html");
  await k.focus("#tab-protocol");
  await k.keyboard.press("ArrowRight");
  const sel1 = await k.evaluate(() => document.activeElement.id + ":" + document.activeElement.getAttribute("aria-selected"));
  await k.keyboard.press("ArrowRight");
  const sel2 = await k.evaluate(() => document.activeElement.id + ":" + document.activeElement.getAttribute("aria-selected"));
  check("arrow keys move Protocol → Simplified → Sources", sel1 === "tab-simplified:true" && sel2 === "tab-sources:true", sel1 + " " + sel2);
  const pending = await k.evaluate(() => document.body.innerText);
  check("program page says review pending and never 'Reviewed by pending'", /BCBA review pending/.test(pending) && !/Reviewed by pending/.test(pending));
  await k.goto(BASE + "report.html");
  const opener = k.locator('[data-open="picker"]');
  await opener.focus();
  await k.keyboard.press("Enter");
  const inSheet = await k.evaluate(() => document.activeElement.id);
  check("opening the picker moves focus to its search", inSheet === "picker-q", inSheet);
  await k.keyboard.type("handwash");
  for (let i = 0; i < 40; i++) {
    await k.keyboard.press("Tab");
    if (await k.evaluate(() => document.activeElement.type === "checkbox" && !document.activeElement.closest("[hidden]"))) break;
  }
  await k.keyboard.press("Space");
  const added = await k.evaluate(() => JSON.parse(localStorage.getItem("aba.report") || "[]"));
  check("keyboard adds a program from the picker", added.includes("handwashing"), JSON.stringify(added));
  let escaped = true;
  for (let i = 0; i < 30; i++) {
    await k.keyboard.press("Tab");
    if (!(await k.evaluate(() => !!document.activeElement.closest("#picker")))) { escaped = false; break; }
  }
  check("focus stays inside the open picker", escaped);
  await k.keyboard.press("Escape");
  const back = await k.evaluate(() => [document.getElementById("picker").hidden, document.activeElement.dataset.open]);
  check("Escape closes the picker and returns focus to its button", back[0] === true && back[1] === "picker", JSON.stringify(back));
  const ring = await k.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  check("focused button has a visible focus ring", ring !== "none", ring);

  // ---------- Narrow phone ----------
  const phone = await (await browser.newContext({ viewport: { width: 320, height: 640 } })).newPage();
  for (const path of ["index.html", "report.html?p=handwashing,using-toys-the-right-way", "programs/using-toys-the-right-way.html", "about.html"]) {
    await phone.goto(BASE + path);
    const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`no sideways scrolling at 320 px: ${path}`, overflow <= 1, `${overflow}px`);
    if (SHOTS) await phone.screenshot({ path: join(SHOTS, `phone-${path.split("?")[0].replace(/\W+/g, "-")}.png`), fullPage: false });
  }
} finally {
  await browser.close();
  server.close();
}
console.log(failures ? `${failures} check(s) failed.` : "All browser checks passed.");
process.exit(failures ? 1 : 0);
