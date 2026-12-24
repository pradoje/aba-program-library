#!/usr/bin/env node
// Builds the public website into dist/site/ from programs/<domain>/*.md.
//
//   node scripts/build-site.js                     launch programs a BCBA has reviewed (the live site)
//   node scripts/build-site.js --include-drafts    launch programs in any status, drafts marked
//                                                  "BCBA review pending" (previews)
//   node scripts/build-site.js --include-backlog   every program, backlog too (local checks only;
//                                                  never in CI, vercel.json or deploys)
// Which programs are shown is decided in one place: loadPrograms() in scripts/lib/programs.js.
//   node scripts/build-site.js --out <dir>        write somewhere else
//
// No framework and no new dependencies: plain HTML pages, one stylesheet and one small script
// (website/assets/). The layout copies the iOS app: Search (Programs), Browse, Saved and About
// tabs, and a program page with Protocol / Simplified / Sources. Links between pages are relative, so the
// site also works when opened from disk. Canonical links, the sitemap and social-preview tags use the
// full address from library.yml (siteUrl, or SITE_URL), because search engines need absolute URLs.
// Preview builds (--include-drafts, --include-backlog) are marked noindex so they are never indexed.
//
// The site also publishes programs.json (same format as the app's bundled copy) so the app
// can check it for updates later.

import { writeFileSync, mkdirSync, rmSync, cpSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { ROOT, BCBA_HEADING, DOMAIN_ORDER, loadPrograms, loadInDevelopment, loadPublicReviewers, mapProgramText } from "./lib/programs.js";
import { TEACHING_ORDER_NOTE } from "./lib/teaching-order.js";
import { mentionIndex, linkPublished, withoutLabels, IN_DEVELOPMENT } from "./lib/mentions.js";
import { reviewerWithCertification } from "./lib/reviewers.js";
import { sourceEvidenceLine, sourceKind } from "./lib/evidence.js";
import { SKILL_GROUPS } from "./lib/skills.js";
import { PLACEHOLDER_RE } from "./lib/review.js";
import { loadSearchTerms, searchData } from "./lib/search.js";
import { PENDING_OPEN, PENDING_CLOSE, stripPending, DEFAULT_TOKEN } from "./lib/defaults.js";
import { loadWithdrawn } from "./lib/withdrawn.js";
import { loadLibrarySettings, libraryIndexBlock, licenseText, mailto, CREDIT_TEXT } from "./lib/library.js";

const args = process.argv.slice(2);
const INCLUDE_DRAFTS = args.includes("--include-drafts");
const INCLUDE_BACKLOG = args.includes("--include-backlog");
const outIndex = args.indexOf("--out");
const OUT = outIndex >= 0 ? resolve(args[outIndex + 1]) : join(ROOT, "dist/site");

const SITE_NAME = "ABA Program Library";
// library.yml: whether the GitHub repository is public (and its URL), and the contact address.
// While the repository is private, REPO_URL is null and no page links to GitHub.
const { settings: LIBRARY, errors: libraryErrors } = loadLibrarySettings(ROOT);
if (libraryErrors.length) {
  console.error(libraryErrors.join("\n"));
  process.exit(1);
}
const REPO_URL = LIBRARY.repositoryURL;
const CONTACT_EMAIL = LIBRARY.contactEmail;
const DONATE_URL = LIBRARY.donateURL;
const SITE_URL = LIBRARY.siteURL;
// Drafts and backlog builds are previews: never indexed by search engines.
const NOINDEX = INCLUDE_DRAFTS || INCLUDE_BACKLOG;
// Vercel Web Analytics (cookieless). Its script path is shown in Vercel > Analytics after it is enabled;
// set it as SITE_ANALYTICS_SCRIPT in the Vercel project. Left out of preview builds.
const ANALYTICS_SRC = NOINDEX ? "" : (process.env.SITE_ANALYTICS_SCRIPT || "").trim();
if (ANALYTICS_SRC && !/^\/[\w./-]+\.js$/.test(ANALYTICS_SRC)) {
  console.error(`SITE_ANALYTICS_SCRIPT must be a site path ending in .js, like /_vercel/insights/script.js (got "${ANALYTICS_SRC}")`);
  process.exit(1);
}
// Shown in link previews: 1200x630, the logo as supplied plus the site's one-line description.
const SOCIAL_IMAGE = "assets/social-card.png";
/// An asset's address with a short fingerprint of its content. Browsers keep assets for an hour or
/// more (vercel.json), so without it a new page could be shown with the previous stylesheet or script.
const assetVersions = new Map();
function asset(name) {
  if (!assetVersions.has(name)) {
    assetVersions.set(name, createHash("sha256").update(readFileSync(join(ROOT, "website/assets", name))).digest("hex").slice(0, 10));
  }
  return `assets/${name}?v=${assetVersions.get(name)}`;
}

const PRIVACY_UPDATED = "2026-12-23";

// Planned subsections per domain, shown as "Coming: …" on Browse.
// Keep in sync with ios/ProgramKit/Sources/ProgramKit/BrowseGroups.swift (from content-drafts/goal-list.md).
const PLANNED = {
  Language: ["Asking for things", "Naming things", "Understanding & following directions", "Copying sounds & words",
    "Answering & conversation", "Grammar & sentences", "Picture & device communication"],
  Social: ["Greetings & shared attention", "Playing with others", "Conversation", "Understanding others",
    "Coping & flexibility", "Group & classroom"],
  "Daily Living": ["Toileting", "Hygiene", "Dressing", "Mealtime", "Chores & routines", "Safety", "Out in the community"],
  Play: ["Playing alone", "Pretend play", "Playing with others"],
  Academic: ["Matching & sorting", "Copying actions", "Reading", "Writing & fine motor", "Math", "Learning readiness"],
};

// ---------- text helpers ----------

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/// Inline Markdown (`code`, [links](https://…), **bold**, *italic*) plus the yellow highlight
/// on review markers ("[PLACEHOLDER…]", "[REVIEW…]"), like the app's MarkdownText.
function inline(md) {
  let s = esc(md).split(PENDING_OPEN).join("\u0001").split(PENDING_CLOSE).join("\u0002");
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
  s = s.replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:|(?:programs\/)?[\w-]+\.html)[^\s)]*)\)/g, '<a href="$2">$1</a>');
  s = s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\w)/g, "$1<em>$2</em>");
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
  s = s.replace(/\[(?:PLACEHOLDER|REVIEW)[^\]]*\]?/g, (m) => `<mark class="placeholder">${m}</mark>`);
  // Programs named in the text that this build does not publish (scripts/lib/mentions.js).
  s = s.split(IN_DEVELOPMENT).join(`<span class="in-development">${IN_DEVELOPMENT}</span>`);
  // Shared clinical defaults that are not approved yet (clinical-defaults.yml), previews only.
  s = s.replace(/\u0001/g, '<mark class="default-pending" title="Shared clinical default, awaiting BCBA approval">').replace(/\u0002/g, "</mark>");
  return s;
}

/// Port of MarkdownBlocks.parse (ProgramKit): paragraphs, "- " bullets and "1. " steps.
function blocks(markdown) {
  const out = [];
  let para = [], bullets = [], steps = [];
  const flush = () => {
    if (para.length) out.push({ type: "p", text: para.join(" ") }), (para = []);
    if (bullets.length) out.push({ type: "ul", items: bullets }), (bullets = []);
    if (steps.length) out.push({ type: "ol", items: steps }), (steps = []);
  };
  for (const raw of markdown.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    const indented = raw.startsWith(" ") || raw.startsWith("\t");
    if (!line) { flush(); continue; }
    const b = line.match(/^[-*•] (.*)$/);
    const n = line.match(/^(\d{1,3})[.)] (.*)$/);
    if (b) { if (!bullets.length) flush(); bullets.push(b[1].trim()); }
    else if (n) { if (!steps.length) flush(); steps.push({ number: Number(n[1]), text: n[2].trim() }); }
    else if (bullets.length && indented) bullets[bullets.length - 1] += " " + line;
    else if (steps.length && indented) steps[steps.length - 1].text += " " + line;
    else { if (bullets.length || steps.length) flush(); para.push(line); }
  }
  flush();
  return out;
}

const bulletList = (items) => `<ul class="bullets">${items.map((i) => `<li><span>${inline(i)}</span></li>`).join("")}</ul>`;

function blocksHTML(markdown) {
  return blocks(markdown)
    .map((b) => {
      if (b.type === "p") return `<p>${inline(b.text)}</p>`;
      if (b.type === "ul") return bulletList(b.items);
      return `<ol class="steps">${b.items
        .map((i) => `<li><span class="step-num" aria-hidden="true">${i.number}</span><span>${inline(i.text)}</span></li>`)
        .join("")}</ol>`;
    })
    .join("");
}

// ---------- program helpers (same wording as the app) ----------

const skillsLabel = (p) => p.skillType.join(", ");
const metaLine = (p) => [p.domain, p.subsection, skillsLabel(p)].filter(Boolean).join(" · ");
// Built in scripts/lib/evidence.js (the app shows the same string from programs.json).
const studiesLabel = (p) => p.evidenceSummary;
const isReviewed = (p) => p.status === "reviewed";
const domainSlug = (d) => d.toLowerCase().replace(/\s+/g, "-");
const tagLabel = (t) =>
  [t.tool, t.area, t.level && `Level ${t.level}`, t.domain, t.subdomain].filter(Boolean).join(" · ");

const hasDOI = (s) => typeof s.doi === "string" && s.doi.startsWith("10.");
const publisherURL = (s) => (hasDOI(s) ? `https://doi.org/${s.doi}` : s.url || null);
function pubMedURL(s) {
  let link = null;
  if (s.url && s.url.includes("pubmed.ncbi.nlm.nih.gov")) link = s.url;
  else if (s.pmid) link = `https://pubmed.ncbi.nlm.nih.gov/${s.pmid}/`;
  return link === publisherURL(s) ? null : link;
}
const withPeriod = (t) => (/[.?!]$/.test(t.trim()) ? t.trim() : t.trim() + ".");
/// APA 7, as Source.apaParts in ProgramKit. Returns plain text and HTML (journal and volume italic).
function apa(s) {
  const lead = `${s.authors.trim()} (${s.year}). ${withPeriod(s.title)} `;
  let vol = "", tail = "";
  if (s.volume) { vol = `, ${s.volume}`; if (s.issue) tail += `(${s.issue})`; }
  if (s.pages) tail += `, ${s.pages}`;
  tail += ".";
  if (hasDOI(s)) tail += ` https://doi.org/${s.doi}`;
  else if (s.url) tail += ` ${s.url}`;
  return {
    text: lead + s.journal + vol + tail,
    html: `${inline(lead)}<i>${esc(s.journal)}${esc(vol)}</i>${inline(tail)}`,
  };
}

// ---------- icons (SF Symbols look-alikes, stroke = currentColor) ----------

