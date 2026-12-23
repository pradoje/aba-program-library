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
    if (!Array.isArray(t.terms) || !t.terms.length) errors.push(`${where}: needs a "terms" list`);
    for (const s of [...(t.programs || []), ...(t.related || [])]) {
      if (knownSlugs && !knownSlugs.has(s)) errors.push(`${where}: unknown program "${s}"`);
    }
    if (t.planned && (t.programs?.length || t.related?.length)) errors.push(`${where}: a planned topic cannot also list programs`);
    return { terms: (t.terms || []).map(String), programs: t.programs || [], related: t.related || [], note: t.note || "", planned: t.planned || "" };
  });
  return { terms, errors };
}

/// Searchable text of a program: summary, domain, subsection, skill tags and example targets.
export const searchText = (p) => [p.summary, p.domain, p.subsection, ...p.skillType, ...p.targets].map(withoutLabels).join(" \n ");

/// The JSON the pages embed for ABASearch.buildIndex. Only published programs are included, and
/// curated terms are limited to them.
export function searchData(programs, terms) {
  const shown = new Set(programs.map((p) => p.slug));
  return {
    programs: programs.map((p) => ({ slug: p.slug, title: p.title, formerTitles: p.formerTitles || [], text: searchText(p) })),
    terms: terms
      .map((t) => ({ ...t, programs: t.programs.filter((s) => shown.has(s)), related: t.related.filter((s) => shown.has(s)) }))
      // A term whose programs are all unpublished is left out entirely, so nothing hints at them.
      .filter((t) => t.programs.length || t.related.length || t.planned),
  };
}
