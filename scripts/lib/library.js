// Library-wide settings (library.yml): whether the GitHub repository is public, its URL, and the
// website's contact address. One file, read by the website build and copied into programs.json
// for the app, so the site and the app follow the same public/private setting.

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { load as yamlLoad } from "js-yaml";
import { isIsoDate } from "./reviewers.js";

export const LIBRARY_FILE = "library.yml";
const EMAIL_RE = /^[^\s@<>()[\]]+@[^\s@<>()[\]]+\.[a-z]{2,}$/i;

/// How to credit the library. Shown in README, the website's About page, the app's About screen
/// and the PDF footer; keep the four in step (tests/library.test.js checks the site and README).
export const CREDIT_TEXT =
  "Adapted from the ABA Program Library, licensed under CC BY 4.0. Name the program and its version, " +
  "say what you changed, and keep the line \"Run under the supervision of a BCBA.\"";

/// Returns { settings, errors }. settings: { repositoryPublic, repositoryURL, contactEmail, siteURL, donateURL, reReviewStarted }.
/// SITE_CONTACT_EMAIL and SITE_URL (environment) override contactEmail and siteUrl for the website.
export function loadLibrarySettings(root, env = process.env) {
  const errors = [];
  const file = join(root, LIBRARY_FILE);
  let data = {};
  if (existsSync(file)) {
    try {
      data = yamlLoad(readFileSync(file, "utf8")) || {};
    } catch (e) {
      errors.push(`${LIBRARY_FILE}: not valid YAML (${e.message.split("\n")[0]})`);
    }
  }
  const repo = data.repository || {};
  if (repo.public !== undefined && typeof repo.public !== "boolean") errors.push(`${LIBRARY_FILE}: repository.public must be true or false`);
  const repositoryPublic = repo.public === true;
  const repositoryURL = typeof repo.url === "string" ? repo.url.replace(/\/+$/, "") : null;
  if (repositoryPublic && !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(repositoryURL || "")) {
    errors.push(`${LIBRARY_FILE}: repository.url must be https://github.com/<owner>/<repo> when repository.public is true`);
  }
  const raw = (env.SITE_CONTACT_EMAIL ?? data.contactEmail ?? "").toString().trim();
  let contactEmail = null;
  if (raw) {
    if (EMAIL_RE.test(raw)) contactEmail = raw;
    else errors.push(`contact email "${raw}" is not an email address (${env.SITE_CONTACT_EMAIL ? "SITE_CONTACT_EMAIL" : LIBRARY_FILE})`);
  }
  const rawSite = (env.SITE_URL ?? data.siteUrl ?? "").toString().trim().replace(/\/+$/, "");
  let siteURL = null;
  if (rawSite) {
    if (/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i.test(rawSite)) siteURL = rawSite;
    else errors.push(`site address "${rawSite}" must look like https://www.example.com (${env.SITE_URL ? "SITE_URL" : LIBRARY_FILE})`);
  }
  const rawDonate = (data.donateUrl ?? "").toString().trim();
  let donateURL = null;
  if (rawDonate) {
    if (/^https:\/\/[^\s"'<>]+$/i.test(rawDonate)) donateURL = rawDonate;
    else errors.push(`${LIBRARY_FILE}: donateUrl "${rawDonate}" must be an https:// address`);
  }
  const reReviewStarted = data.reReviewStarted || null;
  if (reReviewStarted && !isIsoDate(reReviewStarted)) errors.push(`${LIBRARY_FILE}: reReviewStarted must be a quoted YYYY-MM-DD date`);
  return { settings: { repositoryPublic, repositoryURL: repositoryPublic ? repositoryURL : null, contactEmail, siteURL, donateURL, reReviewStarted }, errors };
}

/// A mailto: link with a subject and an optional body.
export function mailto(email, subject, body = "") {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ""}`;
}

/// The `library` block of programs.json: the same public/private setting for the app, and both
/// licence texts so the app can show them without linking to the repository.
/// A licence file's text for publishing. An unfilled "[PLACEHOLDER: ...] and" in the copyright
/// line (the copyright holder is still to be chosen) is left out rather than published.
export function licenseText(root, file) {
  return readFileSync(join(root, file), "utf8").replace(/\[PLACEHOLDER[^\]]*\]\s*(and\s+)?/g, "");
}

export function libraryIndexBlock(root, settings) {
  return {
    repositoryPublic: settings.repositoryPublic,
    ...(settings.repositoryURL ? { repositoryURL: settings.repositoryURL } : {}),
    credit: CREDIT_TEXT,
    licenses: [
      { id: "content", title: "Content licence (CC BY 4.0)", text: licenseText(root, "LICENSE-CONTENT") },
      { id: "code", title: "Code licence (MIT)", text: licenseText(root, "LICENSE") },
    ],
  };
}