const svg = (body, cls = "icon") =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICON = {
  search: svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>'),
  grid: svg('<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>'),
  bookmark: svg('<path d="M6.5 3.5h11v17l-5.5-4-5.5 4z"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><path d="M12 7.5h.01"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  seal: svg('<path d="M12 2.5l2.4 1.8 3-.1.9 2.9 2.4 1.8-1 2.8 1 2.8-2.4 1.8-.9 2.9-3-.1L12 21.5l-2.4-1.8-3 .1-.9-2.9-2.4-1.8 1-2.8-1-2.8 2.4-1.8.9-2.9 3 .1z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>'),
  shield: svg('<path d="M12 3l7.5 3v5.5c0 4.5-3.2 8.2-7.5 9.5-4.3-1.3-7.5-5-7.5-9.5V6z"/><path d="M12 8v4.5"/><path d="M12 15.5h.01"/>'),
  list: svg('<path d="M10 6h10"/><path d="M10 12h10"/><path d="M10 18h10"/><path d="M4 5h1v3"/><path d="M4 8h2"/><path d="M4 11.5a1 1 0 0 1 2 .5l-2 2h2"/><path d="M4 17h2v3H4"/><path d="M4 18.5h2"/>'),
  book: svg('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>'),
  external: svg('<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  copy: svg('<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h2"/>'),
  share: svg('<path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/>'),
  chevronRight: svg('<path d="M9 5l7 7-7 7"/>', "icon chevron"),
  chevronLeft: svg('<path d="M15 5l-7 7 7 7"/>'),
  pencil: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
  clipboard: svg('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M9 10h6"/><path d="M9 14h6"/><path d="M9 18h3"/>'),
  up: svg('<path d="M6 15l6-6 6 6"/>'),
  down: svg('<path d="M6 9l6 6 6-6"/>'),
  close: svg('<path d="M6 6l12 12"/><path d="M18 6L6 18"/>'),
  plus: svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v8"/><path d="M8 12h8"/>'),
  flag: svg('<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>'),
};

// Logo mark: brand/logo-mark.svg (final), inlined verbatim minus its <title>; colors and geometry unchanged.
const LOGO_MARK =
  '<svg class="logo-mark" viewBox="0 0 1024 1024" aria-hidden="true" focusable="false">' +
  '<rect width="1024" height="1024" rx="224" fill="#465CB2"/>' +
  '<rect x="287" y="294" width="518" height="532" rx="104" fill="#6B97F7"/>' +
  '<rect x="219" y="220" width="518" height="542" rx="104" fill="#FAF7F2"/>' +
  '<path d="M565 196 H655 Q671 196 671 212 V346 Q671 358 661 351 L612 313 Q608 310 604 313 L555 351 Q545 358 545 346 V212 Q545 196 561 196 Z" fill="#F26D5B"/>' +
  '<rect x="284" y="420" width="284" height="48" rx="24" fill="#465CB2"/>' +
  '<rect x="284" y="517" width="386" height="34" rx="17" fill="#B5C3DF"/>' +
  '<rect x="284" y="601" width="294" height="34" rx="17" fill="#B5C3DF"/>' +
  '</svg>';

// ---------- shared pieces ----------

// Print / save as PDF comes in two versions: the regular protocol or the simplified one for
// behavior technicians (site.js sets a class on <html> before printing; style.css hides the other one).
const shareMenu = () => `<span class="share-wrap">
  <button type="button" class="icon-button" data-share-toggle aria-haspopup="true" aria-expanded="false" aria-label="Share" title="Share">${ICON.share}</button>
  <span class="share-menu" role="menu" hidden>
    <button type="button" role="menuitem" data-share-native hidden>${ICON.share}<span>Share…</span></button>
    <button type="button" role="menuitem" data-copy-link>${ICON.copy}<span>Copy link</span></button>
    <span class="menu-label" aria-hidden="true">Print or save as PDF</span>
    <button type="button" role="menuitem" data-print="regular">${ICON.book}<span>Regular protocol</span></button>
    <button type="button" role="menuitem" data-print="simplified">${ICON.list}<span>Simplified protocol</span></button>
    <button type="button" role="menuitem" data-print="handout">${ICON.list}<span>Short handout (no source list)</span></button>
  </span>
</span>`;

// "Independently reviewed" needs a second review by someone who does not maintain the library
// (independentReviews in scripts/lib/programs.js). Until then the badge says one person reviewed it.
// Keep in step with Program.reviewBadgeLabel in the app (ProgramKit).
const ONE_REVIEWER = "BCBA reviewed · 1 reviewer";
const reviewedLabel = (p) => (p.independentReviews?.length ? "Independently reviewed" : ONE_REVIEWER);
const reviewBadge = (p) =>
  isReviewed(p)
    ? `<span class="badge badge-reviewed">${ICON.seal}${reviewedLabel(p)}</span>`
    : `<span class="badge badge-pending">${ICON.clock}BCBA review pending</span>`;

/// Second badge on cards. The program page shows the full notice instead (programParts).
const reReviewBadge = (p) =>
  isReviewed(p) && p.beingReReviewed ? `<span class="badge badge-pending">${ICON.clock}Being re-reviewed</span>` : "";

/// "Jane Doe, BCBA (BACB certification 1-00-00000)", from reviewers.yml via loadPrograms.
const reviewedByText = (p) => (p.reviewer ? reviewerWithCertification(p.reviewer) : p.reviewedBy);

/// Short explanation shown next to the badge: who reviewed which version when, and whether that
/// reviewer also develops the library. Derived from the same fields as the badge.
function reviewExplanation(p, base = "") {
  const how = `<a href="${base}how-programs-are-made.html">How review works</a>`;
  if (!isReviewed(p)) return `<p class="review-note">Version ${esc(p.version)} has not been approved by a BCBA yet. ${how}</p>`;
  const who = p.reviewer ? `${p.reviewer.name}, ${p.reviewer.credential}` : p.reviewedBy;
  const role = p.reviewer?.maintainer
    ? " The reviewer also maintains this library and helped develop this program."
    : "";
  const independent = (p.independentReviews || []).map((r) => `${r.name}, ${r.credential} (${r.reviewedDate})`);
  const second = independent.length
    ? ` Independently reviewed by ${esc(independent.join("; "))}, who did not develop this edition.`
    : " No independent second review yet.";
  return `<p class="review-note">Reviewed by ${esc(who)} on ${esc(p.reviewedDate)} · version ${esc(p.version)}.${role}${second} This is a clinical review, not journal peer review. ${how}</p>`;
}

const versionKey = (v) => String(v).split(".").map(Number);
const compareVersions = (a, b) => {
  const [x, y] = [versionKey(a), versionKey(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
};

/// Review record shown under the protocol: the current status first, then earlier reviews in a
/// collapsed, dated history. Notes written into an earlier review ("version 0.2 needs a fresh
/// review") are shown as what they were, a dated note from that time, followed by what happened
/// later, so a past request never reads like a task that is still open. The records themselves
/// are never edited.
function reviewRecord(p, base = "") {
  const now = isReviewed(p)
    ? `Reviewed by ${esc(reviewedByText(p))} on ${esc(p.reviewedDate)}. Covers version ${esc(p.version)}.`
    : `Version ${esc(p.version)}. BCBA review pending.`;
  const earlier = (p.reviewHistory || []).slice().sort((a, b) => compareVersions(a.version, b.version) || String(a.reviewedDate).localeCompare(String(b.reviewedDate)));
  const later = (h) => {
    const next = earlier.find((x) => compareVersions(x.version, h.version) > 0);
    if (next) return `Version ${esc(next.version)} was reviewed on ${esc(next.reviewedDate)}.`;
    if (compareVersions(p.version, h.version) > 0) {
      return isReviewed(p)
        ? `Addressed: version ${esc(p.version)} was reviewed on ${esc(p.reviewedDate)}.`
        : `Version ${esc(p.version)} is awaiting review.`;
    }
    return "";
  };
  const items = earlier
    .map((h) => {
      const note = h.note ? ` <span class="history-note">Note recorded with that review: “${esc(h.note)}”</span>` : "";
      const after = later(h);
      return `<li><strong>Version ${esc(h.version)}</strong>, reviewed by ${esc(h.reviewedBy)} on ${esc(h.reviewedDate)}.${note}${after ? ` <span class="history-after">${after}</span>` : ""}</li>`;
    })
    .join("");
  return `<div class="reviewed-line"><p><strong>Review status:</strong> ${now}</p>${
    items
      ? `<details class="review-history"><summary>Review history (${earlier.length} earlier ${earlier.length === 1 ? "version" : "versions"})</summary><p class="fine">Earlier reviews covered earlier versions only. Shown oldest first. <a href="${base}how-programs-are-made.html#early-approvals">About the December 2026 approvals</a></p><ol class="history">${items}</ol></details>`
      : ""
  }</div>`;
}

const studies = (p) => `<span class="studies">${ICON.book}${studiesLabel(p)}</span>`;

const bookmarkButton = (p) =>
  `<button class="bookmark" type="button" data-bookmark="${esc(p.slug)}" data-title="${esc(p.title)}" aria-pressed="false" aria-label="Save ${esc(p.title)}" title="Save program">${ICON.bookmark}</button>`;

const programHref = (p, base) => `${base}programs/${p.slug}.html`;

function searchText(p) {
  return [p.title, ...(p.formerTitles || []), p.summary, p.domain, p.subsection, ...p.skillType, ...p.targets].map(withoutLabels).join(" \n ");
}

/// Result card used on Search and Saved (ProgramCard in the app).
function card(p, base) {
  return `<article class="card program-card" data-slug="${esc(p.slug)}" data-domain="${esc(p.domain)}" data-skills="${esc(p.skillType.join("|"))}" data-title="${esc(p.title)}" data-search="${esc(searchText(p))}">
  <a class="card-link" href="${programHref(p, base)}">
    <h3>${esc(p.title)}</h3>
    <p class="meta">${esc(metaLine(p))}</p>
    <p class="summary clamp">${inline(p.summary)}</p>
    <p class="card-foot">${studies(p)}${reviewBadge(p)}${reReviewBadge(p)}</p>
  </a>
  ${bookmarkButton(p)}
</article>`;
}

// `short` is the end of the label, shown alone in the phone tab bar where the whole label doesn't fit.
const TABS = [
  { id: "search", href: "index.html", label: "Search", icon: ICON.search },
  { id: "browse", href: "browse.html", label: "Browse", icon: ICON.grid },
  { id: "report", href: "report.html", label: "Program Sets", short: "Sets", icon: ICON.clipboard },
  { id: "saved", href: "saved.html", label: "Saved", icon: ICON.bookmark },
  { id: "request", href: "request.html", label: "Request", icon: ICON.plus },
  { id: "about", href: "about.html", label: "About", icon: ICON.info },
];

/// path: the page's address relative to the site root ("index.html", "programs/x.html"), used for its
/// canonical link and social tags. Pages without one (404) get neither.
function page({ title, description, base = "", tab, body, navBar = "", largeTitle, kind = tab || "plain", path = "", ogType = "website", noindex = false }) {
  const url = SITE_URL && path ? `${SITE_URL}/${path === "index.html" ? "" : path}` : "";
  const meta = [
    NOINDEX || noindex ? `<meta name="robots" content="noindex">` : "",
    url ? `<link rel="canonical" href="${esc(url)}">` : "",
    url
      ? [
          `<meta property="og:type" content="${ogType}">`,
          `<meta property="og:site_name" content="${esc(SITE_NAME)}">`,
          `<meta property="og:title" content="${esc(title)}">`,
          `<meta property="og:description" content="${esc(description)}">`,
          `<meta property="og:url" content="${esc(url)}">`,
          `<meta property="og:image" content="${esc(`${SITE_URL}/${SOCIAL_IMAGE}`)}">`,
          `<meta property="og:image:width" content="1200">`,
          `<meta property="og:image:height" content="630">`,
          `<meta property="og:image:alt" content="${esc(`${SITE_NAME}: free ABA programs and protocols for BCBAs`)}">`,
          `<meta name="twitter:card" content="summary_large_image">`,
        ].join("\n")
      : "",
    ANALYTICS_SRC
      ? `<script>window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};</script>\n<script defer src="${esc(ANALYTICS_SRC)}"></script>`
      : "",
  ].filter(Boolean).join("\n");
  const tabs = TABS.map(
    (t) =>
      `<a href="${base}${t.href}" class="tab${t.id === tab ? " selected" : ""}"${t.id === tab ? ' aria-current="page"' : ""}>${t.icon}<span>${t.short ? `<span class="wide-label">${t.label.slice(0, -t.short.length)}</span>${t.short}` : t.label}</span></a>`
  ).join("");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${meta ? meta + "\n" : ""}<meta name="theme-color" content="#F2F2F7" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)">
<link rel="stylesheet" href="${base}${asset("style.css")}">
<link rel="icon" href="${base}assets/favicon.ico" sizes="any">
<link rel="icon" href="${base}assets/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${base}assets/apple-touch-icon.png">
<script>try{if(localStorage.getItem("aba.showTags")==="1")document.documentElement.classList.add("show-tags")}catch(e){}</script>
<script src="${base}${asset("search.js")}" defer></script>
<script src="${base}${asset("site.js")}" defer></script>
</head>
<body class="page-${kind}">
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <a class="brand" href="${base}index.html">${LOGO_MARK}<span>${esc(SITE_NAME)}</span></a>
  <nav class="tabbar" aria-label="Sections">${tabs}</nav>
</header>
${navBar}
<main id="main" class="content">
${largeTitle ? `<h1 class="large-title">${esc(largeTitle)}</h1>` : ""}
${body}
</main>
<footer class="site-footer">
  <p class="footer-disclaimer">${ICON.shield}Run under the supervision of a BCBA.</p>
  <p>Content <a href="${base}license-content.html">CC BY 4.0</a> · Code <a href="${base}license-code.html">MIT</a> · <a href="${base}how-programs-are-made.html">How programs are made</a> · <a href="${base}contribute.html">Contribute</a> · <a href="${base}privacy.html">Privacy and terms</a>${REPO_URL ? ` · <a href="${REPO_URL}">Contribute on GitHub</a>` : ""}${DONATE_URL ? ` · <a href="${esc(DONATE_URL)}" rel="noopener">Support the library</a>` : ""}</p>
</footer>
</body>
</html>
`;
}

// ---------- pages ----------

const NONE_YET = "No programs are published yet. Programs appear here after a BCBA reviews them.";

/// Shown on Search and Browse when this build publishes no programs (the live site before the
/// first review). Same wording as the app's EmptyLibraryView.
const emptyLibrary = () => `<div class="unavailable empty-library" role="status">
  ${ICON.seal}
  <h2>No programs published yet</h2>
  <p>Every program is reviewed by a BCBA before it appears here. The first programs are in review now.</p>
  <p class="fine">Run under the supervision of a BCBA.</p>
</div>`;

/// The data for website/assets/search.js, embedded as JSON so search works without a request.
function searchDataScript(programs) {
  const json = JSON.stringify(searchData(programs, SEARCH_TERMS, IN_DEVELOPMENT_PROGRAMS)).replace(/</g, "\\u003c");
  return `<script type="application/json" id="search-data">${json}</script>`;
}

function searchPage(programs) {
  const sorted = [...programs].sort((a, b) => a.title.localeCompare(b.title, "en"));
  const chips = ["All", ...DOMAIN_ORDER]
    .map(
      (d, i) =>
        `<button type="button" class="chip${i === 0 ? " selected" : ""}" data-domain="${i === 0 ? "" : esc(d)}" aria-pressed="${i === 0}">${esc(d)}</button>`
    )
    .join("");
  const stats = methodStats(programs);
  const intro = programs.length
    ? `<div class="home-intro"><p class="home-tagline"><strong>ABA programs, built together.</strong> Free teaching protocols, plain-language guides for technicians, and the research behind each program.</p>
<p class="home-stats">${stats.programs} ${stats.programs === 1 ? "program" : "programs"} · ${stats.sources} sources · <a href="how-programs-are-made.html">How programs are made and reviewed ›</a></p></div>`
    : "";
  const body = `${intro}
<form class="search" role="search" action="index.html" onsubmit="return false">
  <label class="search-field">${ICON.search}<span class="sr-only">Search</span>
    <input id="q" name="q" type="search" placeholder="Search programs, targets, skills" autocomplete="off" spellcheck="false">
  </label>
</form>
<div class="chips" role="group" aria-label="Filter by domain">${chips}</div>
${programs.length ? `<label class="skill-filter"><span>Skill type</span>
  <select id="skill" name="skill">
    <option value="">Any skill type</option>
    ${SKILL_GROUPS.map(([group, skills]) => {
      const used = skills.filter(([tag]) => programs.some((p) => p.skillType.includes(tag)));
      return used.length ? `<optgroup label="${esc(group)}">${used.map(([tag, label]) => `<option value="${esc(tag)}">${esc(label)}</option>`).join("")}</optgroup>` : "";
    }).join("")}
  </select>
</label>` : ""}
<div class="result-bar"><p class="result-label" id="result-label" aria-live="polite">${programs.length === 1 ? "1 program" : `${programs.length} programs`}</p>
${programs.length ? `<button type="button" class="link-button" id="reset-filters" hidden>Reset search and filters</button>
<button type="button" class="link-button" id="compact-toggle" aria-pressed="false">Compact list</button>` : ""}</div>
${programs.length ? "" : emptyLibrary()}
<p class="corrected-note" id="corrected-note" role="status" hidden></p>
<p class="planned-note" id="planned-note" role="status" hidden></p>
<div class="card-list" id="results">
${sorted.map((p) => card(p, "")).join("\n")}
</div>
<section class="related-wrap" id="related-wrap" aria-labelledby="related-title" hidden>
  <h2 class="group-header" id="related-title">Related programs</h2>
  <p class="fine pad" id="related-note"></p>
  <div class="card-list" id="related"></div>
</section>
<p class="empty" id="empty" hidden data-none="${programs.length ? "" : "1"}">${programs.length ? "" : NONE_YET}</p>
${searchDataScript(programs)}
<p class="request-cta">Don't see what you need? <a href="request.html">Request a program ›</a></p>`;
  return page({
    title: "Free ABA Programs and Protocols for BCBAs",
    description: `Free, open-source ABA skill-acquisition programs${programs.length > 1 ? `: ${programs.length} step-by-step protocols` : ""} reviewed by a BCBA, with plain-language versions for technicians and the research behind each one.`,
    tab: "search",
    path: "index.html",
    largeTitle: "Programs",
    body,
  });
}

function browsePage(programs) {
  const sections = DOMAIN_ORDER.map((domain) => {
    const planned = PLANNED[domain] || [];
    const inDomain = programs.filter((p) => p.domain === domain);
    const bySub = new Map();
    for (const p of inDomain) bySub.set(p.subsection, [...(bySub.get(p.subsection) || []), p]);
    const names = [...bySub.keys()].sort((a, b) => {
      const ia = planned.includes(a) ? planned.indexOf(a) : Infinity;
      const ib = planned.includes(b) ? planned.indexOf(b) : Infinity;
      return ia !== ib ? ia - ib : a.localeCompare(b, "en");
    });
    const subs = names
      .map((name) => {
        const rows = bySub
          .get(name)
          .sort((a, b) => a.title.localeCompare(b.title, "en"))
          .map(
            (p) => `<li><a class="row" href="${programHref(p, "")}">
  <span class="row-text"><span class="row-title">${esc(p.title)}</span><span class="row-sub">${esc(skillsLabel(p))}</span></span>
  ${isReviewed(p) ? "" : `<span class="pending-icon" title="BCBA review pending">${ICON.clock}<span class="sr-only">BCBA review pending</span></span>`}
  ${ICON.chevronRight}
</a></li>`
          )
          .join("");
        return `<div class="sub"><h3 class="group-header">${esc(name)}</h3><ul class="grouped">${rows}</ul></div>`;
      })
      .join("");
    const coming = planned.filter((s) => !bySub.has(s));
    return `<section class="domain" id="${domainSlug(domain)}">
<h2 class="domain-title">${esc(domain)} · ${inDomain.length}</h2>
${subs ? `<div class="subs">${subs}</div>` : `<p class="card muted">No programs yet</p>`}
${coming.length ? `<p class="coming">Coming: ${esc(coming.join(", "))}</p>` : ""}
</section>`;
  }).join("\n");
  return page({
    title: `${SITE_NAME} · Browse`,
    description: "Browse ABA programs by domain and subsection.",
    tab: "browse",
    path: "browse.html",
    largeTitle: "Browse",
    body: programs.length ? `<div class="browse-layout">
<nav class="domain-nav" aria-label="Domains">${DOMAIN_ORDER.map(
      (d) => `<a href="#${domainSlug(d)}"><span>${esc(d)}</span><span class="count">${programs.filter((p) => p.domain === d).length}</span></a>`
    ).join("")}</nav>
<div class="browse-main">${sections}
<p class="request-cta">Don't see what you need? <a href="request.html">Request a program ›</a></p></div>
</div>` : emptyLibrary(),
  });
}

function savedPage(programs) {
  const sorted = [...programs].sort((a, b) => a.title.localeCompare(b.title, "en"));
  const body = `
<div class="unavailable" id="saved-empty">
  ${ICON.bookmark}
  <h2>No saved programs</h2>
  <p>Tap the bookmark on any program to keep it here.</p>
  <p class="fine">Saved programs stay in this browser only.</p>
</div>
<div class="card-list" id="saved-list" data-saved-list>
${sorted.map((p) => card(p, "")).join("\n")}
</div>`;
  return page({
    title: `${SITE_NAME} · Saved`,
    description: "Programs you saved in this browser.",
    tab: "saved",
    path: "saved.html",
    largeTitle: "Saved",
    body,
  });
}

function aboutPage(programs, contentVersion) {
  const body = `
<div class="grouped-card accent-row">${ICON.shield}<strong>Run under the supervision of a BCBA.</strong></div>

<h2 class="group-header">Why this library exists</h2>
<div class="grouped-card"><p>I'm Juan Prado, a Board Certified Behavior Analyst. I started ABA Program Library because clinicians often spend hours rebuilding programs that colleagues have already developed. My goal is to make those ideas easier to share, check against the research, and improve together.</p></div>

<h2 class="group-header">Who this library is for</h2>
<div class="grouped-card"><p>Behavior analysts (BCBAs and BCaBAs), the behavior technicians they supervise, and caregivers working with a BCBA. Each program has a regular protocol for supervisors and a plain-language simplified protocol for technicians. It is not a self-guided treatment plan.</p></div>

<h2 class="group-header">Disclaimer</h2>
<div class="grouped-card"><p>Protocols summarize published research for trained practitioners. They are a starting point, not a substitute for individualized assessment and clinical judgment.</p></div>

<h2 class="group-header">How content is written</h2>
<div class="grouped-card">${bulletList([
    "Read [How programs are made](how-programs-are-made.html) for who reviews the programs, how the research was found and graded and known limits.",
    "Every protocol is an original, plain-language summary. No journal articles or passages are included on this site.",
    "Every source links to its DOI, PubMed or publisher page.",
    "Each study lists its design, number of participants, their ages and who took part. Most ABA studies are small single-case experiments; the library shows those details rather than giving a strength grade.",
    "A BCBA review covers one version of a program: its regular protocol, its simplified protocol and its sources. It checks that the steps are safe, fit the cited research as far as we could read it, and mark the decisions a supervising BCBA must make for each learner. It is not a review of any individual learner's plan.",
    "If a reviewed program's content changes, its review no longer applies and it is marked **BCBA review pending** again until a BCBA reviews the new version. Earlier reviews stay listed with the version they covered.",
    `**${ONE_REVIEWER}** means one BCBA, who also runs the library, approved that version. **Independently reviewed** would mean a second, outside reviewer did too.`,
    "Programs marked **BCBA review pending** are drafts. Their wording can still change. Items marked ⚑ are clinical decisions waiting for BCBA approval.",
    `Reviewed programs on this site right now: ${programs.filter(isReviewed).length} of ${programs.length}.`,
  ])}</div>

<h2 class="group-header">Reviewers</h2>
<div class="grouped-card">${REVIEWERS.length ? bulletList(REVIEWERS.map(reviewerWithCertification)) : "<p>No reviewers listed yet.</p>"}
<p class="fine">Certification can be verified in the BACB certificant registry.</p></div>

<h2 class="group-header" id="display-settings">Display settings</h2>
<div class="grouped-card">
  <label class="toggle-row">
    <span><span class="toggle-title">Show assessment tags</span>
    <span class="toggle-sub">Adds VB-MAPP area and level and Vineland-3 subdomain to each protocol</span></span>
    <input type="checkbox" class="switch" id="show-tags" role="switch">
  </label>
  <label class="toggle-row">
    <span><span class="toggle-title">Compact program list</span>
    <span class="toggle-sub">Shows each search result as its title and area only</span></span>
    <input type="checkbox" class="switch" id="compact-setting" role="switch">
  </label>
</div>
<p class="group-footer">Settings are kept only in this browser. Assessment tags are approximate matches made by hand, for orientation only; no assessment items or wording are used.</p>
<p class="group-footer">VB-MAPP and Vineland are trademarks of their respective owners. This site is not affiliated with or endorsed by them.</p>

<h2 class="group-header">Contribute</h2>
<div class="grouped-card">${bulletList([...contributeLines(), "Ways to help, how contributions are reviewed, and how reviewers can join: [Contribute](contribute.html)."])}</div>

${DONATE_URL ? `<h2 class="group-header">Support the library</h2>
<div class="grouped-card"><p>The library is free and open source, and it will stay that way. If it helps your work, you can <a href="${esc(DONATE_URL)}" rel="noopener">buy us a coffee</a>. Donations are optional and don't change what you can use.</p></div>

` : ""}<h2 class="group-header">How to credit this library</h2>
<div class="grouped-card"><p>${esc(CREDIT_TEXT)}</p><p>Each program has a <strong>Copy attribution</strong> button that writes this for you. See the <a href="license-content.html">content licence</a> for the formal terms.</p></div>

<h2 class="group-header">Licences</h2>
<div class="grouped-card">${bulletList([
    "Program content: [Creative Commons Attribution 4.0 (CC BY 4.0)](license-content.html).",
    "Website and app code: [MIT License](license-code.html).",
  ])}</div>

<h2 class="group-header">Contact</h2>
<div class="grouped-card"><p>${contactLine()}</p></div>

<p class="group-footer center">${programs.length} programs · content ${esc(contentVersion)} · <a href="programs.json">programs.json</a></p>`;
  return page({
    title: `${SITE_NAME} · About`,
    description: "About the ABA Program Library.",
    tab: "about",
    path: "about.html",
    largeTitle: "About",
    body,
  });
}

/// The About page's Contribute lines. GitHub links only while the repository is public.
function contributeLines() {
  const privacy = "Describe the problem with the protocol only. Never include a client's name, initials, age, location, school, diagnosis details, photos or session notes.";
  const lines = [];
  if (REPO_URL) {
    lines.push(`Every program is a Markdown file on GitHub. Use **Suggest an edit** on any program, or read the [contributing guide](${REPO_URL}/blob/main/CONTRIBUTING.md).`);
  }
  lines.push("Need a program that isn't here? [Request a program](request.html).");
  if (REPO_URL) lines.push(`Found a mistake? [Report a correction](${REPO_URL}/issues/new?template=correction.md)${CONTACT_EMAIL ? ` or [email it](${mailto(CONTACT_EMAIL, "Correction")})` : ""}. Corrections on GitHub are public. ${privacy}`);
  else if (CONTACT_EMAIL) lines.push(`Found a mistake? [Email a correction](${mailto(CONTACT_EMAIL, "Correction")}). ${privacy}`);
  return lines;
}

function contactLine() {
  const email = CONTACT_EMAIL ? `<a href="${esc(mailto(CONTACT_EMAIL, "ABA Program Library"))}">${esc(CONTACT_EMAIL)}</a>` : "";
  if (REPO_URL && email) return `Write to ${email}, or use <a href="${REPO_URL}/issues">GitHub issues</a> (a GitHub account is needed to post). Please don't send client details.`;
  if (REPO_URL) return `Questions and corrections go through <a href="${REPO_URL}/issues">GitHub issues</a> (a GitHub account is needed to post). Please don't send client details.`;
  if (email) return `Questions, corrections and requests: ${email}. Please don't send client details.`;
  return "A contact address will be listed here soon.";
}

/// Where "Report a problem" on a program page goes: a GitHub issue while the repository is
/// public, otherwise an email; null when neither is set up.
function correctionHref(p) {
  if (REPO_URL) return `${REPO_URL}/issues/new?template=correction.md&title=${encodeURIComponent(`Correction: ${p.title} (version ${p.version})`)}`;
  return correctionMailto(p);
}

/// The same report as a pre-filled email, for people without a GitHub account; null without an address.
function correctionMailto(p) {
  if (CONTACT_EMAIL) {
    const url = SITE_URL ? `${SITE_URL}/programs/${p.slug}.html` : `programs/${p.slug}.html`;
    return mailto(CONTACT_EMAIL, `Correction: ${p.title} (version ${p.version})`,
      `Program: ${p.title}\nProgram ID: ${p.id}\nVersion: ${p.version}\nPage: ${url}\n\nWhat is wrong, and where (Protocol, Simplified or Sources)?\n\n\nA correction and a summary of it may be published with the program's history. Please don't include anything that could identify a client.\n`);
  }
  return null;
}

/// Short, plain-language help above the full CC BY 4.0 text. The licence text below it is the
/// formal terms; this is the library's recommended way to give credit.
function attributionHelper() {
  return `<h2 class="group-header">Using a program: how to give credit</h2>
<div class="grouped-card">${bulletList([
    "You may copy, share and adapt any program, also commercially, as long as you give credit, link to the licence and say whether you changed it.",
    "Easiest: use **Copy attribution** on the program's page. It writes the program's title, version, web address, credit and licence link, and leaves a place to describe your changes.",
    "Example: \"Handwashing\" (version 0.2), ABA Program Library contributors, https://www.abaprogramlibrary.com/programs/handwashing.html. Licensed under CC BY 4.0. Changes: shortened the task analysis to 8 steps.",
    "We also ask (this is our recommendation, not a licence term) that you keep the line \"Run under the supervision of a BCBA.\"",
    "The full licence text below is the formal terms. If anything here differs from it, the licence text applies.",
  ])}</div>
<h2 class="group-header">Full licence text</h2>`;
}

/// The licence texts, served as pages so the site never has to link to the repository for them.
function licensePage(file, title, path, intro = "") {
  const text = licenseText(ROOT, file);
  return page({
    path,
    title: `${SITE_NAME} · ${title}`,
    description: `${title} for the ABA Program Library.`,
    largeTitle: title,
    kind: "license",
    body: `${intro}<div class="card license"><pre class="license-text">${esc(text)}</pre></div>`,
  });
}

function requestPage() {
  const domains = DOMAIN_ORDER.map((d) => `<option>${esc(d)}</option>`).join("");
  const body = `
<p class="lead">Is there a skill you'd like a program for? Tell us what learners need, and a BCBA will consider it for the library.</p>

${REPO_URL || CONTACT_EMAIL ? `<form class="grouped-form" id="request-form" ${[REPO_URL && `data-repo="${esc(REPO_URL)}"`, CONTACT_EMAIL && `data-email="${esc(CONTACT_EMAIL)}"`].filter(Boolean).join(" ")} novalidate>
  ${REPO_URL
    ? `<div class="privacy" role="note">${ICON.shield}<p><strong>Requests on GitHub are public.</strong> Anyone can read them.${CONTACT_EMAIL ? " Requests by email go only to the library's maintainers." : ""} Don't include names, photos or any details that could identify a learner or family.</p></div>`
    : `<div class="privacy" role="note">${ICON.shield}<p><strong>Requests go to the library's maintainers by email.</strong> Don't include names, photos or any details that could identify a learner or family.</p></div>`}
  <h2 class="group-header">The program</h2>
  <div class="grouped-card fields">
    <label class="field"><span>Skill or goal <em class="req">required</em></span>
      <input name="name" required maxlength="120" placeholder="For example: Answering yes/no questions"></label>
    <label class="field"><span>Domain</span>
      <select name="domain"><option value="">Not sure</option>${domains}</select></label>
    <label class="field"><span>What should the learner be able to do? <em class="req">required</em></span>
      <textarea name="what" required rows="4" maxlength="2000" placeholder="Describe the skill in everyday words."></textarea></label>
    <label class="field"><span>Research you know of <em class="opt">optional</em></span>
      <textarea name="research" rows="3" maxlength="2000" placeholder="Citations, DOIs or links. Please don't attach PDFs."></textarea></label>
  </div>

  <h2 class="group-header">About you</h2>
  <div class="grouped-card fields">
    <label class="field"><span>Your role <em class="opt">optional</em></span>
      <select name="role"><option value="">Prefer not to say</option><option>BCBA or BCaBA</option><option>RBT</option><option>Parent or caregiver</option><option>Teacher</option><option>Speech or occupational therapist</option><option>Other</option></select></label>
    <label class="field"><span>Anything else <em class="opt">optional</em></span>
      <textarea name="other" rows="3" maxlength="2000"></textarea></label>
  </div>

  <p class="form-error" id="request-error" role="alert" hidden></p>
  <button type="submit" class="primary-button">${REPO_URL ? "Continue on GitHub" : "Continue in your email app"}</button>
  ${REPO_URL && CONTACT_EMAIL ? `<button type="submit" class="secondary-button" data-via="email">Send by email instead</button>` : ""}
  <div class="center" id="request-fallback" hidden>
    <p id="request-status" role="status">${REPO_URL ? "Your request opened on GitHub. It is posted only when you submit it there." : "Your email app should have opened with the request. We receive it only when you press Send there."}</p>
    <p><a id="request-link" href="#" target="_blank" rel="noopener">${REPO_URL ? "GitHub didn't open? Open your request ›" : "Email didn't open? Open your request ›"}</a></p>
    ${CONTACT_EMAIL ? `<p>No email app? <button type="button" class="link-button" id="request-copy">Copy the request</button> and send it from any email to ${esc(CONTACT_EMAIL)}.</p>
    <textarea id="request-copy-text" class="copy-fallback" readonly hidden aria-label="Request text to copy"></textarea>` : ""}
  </div>
  <p class="fine center">${REPO_URL ? `Opens a pre-filled request. GitHub needs a free account${CONTACT_EMAIL ? "; email doesn't" : ""}.` : `Opens a pre-filled email to ${esc(CONTACT_EMAIL)}.`}</p>
</form>` : `<div class="grouped-card"><p>Requests open soon. A contact address will be listed here.</p></div>`}

<h2 class="group-header">Before you ask</h2>
<div class="grouped-card">${bulletList([
    "Check [Browse](browse.html): planned topics are listed under each domain as \"Coming\".",
    ...(REPO_URL ? [`See [requests other people have made](${REPO_URL}/issues?q=is%3Aissue+in%3Atitle+%22New+program%22) and add a 👍 to ones you'd use.`] : []),
    "Requests are reviewed by a BCBA. Not every request becomes a program.",
  ])}</div>`;
  return page({
    title: `${SITE_NAME} · Request a program`,
    description: "Ask for a new ABA program or goal to be added to the library.",
    tab: "request",
    path: "request.html",
    largeTitle: "Request a program",
    body,
  });
}

const sectionId = (title) => "s-" + title.toLowerCase().replace(/[^a-z]+/g, "-");
function protocolSection(title, html, prefix = "") {
  return `<section class="card section" id="${prefix}${sectionId(title)}"><h3>${esc(title)}</h3>${html}</section>`;
}

/// The Goal section. Its "How this fits the research" note (same words, shown in full once opened)
/// is collapsed so the teaching steps are closer to the top. Printing opens it (site.js).
function goalHTML(markdown) {
  const lead = "**How this fits the research.**";
  const at = markdown.indexOf(lead);
  if (at < 0) return blocksHTML(markdown);
  return `${blocksHTML(markdown.slice(0, at).trim())}<details class="research-note"><summary>How this fits the research</summary>${blocksHTML(markdown.slice(at + lead.length).trim())}</details>`;
}

/// The optional "For the BCBA" sections (response definitions, measurement, fidelity and so on), closed
/// until someone opens them. Printing the regular protocol opens them (site.js).
function bcbaHTML(markdown, prefix = "") {
  const parts = simplifiedParts(markdown).map((part) => `${part.title ? `<h4>${esc(part.title)}</h4>` : ""}${blocksHTML(part.markdown)}`).join("");
  const full = /^### Measurement$/m.test(markdown);
  return `<details class="card section bcba-sections${full ? "" : " bcba-short"}" id="${prefix}${sectionId(BCBA_HEADING)}"><summary><h3>${BCBA_HEADING}</h3><span class="fine">${full ? "Scoring, measurement, goals and a fidelity checklist" : "What a correct and an incorrect response look like"}</span></summary>${parts}</details>`;
}

/// "Teach first" and "Teach next" (teaching-order.yml), at the end of the Protocol tab on a program's
/// own page. Not printed and not on the Program Sets page: it helps pick a program, not run one.
const TEACHING_ORDER_TITLE = "What to teach first and next";
const hasTeachingOrder = (p) => Boolean(p.teachFirst || p.teachNext);
function teachingOrderHTML(p) {
  if (!hasTeachingOrder(p)) return "";
  const list = (heading, items) => items
    ? `<h4>${heading}</h4><ul>${items.map((x) => `<li>${x.slug ? `<a href="${x.slug}.html">${esc(x.title)}</a>` : `${esc(x.title)} ${IN_DEVELOPMENT}`}<span class="fine">${esc([x.reason, x.note].filter(Boolean).map((t) => t.replace(/\.?$/, ".")).join(" "))}</span></li>`).join("")}</ul>`
    : "";
  return `<section class="card section teaching-order" id="${sectionId(TEACHING_ORDER_TITLE)}"><h3>${TEACHING_ORDER_TITLE}</h3><p class="fine">${TEACHING_ORDER_NOTE}</p>${list("Teach first", p.teachFirst)}${list("Teach next", p.teachNext)}</section>`;
}

/// A row of links to the parts people look for most, under the tabs on phones. Wide screens have
/// the "On this page" sidebar instead. `labels`: [section title, short label].
const JUMP_PROTOCOL = [["Teaching procedure", "Teaching steps"], ["Prompting strategy", "Prompting"], ["Error correction", "Errors"],
  ["Assent and stopping", "When to stop"], ["Reinforcement", "Rewards"], ["Mastery criteria", "Mastery"], ["Example targets", "Targets"], [BCBA_HEADING, BCBA_HEADING], [TEACHING_ORDER_TITLE, "Teach next"]];
const JUMP_SIMPLIFIED = [["Steps", "Steps"], ["If they get it wrong or don't respond", "Errors"], ["When to stop and tell your BCBA", "When to stop"],
  ["Rewards", "Rewards"], ["When it's learned", "Mastery"]];
function jumpLinks(tab, labels, titles) {
  const prefix = tab === "simplified" ? "simple-" : "";
  const links = labels.filter(([title]) => titles.includes(title));
  return links.length
    ? `<nav class="jump-links" aria-label="Jump to a section">${links.map(([title, label]) => `<a href="#${prefix}${sectionId(title)}" data-tab="${tab}">${esc(label)}</a>`).join("")}</nav>`
    : "";
}

/// Extra pieces of the short handout (Print > Short handout): when not to use the program, which the
/// simplified protocol leaves to the supervisor, and one line with version, review status, sources
/// link and credit in place of the full source list. Hidden everywhere else.
const handoutTop = (p) => (p.whenNotToUse
  ? `<section class="card section handout-only"><h3>When not to use this</h3>${blocksHTML(p.whenNotToUse)}</section>` : "");
function handoutFoot(p) {
  const url = `${SITE_URL ? `${SITE_URL}/` : ""}programs/${p.slug}.html#sources`;
  const review = isReviewed(p) ? `${reviewedLabel(p)}, ${p.reviewedDate}` : "Draft, BCBA review pending";
  return `<div class="handout-only handout-foot"><p><strong>${esc(p.title)}</strong>, version ${esc(p.version)} (${esc(review)}). ${esc(p.disclaimer)} Ask your BCBA before changing any step.</p><p>Sources and full protocol: ${esc(url)}</p><p>${esc(CREDIT_TEXT)}</p></div>`;
}

