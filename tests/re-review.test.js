// The "Being re-reviewed" notice: on for approvals from before the re-review began, gone only
// when a program has a new approval date.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadLibrarySettings } from "../scripts/lib/library.js";
import { makeFixture, markSyntheticReviewed, run } from "./fixture.js";

const SLUG = "toothbrushing";

function pageWith(started) {
  const root = makeFixture([SLUG]);
  markSyntheticReviewed(root, SLUG);
  const reviewed = readFileSync(join(root, "programs/daily-living", `${SLUG}.md`), "utf8").match(/reviewedDate\W+(\d{4}-\d\d-\d\d)/)[1];
  writeFileSync(join(root, "library.yml"), `reReviewStarted: "${started(reviewed)}"\n`);
  const r = run(root, "build-site.js", ["--out", "site"]);
  assert.equal(r.code, 0, r.out);
  return readFileSync(join(root, `site/programs/${SLUG}.html`), "utf8") + readFileSync(join(root, "site/index.html"), "utf8");
}

test("a program approved before the re-review began shows the notice", () => {
  const html = pageWith(() => "2999-01-01");
  assert.match(html, /Being re-reviewed\./);
  assert.match(html, /<\/svg>Being re-reviewed<\/span>/, "the card has the badge");
  assert.match(html, /href="\.\.\/how-programs-are-made\.html#early-approvals">Read why</);
});

test("a program approved on or after that day has no notice", () => {
  assert.doesNotMatch(pageWith((reviewed) => reviewed), /Being re-reviewed(\.|<\/span>)/);
});

test("the start date must be a real date", () => {
  const root = makeFixture([SLUG]);
  writeFileSync(join(root, "library.yml"), 'reReviewStarted: "soon"\n');
  assert.match(loadLibrarySettings(root, {}).errors.join(), /reReviewStarted must be a quoted/);
});
