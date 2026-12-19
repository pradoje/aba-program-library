// Review-status helpers shared by validate.js, review-hash.js and the builds.
//
// A program's approval covers one exact version of its content. The fingerprint below is taken
// over everything a reader sees (front matter and body), leaving out the review fields themselves
// and the unpublished "Notes for reviewers". If any of that content changes after a review, the
// fingerprint changes too, and validate.js refuses to keep the program marked "reviewed".

import { createHash } from "node:crypto";

// "release" is a publishing decision, not content: moving a program between launch and backlog
// does not change what a reviewer approved.
const REVIEW_FIELDS = new Set(["release", "status", "reviewedBy", "reviewedDate", "reviewedContentHash", "reviewHistory", "additionalReviews", "version"]);

const stable = (v) =>
  Array.isArray(v)
    ? v.map(stable)
    : v && typeof v === "object"
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])]))
      : v;

/// Body without the unpublished reviewer notes, with line endings and trailing spaces normalized.
export function publishedBody(body) {
  const text = body.replace(/\r\n/g, "\n");
  const i = text.search(/^## Notes for reviewers\s*$/m);
  return (i < 0 ? text : text.slice(0, i)).replace(/[ \t]+$/gm, "").trim();
}

export function contentHash(data, body) {
  const fields = Object.fromEntries(Object.entries(data).filter(([k]) => !REVIEW_FIELDS.has(k)));
  return createHash("sha256")
    .update(JSON.stringify(stable(fields)) + "\n" + publishedBody(body))
    .digest("hex")
    .slice(0, 16);
}

/// Review markers that must never reach a published page or the app: unresolved template
/// placeholders and reviewer-only markers.
export const PLACEHOLDER_RE = /\[(?:PLACEHOLDER|REVIEW)\b[^\]]*\]?/;