/// Splits the simplified protocol on "### " headings (same rule as the app's SimplifiedProtocol.parts).
function simplifiedParts(markdown) {
  const parts = [];
  let title = "";
  let lines = [];
  const flush = () => {
    const body = lines.join("\n").trim();
    if (body || title) parts.push({ title, markdown: body });
    lines = [];
  };
  for (const line of (markdown || "").split("\n")) {
    const m = line.trim().match(/^### (.+)$/);
    if (m) { flush(); title = m[1].trim(); } else lines.push(line);
  }
  flush();
  return parts;
}

/// The Simplified panel: plain-language steps for behavior technicians, or a "not yet" note.
function simplifiedHTML(p, prefix = "") {
  if (!p.simplifiedProtocol) {
    return `<div class="card unavailable-card"><h3>No simplified version yet</h3><p>Use the Protocol tab for now. A plain-language version for behavior technicians is on the way.</p></div>`;
  }
  const intro = `<p class="simplified-intro">Plain-language steps for behavior technicians. Ask your BCBA before changing any step.</p>`;
  return intro + simplifiedParts(p.simplifiedProtocol)
    .map((part) => (part.title ? protocolSection(part.title, blocksHTML(part.markdown), `${prefix}simple-`) : `<div class="card section">${blocksHTML(part.markdown)}</div>`))
    .join("\n");
}

// Keep in step with Program.reReviewNote in the app (ProgramKit).
const RE_REVIEW_NOTE = "Our BCBA reviewer is re-reading every program in full, one at a time. This is the last approved version.";

/// Pieces of a program page, shared by the program page and the Program Sets page.
/// `prefix` keeps section ids unique when several programs share one page.
function programParts(program, prefix = "") {
  // Names of other published programs become links to them (relative to the page this goes on).
  const folder = prefix ? "programs/" : "";
  const p = mapProgramText(program, (t) =>
    linkPublished(t, MENTIONS, (slug) => (slug === program.slug ? null : `${folder}${slug}.html`)));
  const tags = p.assessmentTags.length
    ? `<div class="card tags-card assessment-tags"><p class="small-heading">Assessment tags</p><div class="chip-flow">${p.assessmentTags
        .map((t) => `<span class="pill">${esc(tagLabel(t))}</span>`)
        .join("")}</div></div>`
    : "";

  const draftBanner = isReviewed(p)
    ? p.beingReReviewed
      ? `<div class="draft-banner re-review" role="note">${ICON.clock}<div><strong>Being re-reviewed.</strong> ${RE_REVIEW_NOTE} <a href="${prefix ? "" : "../"}how-programs-are-made.html#early-approvals">Read why</a></div></div>`
      : ""
    : `<div class="draft-banner" role="note">${ICON.clock}<div><strong>Draft · BCBA review pending</strong><br>This version has not been reviewed by a BCBA yet. Wording may change. Items marked ⚑ are clinical decisions still waiting for BCBA approval.${p.pendingDefaults?.length ? ` <mark class="default-pending">Highlighted text</mark> is shared clinical wording, used by several programs, that is also waiting for BCBA approval.` : ""}</div></div>`;

  const sectionTitles = ["Goal", ...(p.whenNotToUse ? ["When not to use this"] : []), "Prerequisites", "Materials",
    "Teaching procedure", "Prompting strategy", "Error correction", ...(p.assentAndStopping ? ["Assent and stopping"] : []), "Reinforcement", "Mastery criteria", "Generalization", "Example targets", ...(p.forBCBA ? [BCBA_HEADING] : [])];
  const protocol = [
    protocolSection("Goal", goalHTML(p.goal), prefix),
    p.whenNotToUse ? protocolSection("When not to use this", blocksHTML(p.whenNotToUse), prefix) : "",
    protocolSection("Prerequisites", bulletList(p.prerequisites), prefix),
    protocolSection("Materials", bulletList(p.materials), prefix),
    protocolSection("Teaching procedure", blocksHTML(p.teachingProcedure), prefix),
    protocolSection("Prompting strategy", blocksHTML(p.promptingStrategy), prefix),
    protocolSection("Error correction", blocksHTML(p.errorCorrection), prefix),
    p.assentAndStopping ? protocolSection("Assent and stopping", blocksHTML(p.assentAndStopping), prefix) : "",
    protocolSection("Reinforcement", blocksHTML(p.reinforcement), prefix),
    protocolSection("Mastery criteria", `<p>${inline(p.masteryCriteria)}</p>`, prefix),
    protocolSection("Generalization", blocksHTML(p.generalization), prefix),
    protocolSection("Example targets", `<div class="chip-flow">${p.targets.map((t) => `<span class="pill">${inline(t)}</span>`).join("")}</div>`, prefix),
    p.forBCBA ? bcbaHTML(p.forBCBA, prefix) : "",
  ].filter(Boolean).join("\n");

  const sourceCard = (s) => {
      const c = apa(s);
      const pub = publisherURL(s);
      const pm = pubMedURL(s);
      const review = s.role === "Review";
      return `<article class="card source">
  <div class="source-top"><span class="badge ${review ? "badge-review-role" : "badge-reviewed"}">${esc(s.role)}</span><span class="year">${inline(s.year)}</span></div>
  <h3>${esc(s.title)}</h3>
  <p class="citation">${c.html}</p>
  ${s.design ? `<p class="evidence"><strong>Evidence:</strong> ${inline(sourceEvidenceLine(s)).replace(/not confirmed/g, '<mark class="placeholder">not confirmed</mark>')}</p>` : ""}
  ${s.evidenceNote ? `<p class="evidence-note">${inline(s.evidenceNote)}</p>` : ""}
  <p>${inline(s.summary)}</p>
  <p class="source-actions">
    ${pub ? `<a href="${esc(pub)}" rel="noopener">${ICON.external}View on publisher site</a>` : ""}
    <button type="button" class="link-button" data-copy="${esc(c.text)}">${ICON.copy}<span>Copy citation</span></button>
  </p>
  ${pm ? `<p class="also"><a href="${esc(pm)}" rel="noopener">Also on PubMed ›</a></p>` : ""}
</article>`;
  };
  // Grouped by kind so primary evidence, reviews and professional guidance are never mixed up.
  const SOURCE_GROUPS = [
    ["primary", "Primary studies", "Investigations with their own participants. The participant total on this page adds up these studies only; we have not checked whether any of them share participants."],
    ["review", "Reviews", "Reviews summarize other studies. Their study and participant counts are given in their own entries and are not added to the total above."],
    ["guidance", "Professional guidance", "Guidance from professional or public-health organizations. Not research studies."],
  ];
  const sources = `<p class="evidence-overview"><strong>Evidence at a glance:</strong> ${esc(p.evidenceSummary)}</p>` + SOURCE_GROUPS.map(([kind, heading, note]) => {
    const list = p.sources.filter((s) => sourceKind(s) === kind);
    return list.length ? `<h3 class="group-header source-group">${heading} · ${list.length}</h3><p class="fine pad">${note}</p>\n${list.map(sourceCard).join("\n")}` : "";
  }).join("\n");

  const simplified = simplifiedHTML(p, prefix);
  const simplifiedTitles = simplifiedParts(p.simplifiedProtocol).map((x) => x.title).filter(Boolean);

  return { tags, draftBanner, sectionTitles, protocol, simplified, simplifiedTitles, sources };
}

function reportPage(programs, contentVersion) {
  const sorted = [...programs].sort((a, b) => a.title.localeCompare(b.title, "en"));
  const picker = DOMAIN_ORDER.map((domain) => {
    const inDomain = sorted.filter((p) => p.domain === domain);
    if (!inDomain.length) return "";
    return `<h3 class="group-header">${esc(domain)}</h3><ul class="grouped">${inDomain
      .map(
        (p) => `<li class="pick" data-slug="${esc(p.slug)}"><label class="check-row">
  <input type="checkbox" value="${esc(p.slug)}" data-title="${esc(p.title)}" data-former="${esc((p.formerTitles || []).join("\n"))}" data-status="${isReviewed(p) ? "reviewed" : "pending"}" data-meta="${esc([p.subsection, skillsLabel(p)].filter(Boolean).join(" · "))}">
  <span class="row-text"><span class="row-title">${esc(p.title)}</span><span class="row-sub">${esc(metaLine(p))}</span></span>
</label></li>`
      )
      .join("")}</ul>`;
  }).join("");

  const articles = sorted
    .map((p) => {
      const { tags, draftBanner, protocol, simplified, sources } = programParts(p, `r-${p.slug}-`);
      const fallback = p.simplifiedProtocol
        ? ""
        : `<p class="draft-banner print-simplified-only">No simplified version of this program yet. The regular protocol is shown.</p>`;
      return `<article class="report-program" id="r-${esc(p.slug)}" data-slug="${esc(p.slug)}" hidden>
<header class="program-header">
  <p class="report-num">Program <span data-num></span></p>
  <h2>${esc(p.title)}</h2>
  <p class="meta">${esc(metaLine(p))}</p>
  ${tags}
  <p class="badges">${reviewBadge(p)}<span class="version">Version ${esc(p.version)}</span>${studies(p)}</p>
  <p class="status-text"><strong>Status:</strong> ${isReviewed(p) ? `${reviewedLabel(p)} (version ${esc(p.version)}, ${esc(p.reviewedDate)}). Reviewed by ${esc(reviewedByText(p))}.` : `Draft, BCBA review pending (version ${esc(p.version)})`}</p>
  ${reviewExplanation(p, "")}
  ${draftBanner}
  <p class="summary">${inline(p.summary)}</p>
  <p class="disclaimer">${ICON.shield}<span>${esc(p.disclaimer)}</span></p>
  <p class="safety-note"><strong>Safety and stopping:</strong> Follow this program's steps for when to stop, when the learner says no or is upset, and when to tell the BCBA. ${p.assentAndStopping ? `They are in "When not to use this" and "Assent and stopping" (regular protocol) and "When to stop and tell your BCBA" (simplified protocol), all included below.` : `They are in Error correction (regular protocol) and "If they get it wrong or don't respond" (simplified protocol), both included below.`}</p>
</header>
<div class="panel${p.simplifiedProtocol ? " version-regular" : ""}">
${fallback}
${protocol}
${reviewRecord(p)}
</div>
${p.simplifiedProtocol ? `<div class="panel version-simplified">
<h3 class="print-only">Simplified protocol</h3>
${handoutTop(p)}
${simplified}
${reviewRecord(p)}
${handoutFoot(p)}
</div>` : ""}
<details class="report-sources"><summary>Sources · ${esc(studiesLabel(p))}</summary><div class="panel">${sources}</div></details>
<p class="report-open"><a href="${programHref(p, "")}">Open the program page ›</a></p>
</article>`;
    })
    .join("\n");

  const body = `
<p class="lead">Put several programs together, such as every program in a progress report, to read, share or print all their protocols from one page.</p>
<div class="report-toolbar">
  <button type="button" class="pill-button" data-open="picker">${ICON.plus}<span>Add programs</span></button>
  <button type="button" class="pill-button" data-open="paste">${ICON.copy}<span>Paste a list</span></button>
  <button type="button" class="pill-button" id="report-from-saved">${ICON.bookmark}<span>Add saved programs</span></button>
  <span class="toolbar-spacer"></span>
  ${shareMenu()}
</div>
<p class="fine" id="report-saved-result" aria-live="polite"></p>
<p class="fine report-note" id="share-note">Sharing sends a link with only the program names in this list. Anyone who opens it sees the latest version of each program on this site when they open it, with its version number and review status. Nothing about a client is in the link. Your list is kept only in this browser. Don't add client names or details.</p>

<div class="import-banner" id="report-import" role="alert" hidden>
  <p id="report-import-text"></p>
  <p class="import-actions"><button type="button" class="pill-button primary" data-import="replace">Replace my list</button><button type="button" class="pill-button" data-import="keep">Keep my list</button></p>
</div>

<div class="unavailable" id="report-empty">
  ${ICON.clipboard}
  <h2>No programs yet</h2>
  <p>Tap <strong>Add programs</strong> or <strong>Paste a list</strong> to build a set.</p>
</div>

<p class="report-undo" id="report-undo" role="status" hidden>List cleared. <button type="button" class="link-button" id="report-undo-button">Undo</button></p>
<section id="report-contents" hidden>
  <h2 class="group-header">In this set · <span id="report-count"></span></h2>
  <p class="fine">Shows the latest content on this site (content ${esc(contentVersion)}). Each program shows the version and review status you are seeing.</p>
  <ol class="grouped report-list" id="report-list"></ol>
  <p class="report-clear"><button type="button" class="link-button danger" id="report-clear">Clear list</button></p>
</section>

<div id="report-programs">
${articles}
</div>

${searchDataScript(programs)}
<div class="sheet-backdrop" id="sheet-backdrop" hidden></div>
<div class="sheet" id="picker" role="dialog" aria-modal="true" aria-labelledby="picker-title" hidden>
  <div class="sheet-head"><h2 id="picker-title">Add programs</h2><button type="button" class="link-button strong" data-close>Done</button></div>
  <label class="search-field">${ICON.search}<span class="sr-only">Search</span><input type="search" id="picker-q" placeholder="Search programs" autocomplete="off"></label>
  <div class="sheet-body">${picker}<p class="empty" id="picker-empty" role="status" hidden>No programs match.</p></div>
</div>
<div class="sheet" id="paste" role="dialog" aria-modal="true" aria-labelledby="paste-title" hidden>
  <div class="sheet-head"><h2 id="paste-title">Paste a list</h2><button type="button" class="link-button strong" data-close>Done</button></div>
  <p class="paste-warning" id="paste-warning"><strong>Program names only.</strong> Don't paste a whole report, and never names, initials, dates of birth or anything else that identifies a client.</p>
  <p class="fine" id="paste-help">One program per line. Numbers, bullets and common names (for example “Receptive ID” or “Brushing teeth”) are fine. You'll see what matched before anything is added. The box is emptied as soon as you check the list; your text is not shown again, saved, put in links or sent anywhere. Only the programs you confirm are kept.</p>
  <label class="field"><span class="sr-only">Program names</span><textarea id="paste-text" aria-describedby="paste-warning paste-help" autocomplete="off" spellcheck="false" rows="8" placeholder="Requesting favorite items&#10;Handwashing&#10;Matching"></textarea></label>
  <button type="button" class="primary-button" id="paste-add">Check list</button>
  <div id="paste-preview" aria-live="polite"></div>
  <p id="paste-result" aria-live="polite"></p>
</div>`;
  return page({
    title: `${SITE_NAME} · Program Sets`,
    description: "Put several ABA programs together and read, share or print all their protocols from one page.",
    tab: "report",
    path: "report.html",
    largeTitle: "Program Sets",
    body,
  });
}

/// Attribution for one program, for the Copy attribution button: title, version, canonical URL,
/// credit, licence link and an editable change statement. This is the library's recommended
/// wording; the formal terms are the CC BY 4.0 licence itself.
function attributionText(p) {
  const url = SITE_URL ? `${SITE_URL}/programs/${p.slug}.html` : `programs/${p.slug}.html`;
  return `"${p.title}" (version ${p.version}), ABA Program Library contributors, ${url}. Licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Changes: [describe what you changed, or write "none"]. Run under the supervision of a BCBA.`;
}

function programPage(p) {
  const base = "../";
  // GitHub links only while the repository is public; corrections go by email otherwise.
  const editLink = REPO_URL ? `<a href="${REPO_URL}/edit/main/${p.file}">${ICON.pencil}Suggest an edit</a>` : "";
  const fileLink = REPO_URL ? `<a href="${REPO_URL}/blob/main/${p.file}">View source file</a>` : "";
  const correction = correctionHref(p);
  const correctionLink = correction ? `<a href="${esc(correction)}">${ICON.flag}Report a problem</a>` : "";
  const emailLink = REPO_URL && CONTACT_EMAIL ? `<a href="${esc(correctionMailto(p))}">${ICON.flag}Report by email</a>` : "";

  const { tags, draftBanner, sectionTitles, protocol, simplified, simplifiedTitles, sources } = programParts(p);

  const reviewed = reviewRecord(p, base);
  const protocolTitles = hasTeachingOrder(p) ? [...sectionTitles, TEACHING_ORDER_TITLE] : sectionTitles;

  const navBar = `<div class="nav-bar">
  <a class="back" href="${base}index.html">${ICON.chevronLeft}<span>Programs</span></a>
  <span class="nav-title">${esc(p.title)}</span>
  <span class="nav-actions">
    ${shareMenu()}
    ${bookmarkButton(p)}
  </span>
</div>`;

  const aside = `<aside class="program-aside" aria-label="On this page">
  <div class="card aside-card">
    <p class="small-heading">Protocol</p>
    <ul class="toc">${protocolTitles.map((t) => `<li><a href="#${sectionId(t)}" data-tab="protocol">${esc(t)}</a></li>`).join("")}</ul>
    <p class="small-heading toc-gap">Simplified</p>
    <ul class="toc">${
      simplifiedTitles.length
        ? simplifiedTitles.map((t) => `<li><a href="#simple-${sectionId(t)}" data-tab="simplified">${esc(t)}</a></li>`).join("")
        : `<li><a href="#simplified" data-tab="simplified">Not written yet</a></li>`
    }</ul>
    <p class="small-heading toc-gap">Sources</p>
    <ul class="toc"><li><a href="#sources" data-tab="sources">${esc(studiesLabel(p))}</a></li></ul>
  </div>
  <div class="card aside-card aside-actions">
    <button type="button" class="link-button" data-print="regular">${ICON.share}<span>Print regular protocol</span></button>
    <button type="button" class="link-button" data-print="simplified">${ICON.list}<span>Print simplified protocol</span></button>
    <button type="button" class="link-button" data-print="handout">${ICON.list}<span>Print short handout</span></button>
    <button type="button" class="link-button" data-copy="${esc(attributionText(p))}" data-copy-label="Copy attribution">${ICON.copy}<span>Copy attribution</span></button>
    <a href="${base}about.html#display-settings">${ICON.info}Display settings</a>
    ${editLink}
    ${correctionLink}
    ${emailLink}
  </div>
</aside>`;

  const body = `<div class="program-layout"><div class="program-main">
<header class="program-header">
  <h1>${esc(p.title)}</h1>
  <p class="meta">${esc(metaLine(p))}</p>
  ${tags}
  <p class="badges">${reviewBadge(p)}<span class="version">v${esc(p.version)}</span></p>
  <p class="disclaimer">${ICON.shield}<span>${esc(p.disclaimer)}</span></p>
  ${draftBanner}
  <p class="summary">${inline(p.summary)}</p>
  <details class="review-details"><summary>Review and research details</summary>
  ${reviewExplanation(p, base)}
  <p>${studies(p)}</p>
  </details>
</header>

<div class="segmented" role="tablist" aria-label="Section">
  <button type="button" role="tab" id="tab-protocol" aria-controls="protocol" aria-selected="true">Protocol</button>
  <button type="button" role="tab" id="tab-simplified" aria-controls="simplified" aria-selected="false">Simplified</button>
  <button type="button" role="tab" id="tab-sources" aria-controls="sources" aria-selected="false">Sources</button>
</div>

<div id="protocol" role="tabpanel" aria-labelledby="tab-protocol" class="panel${p.simplifiedProtocol ? " version-regular" : ""}">
${jumpLinks("protocol", JUMP_PROTOCOL, protocolTitles)}
${protocol}
${teachingOrderHTML(p)}
${reviewed}
</div>

<div id="simplified" role="tabpanel" aria-labelledby="tab-simplified" class="panel${p.simplifiedProtocol ? "" : " no-simplified"}">
<h2 class="print-only">Simplified protocol</h2>
${p.simplifiedProtocol ? "" : `<p class="draft-banner print-simplified-only">No simplified version of this program yet. The regular protocol is shown.</p>`}
${jumpLinks("simplified", JUMP_SIMPLIFIED, simplifiedTitles)}
${p.simplifiedProtocol ? handoutTop(p) : ""}
${simplified}
${p.simplifiedProtocol ? reviewed + handoutFoot(p) : ""}
</div>

<div id="sources" role="tabpanel" aria-labelledby="tab-sources" class="panel">
<h2 class="print-only">Sources</h2>
${sources}
<p class="fine pad">Summaries are original. Read the full articles on the publisher's site.</p>
</div>
<p class="print-only credit">${esc(SITE_NAME)} · ${esc(p.title)}, version ${esc(p.version)} · ${esc(CREDIT_TEXT)}</p>

${editLink || correctionLink || fileLink ? `<div class="contribute">
  ${editLink}
  ${correctionLink}
  ${emailLink}
  ${fileLink}
</div>` : ""}
</div>
${aside}
</div>`;

  return page({
    title: `${p.title} · ${SITE_NAME}`,
    description: p.summary,
    base,
    tab: "search",
    kind: "program",
    path: `programs/${p.slug}.html`,
    ogType: "article",
    navBar,
    body,
  });
}

/// Privacy and terms for the website. Short because the site has no accounts, no cookies and no
/// tracking beyond optional cookieless visit counts. The wording needs the maintainer's approval.
function privacyPage() {
  const contact = CONTACT_EMAIL
    ? `Questions about this page: <a href="${esc(mailto(CONTACT_EMAIL, "Privacy"))}">${esc(CONTACT_EMAIL)}</a>.`
    : "";
  const body = `
<p class="group-footer">Last updated ${PRIVACY_UPDATED}.</p>

<h2 class="group-header">Privacy</h2>
<div class="grouped-card">${bulletList([
    "**No accounts and no cookies.** This site never asks for your name or email address, and it sets no cookies.",
    "**Your saved programs stay on your device.** Saved programs, your program set and the display settings (\"Show assessment tags\", \"Compact program list\", and whether you last opened Protocol or Simplified) are kept in this browser's local storage. They are never sent to us. Clearing this site's data in your browser removes them. Anyone else who uses this browser can see them.",
    "**Pasted lists.** Text you paste into \"Paste a list\" on the Program Sets page is read in your browser and discarded; only the program names you confirm are kept, in this browser. A shared Program Sets link contains program names only, and it always opens the current version of each program, not a fixed copy.",
    ...(ANALYTICS_SRC
      ? ["**Visit counts.** We count visits with Vercel Web Analytics, which uses no cookies. It records the page, the site you came from, your country or region, and your browser, operating system and device type, and only as totals. It does not identify you or follow you to other websites."]
      : []),
    "**Hosting.** The site is hosted by Vercel, which handles technical request data such as IP addresses to deliver pages and block abuse, under [Vercel's privacy policy](https://vercel.com/legal/privacy-policy).",
    "**Email.** If you write to us, we use your message and address only to reply and to improve the library. Please never include anything that could identify a client.",
    ...(REPO_URL ? ["**GitHub.** Requests and corrections you post on GitHub are public and show your GitHub username. GitHub handles them under [its privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)."] : []),
    "**Links to studies** go to publishers and PubMed, which have their own privacy policies.",
  ])}</div>

<h2 class="group-header">The iPhone and iPad app</h2>
<div class="grouped-card">${bulletList([
    "**The app collects no personal information.** It has no accounts, no ads, no analytics and no tracking.",
    "**What stays on your device.** Your saved programs, your program set and your display settings are stored by the app on your device only and are never sent to us. If you back up your device, they are part of that backup. Deleting the app removes them from the device. Text you paste into \"Paste a list\" is not stored.",
    "**Program updates.** When it opens, the app downloads the current program list from this website. The request says nothing about you or how you use the app; Vercel handles it like any visit to this site (see Hosting above).",
    "**PDFs and sharing.** Protocols are turned into PDFs on your device and go only where you send them.",
    "**Email and links.** If you email us or open a link from the app, the points above about email, GitHub and links to studies apply.",
  ])}</div>

<h2 class="group-header">Terms of use</h2>
<div class="grouped-card">${bulletList([
    "**An educational resource for professionals.** The programs are general teaching protocols drawn from published research. They are not an individual treatment plan, a diagnosis or medical advice.",
    "**Run under the supervision of a BCBA.** The supervising BCBA decides whether a program fits a learner and how to adapt it.",
    "**Licences.** Program content may be shared and adapted under [CC BY 4.0](license-content.html) with credit. The code is under the [MIT License](license-code.html).",
    "**No warranty.** The library is provided as is. We work to keep it accurate, and corrections are welcome.",
    "**Not affiliated** with the BACB or with the publishers of VB-MAPP or Vineland.",
  ])}
${contact ? `<p class="fine">${contact}</p>` : ""}</div>`;
  return page({
    title: `${SITE_NAME} · Privacy and terms`,
    description: "How the ABA Program Library handles your data, and the terms for using it.",
    path: "privacy.html",
    largeTitle: "Privacy and terms",
    kind: "license",
    body,
  });
}

/// Help for the iPhone and iPad app. The App Store listing and the app's About screen link here;
/// it isn't in the site's own navigation or sitemap while the app isn't on the App Store.
function supportPage() {
  const email = CONTACT_EMAIL ? `[${CONTACT_EMAIL}](${mailto(CONTACT_EMAIL, "App support")})` : "";
  const body = `
<h2 class="group-header">Get help</h2>
<div class="grouped-card">${bulletList([
    ...(email ? [`**Questions or problems with the app:** write to ${email}. Say whether you use an iPhone or iPad, and which iOS or iPadOS version.`] : []),
    "**A mistake in a protocol or a source:** open the program and use **Report a problem**. A BCBA reviews every correction.",
    "**A program that isn't in the library:** [request it](request.html).",
    "Please never include anything that could identify a client.",
  ])}</div>

<h2 class="group-header">Common questions</h2>
<div class="grouped-card">${bulletList([
    "**Does the app need an internet connection?** No. The programs are stored on your device. When you're online, the app checks for new and updated programs.",
    "**Where are my saved programs and program set?** On your device only. We never receive them.",
    "**Can I print a protocol?** Yes. Open a program or your program set, tap the share button, then print or save the PDF.",
    "**Who writes the programs?** Each protocol is an original summary of published research, reviewed by a BCBA before it is published. See [How programs are made](how-programs-are-made.html).",
  ])}</div>
<p class="group-footer">Run every program under the supervision of a BCBA. The app is an educational reference, not medical advice. See <a href="privacy.html">Privacy and terms</a>.</p>`;
  return page({
    title: `${SITE_NAME} · App support`,
    description: "Help with the ABA Program Library app for iPhone and iPad.",
    path: "support.html",
    largeTitle: "App support",
    kind: "license",
    body,
  });
}

/// Counts for the "How programs are made" page, worked out from the programs in this build so the
/// page never goes out of date. A source cited by several programs is counted once.
function methodStats(programs) {
  const unique = new Map();
  for (const p of programs) for (const s of p.sources || []) unique.set(s.doi || s.url || s.title, s);
  const sources = [...unique.values()];
  const has = (re) => (s) => re.test(String(s.design || ""));
  const notConfirmedSource = (s) =>
    [s.design, s.participants, s.ages, s.population, s.evidenceNote].some((v) => /not confirmed/i.test(String(v ?? "")));
  const notConfirmed = sources.filter(notConfirmedSource).length;
  return {
    programs: programs.length,
    reviewed: programs.filter(isReviewed).length,
    sources: sources.length,
    singleCase: sources.filter(has(/single-case/i)).length,
    systematic: sources.filter(has(/systematic review|meta-analysis/i)).length,
    groupTrials: sources.filter(has(/randomized|group comparison/i)).length,
    notConfirmed,
    notConfirmedPrograms: programs.filter((p) => (p.sources || []).some(notConfirmedSource)).length,
    withReview: programs.filter((p) => (p.sources || []).some((s) => /systematic review|meta-analysis/i.test(String(s.design || "")))).length,
  };
}

/// "How programs are made": the review process, the reviewer, where the program list and the
/// research came from, how evidence is described and known limits.
/// Written in answer to a BCBA's public questions; the wording needs the maintainer's approval.
const longDate = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });

