// Builds the data for the site's one search index (website/assets/search.js): every published
// program's names and searchable text, plus the curated terms in search-terms.yml.

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { load as yamlLoad } from "js-yaml";
import { withoutLabels } from "./mentions.js";

/// The browser search library (website/assets/search.js), for tests and build checks.
export function loadSearchLib(root) {
  const ctx = {};
  runInNewContext(readFileSync(join(root, "website/assets/search.js"), "utf8"), ctx);
  return ctx.ABASearch;
}

export const SEARCH_TERMS_FILE = "search-terms.yml";

/// Curated terms, checked. Returns { terms, errors }. Slugs not in `knownSlugs` are errors.
export function loadSearchTerms(root, knownSlugs) {
  const file = join(root, SEARCH_TERMS_FILE);
  if (!existsSync(file)) return { terms: [], errors: [] };
  const data = yamlLoad(readFileSync(file, "utf8"));
  const errors = [];
  const terms = (data?.terms || []).map((t, i) => {
    const where = `${SEARCH_TERMS_FILE} entry ${i + 1}`;
    if (t.message && (t.programs?.length || t.related?.length || t.planned)) errors.push(`${where}: "message" is only for topics without programs`);
    if (!Array.isArray(t.terms) || !t.terms.length) errors.push(`${where}: needs a "terms" list`);
    for (const s of [...(t.programs || []), ...(t.related || [])]) {
      if (knownSlugs && !knownSlugs.has(s)) errors.push(`${where}: unknown program "${s}"`);
    }
    return { terms: (t.terms || []).map(String), programs: t.programs || [], related: t.related || [], note: t.note || "", planned: t.planned || "", message: t.message || "" };
  });
  return { terms, errors };
}

/// Searchable text of a program: summary, domain, subsection, skill tags and example targets.
export const searchText = (p) => [p.summary, p.domain, p.subsection, ...p.skillType, ...p.targets].map(withoutLabels).join(" \n ");

/// The JSON the pages embed for ABASearch.buildIndex. Only published programs are included.
/// `inDevelopment` (loadInDevelopment in programs.js) lists the others: a term that names one gets
/// its title under `development`, without a slug, so nothing can link to it or offer to add it.
/// Each of them is also found by its own title. `planned` is dropped once a program is published.
export function searchData(programs, terms, inDevelopment = []) {
  const shown = new Set(programs.map((p) => p.slug));
  const waiting = new Map(inDevelopment.filter((p) => !shown.has(p.slug)).map((p) => [p.slug, p.title]));
  const curated = terms
    .map((t) => {
      const published = t.programs.filter((s) => shown.has(s)), related = t.related.filter((s) => shown.has(s));
      const development = [...t.programs, ...t.related].filter((s) => waiting.has(s)).map((s) => waiting.get(s));
      return { ...t, programs: published, related, note: related.length ? t.note : "", planned: published.length || related.length ? "" : t.planned, development };
    })
    .filter((t) => t.programs.length || t.related.length || t.planned || t.message || t.development.length);
  const byTitle = [...waiting.values()].map((title) => ({
    terms: [...new Set([title, title.replace(/\s*\([^)]*\)/g, ""), ...[...title.matchAll(/\(([^)]*)\)/g)].map((m) => m[1])])],
    programs: [], related: [], note: "", planned: "", development: [title],
  }));
  return {
    programs: programs.map((p) => ({ slug: p.slug, title: p.title, formerTitles: p.formerTitles || [], text: searchText(p) })),
    terms: [...curated, ...byTitle],
  };
}
