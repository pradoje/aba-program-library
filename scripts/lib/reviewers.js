// Reviewers file (reviewers.yml at the repo root): who can approve programs, and how a reviewer
// is shown. Shared by validate.js, approve.js and the builds.

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { load as yamlLoad } from "js-yaml";

export const REVIEWERS_FILE = "reviewers.yml";
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/// "Jane Doe, BCBA": the exact text a program's reviewedBy must contain.
export const reviewerLabel = (r) => `${r.name}, ${r.credential}`;

/// "Jane Doe, BCBA (BACB certification 1-00-00000)"
export const reviewerWithCertification = (r) =>
  `${reviewerLabel(r)} (${r.certifyingBody || "BACB"} certification ${r.certificationNumber})`;

/// Reads and checks the reviewers file. Returns { reviewers, errors }.
export function loadReviewers(root) {
  const file = join(root, REVIEWERS_FILE);
  if (!existsSync(file)) return { reviewers: [], errors: [`${REVIEWERS_FILE} is missing`] };
  let data;
  try {
    data = yamlLoad(readFileSync(file, "utf8"));
  } catch (e) {
    return { reviewers: [], errors: [`${REVIEWERS_FILE} is not valid YAML: ${e.message.split("\n")[0]}`] };
  }
  const list = Array.isArray(data?.reviewers) ? data.reviewers : null;
  if (!list) return { reviewers: [], errors: [`${REVIEWERS_FILE} needs a "reviewers:" list`] };
  const errors = [];
  const seen = new Set();
  const reviewers = [];
  list.forEach((r, i) => {
    const where = `${REVIEWERS_FILE} entry ${i + 1}`;
    for (const k of ["id", "name", "credential", "certificationNumber"]) {
      if (typeof r?.[k] !== "string" || !r[k].trim()) errors.push(`${where}: "${k}" is required (as text)`);
    }
    if (typeof r?.id === "string" && !ID.test(r.id)) errors.push(`${where}: id "${r.id}" must be lowercase-with-hyphens`);
    if (/PLACEHOLDER|pending/i.test(JSON.stringify(r))) errors.push(`${where}: placeholders are not allowed`);
    if (r?.id && seen.has(r.id)) errors.push(`${where}: id "${r.id}" is used twice`);
    if (r?.id) seen.add(r.id);
    reviewers.push({
      id: r?.id, name: r?.name, credential: r?.credential,
      certifyingBody: r?.certifyingBody || "BACB", certificationNumber: r?.certificationNumber,
      // true for a reviewer who also maintains the library (and so helped develop the programs
      // they review). Their approval is never shown as an independent review.
      maintainer: r?.maintainer === true,
    });
  });
  return { reviewers, errors };
}

/// The reviewer whose label matches `reviewedBy` exactly, or null.
export const findReviewer = (reviewers, reviewedBy) =>
  reviewers.find((r) => reviewerLabel(r) === String(reviewedBy).trim()) || null;

/// True for a real calendar date written YYYY-MM-DD (rejects 2026-02-30).
export function isIsoDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