/// Versions that were published and then withdrawn (withdrawn-versions.yml), for the methods page.
function withdrawnNotes(programs) {
  const bySlug = new Map(programs.map((p) => [p.slug, p]));
  return loadWithdrawn(ROOT).withdrawals.map((w) => {
    const rows = (w.programs || []).filter((x) => bySlug.has(x.slug))
      .map((x) => ({ ...x, p: bySlug.get(x.slug) }))
      .sort((a, b) => a.p.title.localeCompare(b.p.title, "en"))
      .map((x) => `<li><a href="programs/${x.slug}.html">${esc(x.p.title)}</a>: version ${esc(x.version)}, approved ${esc(x.approved)}</li>`);
    if (!rows.length) return "";
    return `<p class="withdrawn-note">${esc(w.note)}</p>
<details class="review-history"><summary>Withdrawn on ${esc(longDate(w.date))} (${rows.length})</summary><ul class="history">${rows.join("")}</ul></details>`;
  }).join("\n");
}

/// Said plainly next to the dates, because the first approvals were recorded many at a time.
const EARLY_APPROVALS =
  "Our first approvals, in December 2026, were done in large groups. We are now re-reading every program one at a time. A program gets a new review date only when that reading is finished. Earlier dates stay listed so the record is complete.";

/// Which current approvals are first reviews and which are re-reviews, from each program's
/// reviewedDate and reviewHistory only. It says nothing about how long a review took, because
/// that is not recorded.
function reviewDatesSection(programs) {
  const reviewed = programs.filter(isReviewed);
  if (!reviewed.length) return "";
  const again = reviewed.filter((p) => p.reviewHistory?.length);
  const first = reviewed.filter((p) => !p.reviewHistory?.length);
  const count = (k) => `${k} ${k === 1 ? "program" : "programs"}`;
  const byDate = [...new Set(reviewed.map((p) => p.reviewedDate))].sort().map((d) => {
    const on = (list) => list.filter((p) => p.reviewedDate === d).length;
    return `**${longDate(d)}:** ${count(on(reviewed))} (${on(first)} reviewed for the first time, ${on(again)} reviewed again after a change).`;
  });
  const byTitle = (a, b) => a.title.localeCompare(b.title, "en");
  const link = (p) => `<a href="programs/${p.slug}.html">${esc(p.title)}</a>`;
  const historyRow = (p) => {
    const past = [...p.reviewHistory].sort((a, b) => compareVersions(a.version, b.version))
      .map((h) => `${esc(h.version)} on ${esc(h.reviewedDate)}`).join(", ");
    return `<li>${link(p)}: version ${past}; now ${esc(p.version)} on ${esc(p.reviewedDate)}</li>`;
  };
  return `<h2 class="group-header" id="early-approvals">When programs were reviewed</h2>
<div class="grouped-card"><p>${EARLY_APPROVALS}</p>
${bulletList([
    "The date on a program is the date its **current version** was approved.",
    ...byDate,
    ...(again.length ? [`**${count(again.length)}** had an earlier version reviewed before the current one. When a program changes, it needs a new approval, and that replaces the date shown. The earlier dates stay in its review history.`] : []),
    "These dates show when an approval was recorded. How long each review took is not recorded, so we don't state it.",
  ])}
${again.length ? `<details class="review-history"><summary>Reviewed again after a change (${again.length})</summary><ul class="history">${again.sort(byTitle).map(historyRow).join("")}</ul></details>` : ""}
${first.length ? `<details class="review-history"><summary>Reviewed once so far (${first.length})</summary><ul class="history">${first.sort(byTitle).map((p) => `<li>${link(p)}: version ${esc(p.version)} on ${esc(p.reviewedDate)}</li>`).join("")}</ul></details>` : ""}
${withdrawnNotes(programs)}</div>

`;
}

