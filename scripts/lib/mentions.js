// Finds where one program's text names another program ("see Matching", "teach Undressing first").
//
// The approved text in programs/ is never edited. At build time, loadPrograms() (programs.js) adds
// "[in development]" after the name of a program the build does not publish, so the website,
// programs.json and the app all say it is not available yet. The website also turns names of
// published programs into links (build-site.js). Both use findMentions() below, and
// tests/mentions.test.js fails when a cross-reference in a published program is not recognized.

export const IN_DEVELOPMENT = "[in development]";

// Names used in program text that are not simply the title (or the title without its brackets).
const OTHER_NAMES = {
  "accepting-no-and-waiting": ["Accepting no and waiting"],
  "asking-for-a-break-or-saying-no": ["Asking for a Break"],
  "picture-exchange-communication": ["PECS program"],
};

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/// Every name a program is mentioned by: title, title without a bracketed part, earlier titles.
function namesOf(p) {
  const titles = [p.title, ...(p.formerTitles || []), ...(OTHER_NAMES[p.slug] || [])];
  return [...new Set(titles.flatMap((t) => [t, t.replace(/\s*\([^)]*\)\s*$/, "")]))].filter(Boolean);
}

/// Index of every program's names, longest first so "Following a Schedule" wins over a shorter name.
export function mentionIndex(programs) {
  const bySlug = new Map();
  const names = [];
  for (const p of programs) for (const name of namesOf(p)) {
    const key = name.toLowerCase();
    if (!bySlug.has(key)) { bySlug.set(key, p.slug); names.push(name); }
  }
  names.sort((a, b) => b.length - a.length);
  return { bySlug, re: names.length ? new RegExp(`(?<![\\w-])(?:${names.map(escapeRe).join("|")})(?![\\w-])`, "gi") : null };
}

/// Program names in a piece of text: [{ slug, start, end }]. A name counts only when it is written
/// as a name: it starts with a capital letter and is not just the first word of a sentence, step or
/// heading (or it is in quotation marks). "Practice with role play" and "Matching needs a prompt"
/// are ordinary words, not references. Text already inside a Markdown link is left alone.
export function findMentions(text, index) {
  if (typeof text !== "string" || !index.re) return [];
  const links = [...text.matchAll(/\[[^\]]*\]\([^)]*\)/g)].map((m) => [m.index, m.index + m[0].length]);
  const found = [];
  for (const m of text.matchAll(index.re)) {
    const start = m.index, end = start + m[0].length;
    if (!/^[A-Z]/.test(m[0])) continue;
    if (links.some(([a, b]) => start >= a && end <= b)) continue;
    const quoted = /["“]$/.test(text.slice(0, start)) && /^["”]/.test(text.slice(end));
    const before = text.slice(0, start).replace(/[ \t"“*_(]+$/, "");
    if (!quoted && (!before || /[.!?:\n]$/.test(before) || /(?:^|\n)\s*(?:[-*•]|\d+[.)]|#+)$/.test(before))) continue;
    found.push({ slug: index.bySlug.get(m[0].toLowerCase()), start, end });
  }
  return found;
}

/// Rewrites text piece by piece: `edit({ slug, name })` returns { name, after }, where `name`
/// replaces the program's name and `after` goes behind it (and behind a closing quotation mark
/// and the word "program", so it reads `"Role play" [in development]`).
function rewrite(text, index, edit) {
  let out = "", at = 0;
  for (const m of findMentions(text, index)) {
    const change = edit({ slug: m.slug, name: text.slice(m.start, m.end) });
    if (!change) continue;
    const tail = change.after ? text.slice(m.end).match(/^["”]?(?: program\b)?/)[0] : "";
    out += text.slice(at, m.start) + (change.name ?? text.slice(m.start, m.end)) + tail + (change.after || "");
    at = m.end + tail.length;
  }
  return out + (typeof text === "string" ? text.slice(at) : "");
}

/// Adds "[in development]" after each program name whose slug is not in `publishedSlugs`.
export const labelUnpublished = (text, index, publishedSlugs) =>
  typeof text !== "string" ? text
    : rewrite(text, index, ({ slug }) => (publishedSlugs.has(slug) ? null : { after: ` ${IN_DEVELOPMENT}` }));

/// Links each program name (Markdown) that `href(slug)` gives an address for.
export const linkPublished = (text, index, href) =>
  typeof text !== "string" ? text
    : rewrite(text, index, ({ slug, name }) => { const to = href(slug); return to ? { name: `[${name}](${to})` } : null; });

/// Text without the label, for search.
export const withoutLabels = (text) => (typeof text === "string" ? text.split(` ${IN_DEVELOPMENT}`).join("") : text);
