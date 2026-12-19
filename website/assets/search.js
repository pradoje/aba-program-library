// One search index for the whole site: Search, Report's program picker and "Paste a list".
// Runs in the browser as window.ABASearch. Node code (tests, build checks) loads it with
// scripts/lib/search.js loadSearchLib(), which runs this same file.
//
// Matching is by whole words, not substrings, so "mand" never finds "command" and "AAC" never
// finds a word that merely contains those letters. Case, accents, punctuation, hyphens, spacing
// and common plurals are ignored ("Brushing-teeth", "brushing teeth", "mands", "ADLs").
//
// Ranking: an exact title, former title or curated exact term first; then programs whose title or
// curated terms contain every word; then programs whose summary, targets or skill tags contain
// every word. Curated "related" programs are returned separately, never mixed with matches.
(function (root, factory) {
  root.ABASearch = factory();
})(globalThis, function () {
  "use strict";

  function normalize(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }

  // Simple English plural folding, applied to every word on both sides, so it only has to be
  // consistent, not linguistically perfect. Short words (acronyms such as "aac", "lr") are kept.
  function stem(w) {
    if (w.length <= 3) return w;
    if (/ies$/.test(w) && w.length > 4) return w.slice(0, -3) + "y";
    if (/(ss|us|is)$/.test(w)) return w;
    if (/(ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
    if (/s$/.test(w)) return w.slice(0, -1);
    return w;
  }

  function tokens(s) {
    return normalize(s)
      .replace(/['’]s\b/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .split(" ")
      .filter(Boolean)
      .map(stem);
  }

  var key = function (s) { return tokens(s).join(" "); };
  var compact = function (s) { return tokens(s).join(""); };

  // A pasted line may start with a number or bullet: "1. Matching", "- Handwashing", "• FCT".
  function stripListMarker(line) {
    return String(line || "").replace(/^\s*(?:\(?\d+[.)]|\(?[a-z][.)]|[-*\u2022\u2023\u25e6\u2043\u2219>]+)\s*/i, "").trim();
  }

  /// data: { programs: [{ slug, title, formerTitles, text }], terms: [{ terms, programs, related, note, planned }] }
  function buildIndex(data) {
    var programs = (data.programs || []).map(function (p) {
      var names = [p.title, p.title.replace(/\([^)]*\)/g, "")].concat(p.formerTitles || []);
      var paren = p.title.match(/\(([^)]*)\)/);
      if (paren) names.push(paren[1]);
      names.push(p.slug.replace(/-/g, " "));
      return {
        slug: p.slug,
        title: p.title,
        names: names.map(key).filter(Boolean),
        compactNames: names.map(compact).filter(Boolean),
        titleWords: tokens(names.join(" ")),
        words: tokens(p.text || ""),
        aliasWords: [],
      };
    });
    var bySlug = {};
    programs.forEach(function (p) { bySlug[p.slug] = p; });
    var terms = (data.terms || []).map(function (t) {
      var list = t.terms || [];
      var exact = (t.programs || []).filter(function (s) { return bySlug[s]; });
      var related = (t.related || []).filter(function (s) { return bySlug[s] && exact.indexOf(s) < 0; });
      exact.forEach(function (s) { bySlug[s].aliasWords = bySlug[s].aliasWords.concat(tokens(list.join(" "))); });
      return {
        keys: list.map(key),
        compactKeys: list.map(compact),
        exact: exact,
        related: related,
        note: t.note || "",
        planned: t.planned || "",
        label: list[0] || "",
      };
    });
    return { programs: programs, bySlug: bySlug, terms: terms };
  }

  function hasAll(haystack, words, prefixLast) {
    return words.every(function (w, i) {
      if (haystack.indexOf(w) >= 0) return true;
      // While typing, the last word may be unfinished: "toothbr" finds "toothbrushing".
      // Only for 3+ letters and only against titles and curated terms (prefixLast).
      if (prefixLast && i === words.length - 1 && w.length >= 3) {
        return haystack.some(function (h) { return h.indexOf(w) === 0; });
      }
      return false;
    });
  }

  function findTerm(index, q) {
    var k = key(q), c = compact(q);
    if (!k) return null;
    for (var i = 0; i < index.terms.length; i++) {
      var t = index.terms[i];
      if (t.keys.indexOf(k) >= 0 || t.compactKeys.indexOf(c) >= 0) return t;
    }
    return null;
  }

  /// Search box. Returns { matches: [{slug, score}], related: [slug], note, planned, term }.
  /// `matches` is ranked; `related` holds curated related programs not already in `matches`.
  function search(index, query) {
    var words = tokens(query);
    var out = { matches: [], related: [], note: "", planned: "", term: "" };
    if (!words.length) {
      out.matches = index.programs.map(function (p) { return { slug: p.slug, score: 0 }; });
      return out;
    }
    var k = key(query), c = compact(query);
    var term = findTerm(index, query);
    index.programs.forEach(function (p) {
      var score = 0;
      if (p.names.indexOf(k) >= 0 || p.compactNames.indexOf(c) >= 0) score = 100;
      else if (term && term.exact.indexOf(p.slug) >= 0) score = 90;
      else if (hasAll(p.titleWords, words, true)) score = 60;
      else if (hasAll(p.aliasWords, words, true)) score = 50;
      else if (hasAll(p.titleWords.concat(p.aliasWords, p.words), words, false)) score = 20;
      if (score) out.matches.push({ slug: p.slug, score: score });
    });
    out.matches.sort(function (a, b) {
      return b.score - a.score || index.bySlug[a.slug].title.localeCompare(index.bySlug[b.slug].title, "en");
    });
    if (term) {
      var shown = {};
      out.matches.forEach(function (m) { shown[m.slug] = true; });
      out.related = term.related.filter(function (s) { return !shown[s]; });
      out.note = term.note;
      out.planned = term.planned;
      out.term = term.label;
    }
    return out;
  }

  /// One pasted line. Returns
  ///   { status: "exact", slug }                     one program named exactly: added without asking
  ///   { status: "suggest", slugs, note }            possible programs: the user must confirm one
  ///   { status: "planned", planned }                a topic the library does not have yet
  ///   { status: "none" }                            nothing found
  ///   { status: "empty" }                           blank line
  function matchLine(index, line) {
    var text = stripListMarker(line);
    if (!tokens(text).length) return { status: "empty" };
    var k = key(text), c = compact(text);
    var exact = index.programs.filter(function (p) { return p.names.indexOf(k) >= 0 || p.compactNames.indexOf(c) >= 0; });
    if (exact.length === 1) return { status: "exact", slug: exact[0].slug };
    var term = findTerm(index, text);
    if (term && term.exact.length === 1 && !term.related.length) return { status: "exact", slug: term.exact[0] };
    if (term && term.planned && !term.exact.length && !term.related.length) return { status: "planned", planned: term.planned };
    var slugs = [];
    if (term) slugs = term.exact.concat(term.related);
    if (!slugs.length) {
      var r = search(index, text);
      slugs = r.matches.filter(function (m) { return m.score >= 50; }).map(function (m) { return m.slug; });
    }
    slugs = slugs.slice(0, 6);
    if (slugs.length) return { status: "suggest", slugs: slugs, note: term ? term.note : "" };
    return { status: "none" };
  }

  return { normalize: normalize, tokens: tokens, key: key, stripListMarker: stripListMarker, buildIndex: buildIndex, search: search, matchLine: matchLine };
});