function methodsPage(programs) {
  const n = methodStats(programs);
  const reviewers = REVIEWERS.length
    ? bulletList(REVIEWERS.map(reviewerWithCertification))
    : "<p>No reviewers listed yet.</p>";
  const contact = CONTACT_EMAIL ? `[${CONTACT_EMAIL}](${mailto(CONTACT_EMAIL, "BCBA reviewer")})` : "";
  const body = `
<div class="grouped-card"><p>This page explains how the programs in this library are written, checked and sourced, including what is not done yet. It is meant to help you decide how much to rely on a program. In short: each program is a summary of common ABA teaching practice with published studies as examples. <strong>One BCBA</strong> reviews every program before it is published. There has been <strong>no independent or peer review</strong> yet.</p></div>

<h2 class="group-header">What "${ONE_REVIEWER}" means here</h2>
<div class="grouped-card">${bulletList([
    `**One reviewer.** Every published program has been approved by the BCBA listed below. The first approvals were done in large groups, so every program is now being re-read in full. A program loses its **Being re-reviewed** notice only when that reading is finished. Right now that is the only reviewer, and it is also the person who runs the library. No second BCBA, outside expert or peer-review process has checked the programs yet. The badge changes to **Independently reviewed** only when a qualified reviewer who did not develop the program has also reviewed that version.`,
    "**What the review checks:** that the steps are clinically sound and safe for the skill; that each study summary and its details (design, number of participants, ages) agree with what we could read of the cited paper; that citations and links are correct; that the text is original; that the safety sections fit the skill; and that every clinical choice not taken directly from a study (a prompt delay, a mastery criterion, a stopping rule) is acceptable as written.",
    "**What it could not always check:** when only an abstract could be read, some study details could not be compared with the paper itself. Those details are marked **not confirmed from the full text**. A program can be approved and published with details marked that way.",
    "**What it does not do:** it is not a formal rating of each study's methodological quality, it is not a systematic review, and it is not a review of any learner's individual plan.",
    "**A review covers one version.** If a program changes after it is approved, the site marks it **BCBA review pending** again until it is reviewed again. Earlier reviews stay listed on the program with the version they covered.",
    `**How it is enforced.** Approvals are recorded by a script, not typed by hand. It refuses to approve a program that still has an open flag, a placeholder, or a study detail filled in only as "unconfirmed". It does **not** refuse a detail written out as "not confirmed from the full text"; that wording stays visible in the source's entry. Right now ${n.notConfirmed} of the ${n.sources} sources have at least one such detail, and ${n.notConfirmedPrograms} of the ${n.programs} published programs cite at least one of them. The script also stores a fingerprint of the approved text, so any later change is detected.`,
  ])}</div>

