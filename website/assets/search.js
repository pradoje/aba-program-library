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
//
// Programs that are written but not published are known here by title only (`development`). They
// are named as "in development" and are never a match, a related program or something to add.
//
// A term with a `message` names something the library has no program for by design (a teaching
// procedure, a behavior plan, a topic not covered). The search says so, and shows only programs
// with the words in their title or curated terms, never ones that merely mention them.
//
// Small typos ("toothbrsh") are corrected only when nothing else was found, and `corrected` says
// what was searched instead. A corrected pasted line is always a suggestion, never added by itself.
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

  /// data: { programs: [{ slug, title, formerTitles, text }], terms: [{ terms, programs, related, note, planned, message, development }] }
  /// `development` holds titles of programs that are not published.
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
        message: t.message || "",
        development: t.development || [],
        label: list[0] || "",
      };
    });
    // Words that lead to each program in development, and every word a typo can be corrected to
    // (titles and curated terms): folded word -> the word as written.
    var development = {}, vocabulary = {};
    var learn = function (text) {
      normalize(text).split(/[^a-z0-9]+/).forEach(function (w) {
        if (w.length >= MIN_TYPO_LENGTH && !vocabulary[stem(w)]) vocabulary[stem(w)] = w;
      });
    };
    programs.forEach(function (p) { learn(p.title); });
    (data.terms || []).forEach(function (t) {
      var list = t.terms || [];
      // Procedure names are recognized but never offered as a correction: "shaing" is "sharing".
      if (!t.message) list.forEach(learn);
      (t.development || []).forEach(function (title) {
        development[title] = (development[title] || tokens(title)).concat(tokens(list.join(" ")));
      });
    });
    var known = {};
    programs.forEach(function (p) { p.titleWords.concat(p.words).forEach(function (w) { known[w] = true; }); });
    terms.forEach(function (t) { t.keys.join(" ").split(" ").forEach(function (w) { known[w] = true; }); });
    return { programs: programs, bySlug: bySlug, terms: terms, development: development, vocabulary: vocabulary, known: known };
  }

  // Words shorter than this are never corrected: "mads" could be "mand", "mats" or "mad".
  var MIN_TYPO_LENGTH = 5;

  /// Edits between two words (missing, extra, wrong or swapped letters), or `max + 1` when more.
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var before = null, prev = [], row, i, j;
    for (j = 0; j <= b.length; j++) prev.push(j);
    for (i = 1; i <= a.length; i++) {
      row = [i];
      for (j = 1; j <= b.length; j++) {
        row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
      }
      before = prev;
      prev = row;
    }
    return prev[b.length];
  }

  /// The closest known word: one edit for 5 to 7 letters, two for longer words, same first letter.
  /// The start of a longer word counts too, so "toothbrsh" reaches "toothbrushing".
  function closest(index, w) {
    if (w.length < MIN_TYPO_LENGTH) return null;
    var max = w.length >= 8 ? 2 : 1, best = null;
    Object.keys(index.vocabulary).sort().forEach(function (v) {
      if (v[0] !== w[0]) return;
      var whole = distance(w, v, max), cost = whole * 2;
      for (var n = Math.max(MIN_TYPO_LENGTH, w.length - max); n < Math.min(v.length, w.length + max + 1); n++) {
        cost = Math.min(cost, distance(w, v.slice(0, n), max) * 2 + 1);   // a whole word wins a tie
      }
      if (cost <= max * 2 + 1 && (!best || cost < best.cost)) best = { word: index.vocabulary[v], cost: cost };
    });
    return best && best.word;
  }

  /// The query with its misspelled words replaced, or "" when nothing needs or allows a change.
  function correct(index, query) {
    var changed = false, possible = true;
    var out = normalize(query).split(/[^a-z0-9]+/).filter(Boolean).map(function (raw) {
      if (index.known[stem(raw)]) return raw;
      var w = closest(index, stem(raw));
      if (!w) { possible = false; return raw; }
      changed = true;
      return w;
    });
    return possible && changed ? out.join(" ") : "";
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

  /// Search box. Returns { matches: [{slug, score}], related: [slug], note, planned, message, development: [title], corrected, term }.
  /// `matches` is ranked; `related` holds curated related programs not already in `matches`.
  function search(index, query) {
    var out = searchWords(index, query);
    if (out.matches.length || out.related.length || out.planned || out.message || out.development.length) return out;
    var fixed = correct(index, query);
    if (!fixed) return out;
    var second = searchWords(index, fixed);
    if (!(second.matches.length || second.related.length || second.planned || second.development.length)) return out;
    second.corrected = fixed;
    return second;
  }

  function searchWords(index, query) {
    var words = tokens(query);
    var out = { matches: [], related: [], note: "", planned: "", message: "", development: [], corrected: "", term: "" };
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
      else if (hasAll(p.titleWords.concat(p.aliasWords, p.words), words, false)) {
        // Weaker match; more of the words in the title or curated terms ranks higher (20 to 29).
        score = 20 + Math.floor(9 * words.filter(function (w) { return p.titleWords.indexOf(w) >= 0 || p.aliasWords.indexOf(w) >= 0; }).length / words.length);
      }
      if (score && !(term && term.message && score < 50)) out.matches.push({ slug: p.slug, score: score });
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
      out.message = term.message;
      out.development = term.development.slice();
      out.term = term.label;
    }
    if (!out.matches.length && !out.related.length && !out.development.length && !out.message) {
      out.development = Object.keys(index.development).filter(function (title) { return hasAll(index.development[title], words, true); }).sort();
    }
    return out;
  }

  /// One pasted line. Returns
  ///   { status: "exact", slug }                     one program named exactly: added without asking
  ///   { status: "suggest", slugs, note, development }  possible programs: the user must confirm one
  ///   { status: "development", development }        only programs that are not published yet
  ///   { status: "planned", planned }                a topic the library does not have yet
  ///   { status: "message", message }                something the library doesn't cover, and why
  ///   { status: "none" }                            nothing found
  ///   { status: "empty" }                           blank line
  function matchLine(index, line) {
    var text = stripListMarker(line);
    if (!tokens(text).length) return { status: "empty" };
    var k = key(text), c = compact(text);
    var exact = index.programs.filter(function (p) { return p.names.indexOf(k) >= 0 || p.compactNames.indexOf(c) >= 0; });
    if (exact.length === 1) return { status: "exact", slug: exact[0].slug };
    var term = findTerm(index, text);
    if (term && term.exact.length === 1 && !term.related.length && !term.development.length) return { status: "exact", slug: term.exact[0] };
    var slugs = term ? term.exact.concat(term.related) : [];
    var r = search(index, text);
    if (!slugs.length) {
      var strong = r.matches.filter(function (m) { return m.score >= 50; });
      // Weaker matches need a word in the title or curated terms (score over 20), not just anywhere.
      slugs = (strong.length ? strong : r.matches.filter(function (m) { return m.score > 20; })).map(function (m) { return m.slug; }).concat(r.related);
    }
    slugs = slugs.slice(0, 6);
    if (slugs.length) return { status: "suggest", slugs: slugs, note: r.note, development: r.development };
    if (r.development.length) return { status: "development", development: r.development };
    if (r.planned) return { status: "planned", planned: r.planned };
    if (r.message) return { status: "message", message: r.message };
    return { status: "none" };
  }

  return { normalize: normalize, tokens: tokens, key: key, stripListMarker: stripListMarker, buildIndex: buildIndex, search: search, matchLine: matchLine };
});
