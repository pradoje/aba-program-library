// Suggested teaching order (teaching-order.yml): which program to teach before which. Kept outside
// the program files, so a link never changes approved text.

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { load as yamlLoad } from "js-yaml";

export const TEACHING_ORDER_FILE = "teaching-order.yml";
export const TEACHING_ORDER_NOTE = "A suggested order. The supervising BCBA decides.";
const BASES = ["named", "skill", "suggested"];

/// The links, checked: { links, errors }. Slugs not in `knownSlugs` (when given) are errors.
export function loadTeachingOrder(root, knownSlugs = null) {
  const file = join(root, TEACHING_ORDER_FILE);
  if (!existsSync(file)) return { links: [], errors: [] };
  const links = yamlLoad(readFileSync(file, "utf8"))?.links || [];
  const errors = [];
  const seen = new Set();
  links.forEach((l, i) => {
    const where = `${TEACHING_ORDER_FILE} link ${i + 1} (${l.first} > ${l.next})`;
    for (const s of [l.first, l.next]) if (!s || (knownSlugs && !knownSlugs.has(s))) errors.push(`${where}: unknown program "${s}"`);
    if (typeof l.reason !== "string" || !l.reason.trim()) errors.push(`${where}: needs a reason`);
    if (!BASES.includes(l.basis)) errors.push(`${where}: basis must be ${BASES.join(", ")}`);
    const key = `${l.first} ${l.next}`;
    if (seen.has(key)) errors.push(`${where}: listed twice`);
    seen.add(key);
  });
  const loop = findLoop(links);
  if (loop) errors.push(`${TEACHING_ORDER_FILE}: these links form a loop: ${loop.join(" > ")}`);
  return { links, errors };
}

/// A path that comes back to where it started, or null.
function findLoop(links) {
  const next = new Map();
  for (const l of links) next.set(l.first, [...(next.get(l.first) || []), l.next]);
  const done = new Set();
  const visit = (slug, path) => {
    if (path.includes(slug)) return [...path.slice(path.indexOf(slug)), slug];
    if (done.has(slug)) return null;
    for (const n of next.get(slug) || []) {
      const loop = visit(n, [...path, slug]);
      if (loop) return loop;
    }
    done.add(slug);
    return null;
  };
  for (const slug of next.keys()) {
    const loop = visit(slug, []);
    if (loop) return loop;
  }
  return null;
}

/// `teachFirst` and `teachNext` for one program, each left out when empty. An entry has a `slug`
/// only when that program is published, so nothing can link to one that isn't.
export function teachingOrderFor(slug, links, titles, publishedSlugs) {
  const entry = (other, l) => ({
    ...(publishedSlugs.has(other) ? { slug: other } : {}),
    title: titles.get(other), reason: l.reason, ...(l.note ? { note: l.note } : {}),
  });
  const pick = (from, to) => links.filter((l) => l[from] === slug && titles.has(l[to])).map((l) => entry(l[to], l));
  const teachFirst = pick("next", "first");
  const teachNext = pick("first", "next");
  return { ...(teachFirst.length ? { teachFirst } : {}), ...(teachNext.length ? { teachNext } : {}) };
}