${reviewDatesSection(programs)}<h2 class="group-header">Who reviews</h2>
<div class="grouped-card">${reviewers}
<p>The reviewer is a BCBA with clinical experience with children and adults across skill acquisition, functional communication, adaptive living skills and behavior reduction.</p>
<p>A BCBA certification shows training and supervised experience in behavior analysis in general. It does not by itself show expertise in every skill area in this library, and you should weigh the review with that in mind.</p>
<p class="fine">Certification can be verified in the BACB certificant registry.</p></div>

<h2 class="group-header">Where the program list came from</h2>
<div class="grouped-card">${bulletList([
    "The list of programs was written first, as a list of skills commonly taught in early ABA programs, grouped into this library's own five areas (Language, Social, Play, Daily Living, Academic). The research for each program was searched for afterwards.",
    "VB-MAPP areas and Vineland-3 subdomains were used as a reference while the list was put together, and each program was then matched to the closest area by hand. Those matches are approximate and appear only as optional tags for BCBAs (the \"Show assessment tags\" switch on the About page). No assessment item, milestone or wording is used.",
    "VB-MAPP and Vineland are trademarks of their respective owners. This library is not affiliated with or endorsed by them.",
  ])}</div>

<h2 class="group-header">How the research was found</h2>
<div class="grouped-card">${bulletList([
    "For each program we searched PubMed, PubMed Central, Crossref and journal publishers' sites for studies that taught that skill, mostly in behavior-analytic journals. Where a systematic review or meta-analysis of the procedure exists, it is cited, so a program does not rest on one or two papers.",
    "The search was thorough but not systematic: there was no registered protocol, no fixed search strings and no second person screening results. Relevant studies may have been missed.",
    "Every citation links to its DOI, PubMed or publisher page so you can check it. No article text or PDF is copied onto this site; summaries are written in our own words.",
  ])}</div>

<h2 class="group-header">How the evidence is described</h2>
<div class="grouped-card">${bulletList([
    "Each protocol describes a procedure that is common practice in ABA. The cited studies are examples of that practice, not proof that the exact protocol works for every learner. Each program says this in a short **How this fits the research** note.",
    "That note gives a plain strength-of-evidence count: how many studies, of what kind, and how many participants in total. It also names a systematic review where one exists.",
    "Each source lists its design, number of participants, their ages and who took part. We show these details instead of giving a grade, because no formal quality rating has been applied to the studies.",
    "Participant totals on cards and in the research notes add up primary studies only. A review's own counts stay in its entry and are never added. We have not checked whether different studies share participants, so a total may count some people twice.",
    `Across the ${n.programs} published programs there are ${n.sources} different sources: ${n.singleCase} single-case experiments, ${n.systematic} systematic reviews or meta-analyses, ${n.groupTrials} group studies, and the rest narrative reviews, guidelines or other designs. Most of the evidence is small single-case research.`,
  ])}</div>

<h2 class="group-header">Full text and abstracts</h2>
<div class="grouped-card">${bulletList([
    "Many sources were read in full, but not all. When one could not be, it was usually because the paper is behind a paywall we could not get through.",
    `For those, the summary was written from the abstract and the publisher's details, and the source's entry says so. A detail the abstract does not give (for example the exact single-case design or the participants' ages) is written as **not confirmed from the full text**: at least one detail of ${n.notConfirmed} of the ${n.sources} sources.`,
    "The protocol steps are not copied from any single paper. They describe common practice, and are checked against the papers that were read in full and against the reviews cited.",
  ])}</div>

<h2 class="group-header">Use of AI tools</h2>
<div class="grouped-card">${bulletList([
    "AI-assisted tools were used while drafting the programs and during the literature review, for example to help find studies and write first drafts of protocols and summaries.",
    "The maintaining BCBA approves every program before it is published and takes responsibility for what is published.",
    "AI-assisted content has its own limits, especially around accuracy and the interpretation of research. That is another reason independent review is wanted.",
  ])}</div>

<h2 class="group-header">In place now, and planned</h2>
<div class="grouped-card">${bulletList([
    "**In place:** one BCBA review per version, recorded by a script with a fingerprint of the approved text; the site refuses to show an approval that no longer matches; dated review history on each program; study details per source; proposed clinical changes kept out of the site until approved.",
    "**Planned, not done:** independent BCBA reviewers; specialist (AAC, speech-language, occupational therapy) review for programs in their areas; a published quality rating for single-case research; a systematic search for each program.",
  ])}</div>

<h2 class="group-header">Known limits</h2>
<div class="grouped-card">${bulletList([
    "One reviewer, who also runs the library. No independent review yet.",
    "No formal appraisal of each study's quality, and no systematic search.",
    "Most cited studies are single-case experiments with a few participants each, often young autistic children, so results may not carry over to other learners.",
    "Some study details come from abstracts only or could not be confirmed from the full text, as marked.",
    "AI-assisted tools were used in drafting and the literature review, so errors of accuracy or interpretation are possible even after review.",
    "Programs are general teaching guides. They are a starting point for a BCBA's own assessment and clinical judgment, not an individual treatment plan.",
    `Published so far: ${n.reviewed} reviewed programs. More are in review.`,
  ])}</div>

<h2 class="group-header">Help make it better</h2>
<div class="grouped-card">${bulletList([
    `**BCBAs who want to review programs** are very welcome. The goal is for BCBAs with experience in different areas to create and review programs, so the library keeps growing with as much expertise behind it as possible. Reviewers are listed on this page with their certification number. ${contact ? `Write to ${contact}.` : ""}`,
    "**Found a mistake** in a protocol, a study summary or a citation? Use **Report a problem** on the program, or the Contribute section of the [About page](about.html). Corrections on GitHub are public, so describe the problem only and never include anything that could identify a client.",
    "**Plans:** we are just getting started. Next steps are adding independent BCBA reviewers and looking at a published quality rating for single-case research to apply to the cited studies.",
  ])}</div>`;
  return page({
    title: `${SITE_NAME} · How programs are made`,
    description: "How the ABA Program Library's programs are written, sourced and reviewed, and their known limits.",
    path: "how-programs-are-made.html",
    largeTitle: "How programs are made",
    kind: "license",
    body,
  });
}

/// Contribute: who can help and how, how contributions are reviewed, and what is not built yet.
/// Uses only working routes (Request, Report a problem, GitHub issues once the repository is public, the contact address). No
/// contributor or reviewer is named here who has not agreed to it.
function contributePage() {
  const email = CONTACT_EMAIL ? `<a href="${esc(mailto(CONTACT_EMAIL, "Contributing to the ABA Program Library"))}">${esc(CONTACT_EMAIL)}</a>` : "";
  const reviewerMail = CONTACT_EMAIL
    ? `[write to ${CONTACT_EMAIL}](${mailto(CONTACT_EMAIL, "Reviewing for the ABA Program Library", "Your name and credential:\nCertification number, for the public registry check:\nAreas you have experience in:\nAny conflicts of interest, for example a related product or curriculum you sell:\n")})`
    : "contact the maintainers";
  const body = `
<p class="lead">The library is built by the people who use it. Everyone is welcome: practitioners, technicians, autistic people and other learners, advocates, caregivers, teachers and therapists.</p>
<div class="privacy" role="note">${ICON.shield}<p><strong>Never send anything that could identify a client</strong>: no names, initials, ages, places, photos, session notes or reports. Describe the program or the problem only.</p></div>

<h2 class="group-header">Ways to help</h2>
<div class="grouped-card">${bulletList([
    "**Request a program** that isn't here: [Request](request.html).",
    "**Report a mistake** in a protocol, a simplified protocol, a study summary or a citation: use **Report a problem** on the program's page. It fills in the program's title and version for you.",
    "**Suggest research**: a study or review we missed, with its DOI or link.",
    "**Plain-language and accessibility feedback**: wording a technician or caregiver found hard, and anything on the site that doesn't work with a screen reader, keyboard, zoom or your device.",
    "**Social validity feedback**: whether a goal or procedure feels respectful and useful to the learners and families it is for. Autistic people's and caregivers' views are especially wanted.",
    "**Materials** you made yourself and can share under CC BY 4.0 (data sheets, visuals). Please don't send material you didn't make or don't have the right to share.",
    "**Write a program** with the library's template, as a BCBA or with one.",
    `**Review programs** as a BCBA, or as an AAC, speech-language or occupational therapy specialist for programs in your area: ${reviewerMail}.`,
  ])}${email ? `<p>${REPO_URL ? `For anything above, open a <a href="${REPO_URL}/issues">GitHub issue</a> (public, needs a free account) or write to ${email}. To write or edit a program, start with the <a href="${REPO_URL}/blob/main/CONTRIBUTING.md">contributing guide</a>.` : `Everything above goes to ${email} for now.`}</p>` : ""}</div>

<h2 class="group-header">How a contribution is handled</h2>
<div class="grouped-card"><ol class="steps-list">
  <li><strong>Intake.</strong> A maintainer reads every message. Nothing is published automatically.</li>
  <li><strong>Evidence check.</strong> Citations are looked up at the DOI, PubMed or publisher page; study details are checked against the full text where we can read it, and marked "not confirmed" where we can't.</li>
  <li><strong>Clinical review.</strong> A BCBA reviews the change against the reviewer checklist. Changes to goals, response definitions, prompts, criteria, safety rules or technician steps always need this.</li>
  <li><strong>Revisions.</strong> The reviewer may ask for changes. Differences of opinion are recorded and settled by the reviewing BCBA, or by a second reviewer when one is available.</li>
  <li><strong>Versioned release.</strong> The approved program gets a new version number. Its earlier reviews stay in its review history.</li>
  <li><strong>Later corrections.</strong> Corrections, retractions of cited studies and new evidence reopen a program for review, and the change is recorded in its history.</li>
</ol></div>

<h2 class="group-header">For reviewers</h2>
<div class="grouped-card">${bulletList([
    "Reviewers are listed publicly with their credential and certification number, which a maintainer checks in the certifying body's registry before adding them.",
    "Each reviewer discloses conflicts of interest (for example, selling a related curriculum or product) when they join. A reviewer does not give the independent review of a program they helped write.",
    "Independent reviews are wanted first for programs about safety, intimate care, physical assistance and behavior reduction.",
    "The site shows \"Independently reviewed\" only after a documented review by a qualified reviewer who did not develop that version. None has happened yet, so every reviewed program shows \"BCBA reviewed · 1 reviewer\".",
  ])}</div>

<h2 class="group-header">Not built yet</h2>
<div class="grouped-card">${bulletList([
    REPO_URL
      ? "Submitting directly on this site and a public roadmap are planned, not available. For now requests and corrections go through GitHub or email."
      : "Submitting directly on this site, tracking the status of a request, voting on requests and a public roadmap are planned, not available. For now everything goes by email.",
    ...(REPO_URL ? [] : ["The source files will be on GitHub once the repository is public."]),
  ])}</div>

<h2 class="group-header">Credit</h2>
<div class="grouped-card"><p>Contributors are credited with their permission in the program's history and, in future, on a contributors list. Nobody is listed without agreeing to it.</p></div>`;
  return page({
    title: `${SITE_NAME} · Contribute`,
    description: "How to request, correct, write and review programs for the ABA Program Library.",
    path: "contribute.html",
    largeTitle: "Contribute",
    kind: "license",
    body,
  });
}

// ---------- build ----------

const REVIEWERS = loadPublicReviewers();
const SEARCH_TERMS = loadSearchTerms(ROOT, null).terms;
const IN_DEVELOPMENT_PROGRAMS = loadInDevelopment({ includeDrafts: INCLUDE_DRAFTS, includeBacklog: INCLUDE_BACKLOG });
const programs = loadPrograms({ includeDrafts: INCLUDE_DRAFTS, includeBacklog: INCLUDE_BACKLOG, withFile: true, markPendingDefaults: true });
// Published programs only, so a name is linked only when its page exists.
const MENTIONS = mentionIndex(programs);
// programs.json (read by the app) carries the plain wording, without preview markers.
const unmark = (v) => (typeof v === "string" ? stripPending(v) : Array.isArray(v) ? v.map(unmark) : v);
const indexPrograms = programs.map(({ file, ...p }) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, k === "sources" ? v : unmark(v)])));
const contentVersion = createHash("sha256").update(JSON.stringify(indexPrograms)).digest("hex").slice(0, 12);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, "programs"), { recursive: true });
cpSync(join(ROOT, "website/assets"), join(OUT, "assets"), { recursive: true });
writeFileSync(join(OUT, ".nojekyll"), "");

writeFileSync(join(OUT, "index.html"), searchPage(programs));
writeFileSync(join(OUT, "browse.html"), browsePage(programs));
writeFileSync(join(OUT, "saved.html"), savedPage(programs));
writeFileSync(join(OUT, "report.html"), reportPage(programs, contentVersion));
writeFileSync(join(OUT, "about.html"), aboutPage(programs, contentVersion));
writeFileSync(join(OUT, "request.html"), requestPage());
writeFileSync(join(OUT, "privacy.html"), privacyPage());
writeFileSync(join(OUT, "support.html"), supportPage());
writeFileSync(join(OUT, "how-programs-are-made.html"), methodsPage(programs));
writeFileSync(join(OUT, "contribute.html"), contributePage());
writeFileSync(join(OUT, "license-content.html"), licensePage("LICENSE-CONTENT", "Content licence (CC BY 4.0)", "license-content.html", attributionHelper()));
writeFileSync(join(OUT, "license-code.html"), licensePage("LICENSE", "Code licence (MIT)", "license-code.html"));
for (const p of programs) writeFileSync(join(OUT, "programs", `${p.slug}.html`), programPage(p));
writeFileSync(
  join(OUT, "programs.json"),
  JSON.stringify({ formatVersion: 1, contentVersion, reviewers: REVIEWERS, library: libraryIndexBlock(ROOT, LIBRARY), searchTerms: searchData(programs, SEARCH_TERMS, IN_DEVELOPMENT_PROGRAMS).terms, programs: indexPrograms }, null, 2) + "\n"
);
writeFileSync(
  join(OUT, "404.html"),
  page({
    title: `${SITE_NAME} · Not found`,
    description: "Page not found.",
    // The host serves 404.html at any missing path, so its links start at the site root.
    base: "/",
    tab: "",
    noindex: true,
    largeTitle: "Not found",
    body: `<div class="unavailable">${ICON.search}<h2>This page doesn't exist</h2><p><a href="/index.html">Search all programs</a></p></div>`,
  })
);

const isoDay = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : /^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? String(d) : null);

// robots.txt and sitemap.xml. Previews disallow everything; the public build lists every
// indexable page (Saved is per-browser and 404 is not a page, so both are left out).
writeFileSync(
  join(OUT, "robots.txt"),
  NOINDEX ? "User-agent: *\nDisallow: /\n" : `User-agent: *\nAllow: /\n${SITE_URL ? `\nSitemap: ${SITE_URL}/sitemap.xml\n` : ""}`
);
if (SITE_URL && !NOINDEX) {
  const entries = [
    ["", null], ["browse.html", null], ["report.html", null], ["request.html", null], ["about.html", null], ["how-programs-are-made.html", null], ["contribute.html", null],
    ["privacy.html", null], ["license-content.html", null], ["license-code.html", null],
    ...[...programs]
      .sort((a, b) => a.slug.localeCompare(b.slug))
      .map((p) => [`programs/${p.slug}.html`, isoDay(p.reviewedDate)]),
  ];
  writeFileSync(
    join(OUT, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      entries.map(([path, lastmod]) => `  <url><loc>${esc(`${SITE_URL}/${path}`)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`).join("\n") +
      `\n</urlset>\n`
  );
}

// Unresolved template placeholders must never reach a published page (validate.js checks the
// sources; this checks what was actually written, including text that comes from this script).
const leaks = [];
(function scan(dir) {
  for (const name of readdirSync(dir)) {
    const f = join(dir, name);
    if (statSync(f).isDirectory()) scan(f);
    else if (/\.(html|json)$/.test(name)) {
      const text = readFileSync(f, "utf8");
      if (PLACEHOLDER_RE.test(text) || new RegExp(DEFAULT_TOKEN.source).test(text) || text.includes(PENDING_OPEN) || text.includes(PENDING_CLOSE)) leaks.push(f.replace(OUT + "/", ""));
    }
  }
})(OUT);
if (leaks.length) {
  console.error(`Unresolved [PLACEHOLDER], [REVIEW], {{default:…}} token or default marker in: ${leaks.join(", ")}`);
  process.exit(1);
}

const drafts = programs.filter((p) => !isReviewed(p)).length;
console.log(
  `Built ${programs.length} program page(s)` + (drafts ? ` (${drafts} draft)` : "") + ` into ${OUT.replace(ROOT + "/", "")}/`
);
