// Small enhancements for the static pages. Everything is readable without JavaScript;
// this adds search filtering, the Protocol / Sources switch, bookmarks (Saved), the
// assessment-tags switch, Copy citation and Print.
(function () {
  "use strict";
  document.documentElement.classList.add("js");

  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  var saved = function () { try { return JSON.parse(store.get("aba.saved", "[]")) || []; } catch (e) { return []; } };

  // The link Share and Copy link use. The Program Sets page swaps in a link that carries its list.
  var shareURL = function () { return location.href.split("#")[0]; };

  function ready(fn) {
    if (document.readyState !== "loading") fn();
    else document.addEventListener("DOMContentLoaded", fn);
  }

  // The one search index (assets/search.js), built from the JSON a page embeds.
  var searchIndex = null;
  function getIndex() {
    if (searchIndex) return searchIndex;
    var el = document.getElementById("search-data");
    if (!el || !window.ABASearch) return null;
    try { searchIndex = window.ABASearch.buildIndex(JSON.parse(el.textContent)); } catch (e) { searchIndex = null; }
    return searchIndex;
  }

  // Programs that are written but not published: named, never linked or offered.
  function developmentText(titles) {
    var some = titles.slice(0, 6);
    return "In development, not available yet: " + some.join(", ") +
      (titles.length > some.length ? " and " + (titles.length - some.length) + " more" : "") +
      ". Programs appear here after a BCBA reviews them.";
  }

  // ---------- Search (index.html) ----------
  function setupSearch() {
    var input = document.getElementById("q");
    var list = document.getElementById("results");
    if (!input || !list) return;
    var cards = Array.prototype.slice.call(list.querySelectorAll(".program-card"));
    var bySlug = {};
    cards.forEach(function (c) { bySlug[c.dataset.slug] = c; });
    var chips = Array.prototype.slice.call(document.querySelectorAll(".chip"));
    var label = document.getElementById("result-label");
    var empty = document.getElementById("empty");
    var relatedWrap = document.getElementById("related-wrap");
    var relatedList = document.getElementById("related");
    var relatedNote = document.getElementById("related-note");
    var plannedNote = document.getElementById("planned-note");
    var reset = document.getElementById("reset-filters");
    var compactToggle = document.getElementById("compact-toggle");
    var domain = "";
    var correctedNote = document.getElementById("corrected-note");
    var skillSelect = document.getElementById("skill");
    var index = getIndex();

    var params = new URLSearchParams(location.search);
    if (params.get("q")) input.value = params.get("q");
    if (params.get("domain")) domain = params.get("domain");
    if (params.get("skill") && skillSelect) {
      skillSelect.value = params.get("skill");
      if (skillSelect.selectedIndex < 0) skillSelect.value = "";
    }

    function passesFilters(card) {
      var skill = skillSelect ? skillSelect.value : "";
      return (!domain || card.dataset.domain === domain) &&
        (!skill || (card.dataset.skills || "").split("|").indexOf(skill) >= 0);
    }

    function update() {
      var q = input.value.trim();
      var result = index ? window.ABASearch.search(index, q) : { matches: cards.map(function (c) { return { slug: c.dataset.slug }; }), related: [], development: [] };
      var shown = [];
      result.matches.forEach(function (m) { var c = bySlug[m.slug]; if (c && passesFilters(c)) shown.push(c); });
      var related = result.related.map(function (s) { return bySlug[s]; }).filter(function (c) { return c && passesFilters(c); });
      cards.forEach(function (c) { c.hidden = true; });
      shown.forEach(function (c) { c.hidden = false; list.appendChild(c); });
      related.forEach(function (c) { c.hidden = false; relatedList.appendChild(c); });
      // Cards not shown go back to the main list, so the next search starts from one place.
      cards.forEach(function (c) { if (c.hidden && c.parentNode !== list) list.appendChild(c); });
      relatedWrap.hidden = related.length === 0;
      relatedNote.textContent = result.note || "Programs related to “" + (result.term || q) + "”. Check each one fits what you need.";

      correctedNote.hidden = !result.corrected;
      correctedNote.textContent = result.corrected ? "Nothing found for “" + q + "”. Showing results for “" + result.corrected + "”." : "";

      plannedNote.hidden = !result.planned && !result.message && !result.development.length;
      plannedNote.textContent = result.development.length ? developmentText(result.development) : "";
      if (result.planned && !result.development.length) {
        plannedNote.appendChild(document.createTextNode("“" + result.planned + "” is a planned topic. There is no program for it yet. "));
        var a = document.createElement("a");
        a.href = "request.html?topic=" + encodeURIComponent(result.planned);
        a.textContent = "Request it ›";
        plannedNote.appendChild(a);
      } else if (result.message && !result.development.length) {
        plannedNote.textContent = result.message;
      }

      var n = shown.length;
      var dz = skillSelect && skillSelect.value ? " tagged " + skillSelect.options[skillSelect.selectedIndex].text : "";
      label.textContent = (n === 1 ? "1 program" : n + " programs") + (domain ? " in " + domain : "") + dz +
        (related.length ? " · " + related.length + " related" : "");
      // A build with no programs shows its own empty-library card instead.
      empty.hidden = n + related.length > 0 || !!empty.dataset.none || !plannedNote.hidden;
      empty.textContent = empty.dataset.none
        ? "No programs are published yet. Programs appear here after a BCBA reviews them."
        : q
        ? "No programs match “" + q + "” yet. Try another word, browse by area, or request a program."
        : "No programs in " + (domain || "this domain") + " yet. More are being drafted.";
      chips.forEach(function (c) {
        var on = c.dataset.domain === domain;
        c.classList.toggle("selected", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
      if (reset) reset.hidden = !(q || domain || (skillSelect && skillSelect.value));

      var url = new URL(location.href);
      if (q) url.searchParams.set("q", q); else url.searchParams.delete("q");
      if (domain) url.searchParams.set("domain", domain); else url.searchParams.delete("domain");
      if (skillSelect && skillSelect.value) url.searchParams.set("skill", skillSelect.value); else url.searchParams.delete("skill");
      url.searchParams.delete("design"); // the filter this one replaced
      history.replaceState(null, "", url);
    }

    input.addEventListener("input", update);
    if (skillSelect) skillSelect.addEventListener("change", update);
    chips.forEach(function (c) {
      c.addEventListener("click", function () { domain = c.dataset.domain; update(); });
    });
    if (reset) reset.addEventListener("click", function () {
      input.value = "";
      domain = "";
      if (skillSelect) skillSelect.value = "";
      update();
      input.focus();
    });
    if (compactToggle) {
      var setCompact = function (on) {
        document.documentElement.classList.toggle("compact-cards", on);
        compactToggle.setAttribute("aria-pressed", on ? "true" : "false");
      };
      setCompact(store.get("aba.compact", "0") === "1");
      compactToggle.addEventListener("click", function () {
        var on = compactToggle.getAttribute("aria-pressed") !== "true";
        store.set("aba.compact", on ? "1" : "0");
        setCompact(on);
      });
    }
    update();
  }

  // ---------- Bookmarks and Saved ----------
  function setupBookmarks() {
    // Drop saved programs this site no longer shows (for example ones moved back to the backlog),
    // quietly. Only pages that list every published program (Search, Saved) know the full set.
    var all = document.querySelector("#results, [data-saved-list]");
    if (all) {
      var known = {};
      all.querySelectorAll(".program-card").forEach(function (c) { known[c.dataset.slug] = true; });
      var kept = saved().filter(function (slug) { return known[slug]; });
      if (kept.length !== saved().length) store.set("aba.saved", JSON.stringify(kept));
    }
    function paint() {
      var s = saved();
      document.querySelectorAll("[data-bookmark]").forEach(function (b) {
        var on = s.indexOf(b.dataset.bookmark) >= 0;
        b.setAttribute("aria-pressed", on ? "true" : "false");
        var name = b.dataset.title ? " " + b.dataset.title : " program";
        b.setAttribute("aria-label", (on ? "Remove from saved:" : "Save") + name);
        b.title = on ? "Remove from saved" : "Save program";
      });
      var list = document.querySelector("[data-saved-list]");
      if (list) {
        var any = false;
        list.querySelectorAll(".program-card").forEach(function (card) {
          var show = s.indexOf(card.dataset.slug) >= 0;
          card.hidden = !show;
          any = any || show;
        });
        document.getElementById("saved-empty").hidden = any;
      }
    }
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-bookmark]");
      if (!b) return;
      var s = saved();
      var i = s.indexOf(b.dataset.bookmark);
      if (i >= 0) s.splice(i, 1); else s.push(b.dataset.bookmark);
      store.set("aba.saved", JSON.stringify(s));
      paint();
    });
    window.addEventListener("storage", paint);
    paint();
  }

  // ---------- Program page: Protocol / Simplified / Sources ----------
  function setupTabs() {
    var tabs = Array.prototype.slice.call(document.querySelectorAll('.segmented [role="tab"]'));
    if (!tabs.length) return;
    function select(id, focus) {
      tabs.forEach(function (t) {
        var on = t.getAttribute("aria-controls") === id;
        t.setAttribute("aria-selected", on ? "true" : "false");
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute("aria-controls")).setAttribute("aria-hidden", on ? "false" : "true");
        if (on && focus) t.focus();
      });
    }
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () {
        var id = t.getAttribute("aria-controls");
        select(id);
        remember(id);
        history.replaceState(null, "", id === "protocol" ? location.pathname + location.search : "#" + id);
      });
      t.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          var next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
          select(next.getAttribute("aria-controls"), true);
          remember(next.getAttribute("aria-controls"));
        }
      });
    });
    // The version last chosen (Protocol or Simplified) opens first on every program. A link to a
    // tab or to a section wins over it.
    function remember(id) { if (id === "protocol" || id === "simplified") store.set("aba.view", id); }
    function openLinked() {
      var linked = location.hash.length > 1 ? document.getElementById(location.hash.slice(1)) : null;
      var panel = linked && linked.closest('[role="tabpanel"]');
      if (!panel) return false;
      select(panel.id);
      if (linked.tagName === "DETAILS") linked.open = true;
      if (linked !== panel) linked.scrollIntoView({ block: "start" });
      return true;
    }
    if (!openLinked()) select(store.get("aba.view", "protocol") === "simplified" ? "simplified" : "protocol");
    window.addEventListener("hashchange", openLinked);

    // Sidebar links ("On this page") switch to the right tab first, then scroll.
    document.querySelectorAll("[data-tab]").forEach(function (link) {
      link.addEventListener("click", function (e) {
        e.preventDefault();
        select(link.dataset.tab);
        var target = document.querySelector(link.getAttribute("href"));
        var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (link.dataset.tab === "sources") target = document.querySelector(".segmented");
        if (target && target.tagName === "DETAILS") target.open = true;
        if (target) target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      });
    });

    // Show the title in the nav bar once the big title scrolls away (like an iOS inline title).
    var h1 = document.querySelector(".program-header h1");
    if (h1 && "IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        document.body.classList.toggle("scrolled", !entries[0].isIntersecting);
      }, { rootMargin: "-48px 0px 0px 0px" }).observe(h1);
    }
  }

  // ---------- About: For BCBAs switch ----------
  function setupTagsSwitch() {
    var compact = document.getElementById("compact-setting");
    if (compact) {
      compact.checked = store.get("aba.compact", "0") === "1";
      compact.addEventListener("change", function () { store.set("aba.compact", compact.checked ? "1" : "0"); });
    }
    var sw = document.getElementById("show-tags");
    if (!sw) return;
    sw.checked = store.get("aba.showTags", "0") === "1";
    sw.addEventListener("change", function () {
      store.set("aba.showTags", sw.checked ? "1" : "0");
      document.documentElement.classList.toggle("show-tags", sw.checked);
    });
  }

  // ---------- Copy citation, Share, Print ----------
  function closeShare() {
    var menu = document.querySelector(".share-menu");
    var toggle = document.querySelector("[data-share-toggle]");
    if (menu) menu.hidden = true;
    if (toggle) toggle.setAttribute("aria-expanded", "false");
  }

  function setupActions() {
    // Printing shows what the page keeps collapsed: review and research details, the research note, the
    // BCBA sections (regular protocol only),
    // and every program's sources in Program Sets.
    var opened = [];
    window.addEventListener("beforeprint", function () {
      opened = [];
      document.querySelectorAll(".review-details:not([open]), .research-note:not([open]), .bcba-sections:not([open]), #report-programs details:not([open])")
        .forEach(function (d) { d.open = true; opened.push(d); });
    });
    window.addEventListener("afterprint", function () { opened.forEach(function (d) { d.open = false; }); });
    var native = document.querySelector("[data-share-native]");
    if (native && navigator.share) native.hidden = false;
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeShare(); });
    document.addEventListener("click", function (e) {
      var copy = e.target.closest("[data-copy]");
      if (copy) {
        var text = copy.dataset.copy;
        var span = copy.querySelector("span");
        var original = copy.dataset.copyLabel || "Copy citation";
        var say = function (t) {
          span.textContent = t;
          setTimeout(function () { span.textContent = original; }, 2200);
        };
        // Clipboard can be unavailable (older browsers, insecure pages): fall back to a prompt-free
        // selection the user can copy by hand.
        var fallback = function () {
          var ta = document.createElement("textarea");
          ta.value = text;
          ta.setAttribute("readonly", "");
          ta.className = "copy-fallback";
          copy.insertAdjacentElement("afterend", ta);
          ta.select();
          var ok = false;
          try { ok = document.execCommand("copy"); } catch (err) {}
          if (ok) { ta.remove(); say("Copied"); } else say("Select the text and copy it");
        };
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { say("Copied"); }, fallback);
        else fallback();
        return;
      }
      // Print or save as PDF: the regular protocol or the simplified one for behavior technicians.
      var printButton = e.target.closest("[data-print]");
      if (printButton) {
        closeShare();
        var root = document.documentElement;
        // The short handout is the simplified protocol without the full source list.
        var handout = printButton.dataset.print === "handout";
        var simple = handout || printButton.dataset.print === "simplified";
        root.classList.toggle("print-simplified", simple);
        root.classList.toggle("print-handout", handout);
        var previousTitle = document.title;
        if (simple) document.title = (handout ? "Handout · " : "Simplified · ") + previousTitle; // suggested PDF file name
        window.addEventListener("afterprint", function () {
          root.classList.remove("print-simplified", "print-handout");
          document.title = previousTitle;
        }, { once: true });
        window.print();
        return;
      }

      // Share menu: Share… (phones and browsers that support it), Copy link, Print.
      var toggle = e.target.closest("[data-share-toggle]");
      var menu = document.querySelector(".share-menu");
      if (toggle && menu) {
        var open = menu.hidden;
        menu.hidden = !open;
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
        return;
      }
      if (e.target.closest("[data-share-native]")) {
        closeShare();
        navigator.share({ title: document.title, url: shareURL() }).catch(function () {});
        return;
      }
      var copyLink = e.target.closest("[data-copy-link]");
      if (copyLink) {
        var label = copyLink.querySelector("span");
        var url = shareURL();
        var show = function (t) {
          label.textContent = t;
          setTimeout(function () { label.textContent = "Copy link"; closeShare(); }, 1500);
        };
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { show("Link copied"); }, function () { show("Couldn't copy"); });
        else show("Couldn't copy");
        return;
      }
      if (menu && !menu.hidden && !e.target.closest(".share-menu")) closeShare();
    });
  }

  // ---------- Request a program: open a pre-filled GitHub issue or email ----------
  function setupRequest() {
    var form = document.getElementById("request-form");
    if (!form) return;
    var error = document.getElementById("request-error");
    // "Request it" links from planned topics prefill the public topic name only.
    var topic = new URLSearchParams(location.search).get("topic");
    if (topic && form.elements.name && !form.elements.name.value) form.elements.name.value = topic.slice(0, 80);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var f = form.elements;
      var name = f.name.value.trim();
      var what = f.what.value.trim();
      if (!name || !what) {
        error.textContent = "Please fill in the skill or goal and what the learner should be able to do.";
        error.hidden = false;
        (name ? f.what : f.name).focus();
        return;
      }
      error.hidden = true;
      var none = "_Not given_";
      var body = [
        "**Program name**", name, "",
        "**Domain**", f.domain.value || "Not sure", "",
        "**What the learner would learn to do**", what, "",
        "**Research you know of (optional)**", f.research.value.trim() || none, "",
        "**Requester's role**", f.role.value || none, "",
        "**Anything else**", f.other.value.trim() || none, "",
        "_Sent from the website's Request a program page._",
      ].join("\n");
      // A GitHub issue while the repository is public; an email to the maintainers otherwise, or
      // when the person picks "Send by email instead". No labels parameter: GitHub only accepts it
      // from people who can manage the repository's labels.
      var viaGitHub = !!form.dataset.repo && !(e.submitter && e.submitter.dataset.via === "email");
      var url = viaGitHub
        ? form.dataset.repo + "/issues/new" +
          "?title=" + encodeURIComponent("New program: " + name) +
          "&body=" + encodeURIComponent(body)
        : "mailto:" + form.dataset.email +
          "?subject=" + encodeURIComponent("New program: " + name) +
          "&body=" + encodeURIComponent(body.replace(/\*\*/g, "").replace(/_/g, ""));
      var link = document.getElementById("request-link");
      link.href = url;
      link.textContent = viaGitHub ? "GitHub didn't open? Open your request \u203a" : "Email didn't open? Open your request \u203a";
      document.getElementById("request-status").textContent = viaGitHub
        ? "Your request opened on GitHub. It is posted only when you submit it there."
        : "Your email app should have opened with the request. We receive it only when you press Send there.";
      var copyBtn = document.getElementById("request-copy");
      var copyText = document.getElementById("request-copy-text");
      if (copyBtn && copyText) {
        copyText.value = "Subject: New program: " + name + "\n\n" + body.replace(/\*\*/g, "").replace(/_/g, "");
        copyBtn.onclick = function () {
          var done = function () { copyBtn.textContent = "Copied"; };
          var manual = function () { copyText.hidden = false; copyText.select(); copyBtn.textContent = "Select the text below and copy it"; };
          if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(copyText.value).then(done, manual);
          else manual();
        };
      }
      document.getElementById("request-fallback").hidden = false;
      if (viaGitHub) { try { window.open(url, "_blank", "noopener"); } catch (err) {} }
      else window.location.href = url;
    });
  }

  // ---------- Program Sets (report.html): many programs on one page ----------
  // The address, the "aba.report" storage key and the ?p= links keep the page's first name,
  // "Report", so saved lists and shared links from before the rename still work.
  function setupReport() {
    var holder = document.getElementById("report-programs");
    if (!holder) return;
    var KEY = "aba.report";
    var boxes = Array.prototype.slice.call(document.querySelectorAll("#picker input[type=checkbox]"));
    var bySlug = {};
    boxes.forEach(function (b) { bySlug[b.value] = b; });
    var articles = {};
    holder.querySelectorAll(".report-program").forEach(function (a) { articles[a.dataset.slug] = a; });

    var read = function () {
      try { return (JSON.parse(store.get(KEY, "[]")) || []).filter(function (s) { return bySlug[s]; }); } catch (e) { return []; }
    };
    var list = read();
    var save = function () { store.set(KEY, JSON.stringify(list)); };
    // Programs this site no longer shows drop out of the stored list quietly.
    try { if ((JSON.parse(store.get(KEY, "[]")) || []).length !== list.length) save(); } catch (e) { save(); }

    var listEl = document.getElementById("report-list");
    var linkFor = function (slugs) {
      var base = location.href.split("#")[0].split("?")[0];
      return slugs.length ? base + "?p=" + slugs.join(",") : base;
    };
    shareURL = function () { return linkFor(list); };

    function iconButton(label, cls, svgPath) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "icon-button small " + cls;
      b.setAttribute("aria-label", label);
      b.title = label;
      b.innerHTML = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + svgPath + "</svg>";
      return b;
    }

    function render() {
      document.getElementById("report-empty").hidden = list.length > 0;
      document.getElementById("report-contents").hidden = list.length === 0;
      document.getElementById("report-count").textContent = list.length === 1 ? "1 program" : list.length + " programs";
      listEl.innerHTML = "";
      list.forEach(function (slug, i) {
        var box = bySlug[slug];
        var li = document.createElement("li");
        var a = document.createElement("a");
        a.className = "row";
        a.href = "#r-" + slug;
        var num = document.createElement("span");
        num.className = "step-num";
        num.textContent = i + 1;
        var text = document.createElement("span");
        text.className = "row-text";
        var t = document.createElement("span");
        t.className = "row-title";
        t.textContent = box.dataset.title;
        var sub = document.createElement("span");
        sub.className = "row-sub";
        sub.textContent = box.dataset.meta;
        text.appendChild(t);
        text.appendChild(sub);
        a.appendChild(num);
        a.appendChild(text);
        li.appendChild(a);
        var tools = document.createElement("span");
        tools.className = "row-tools";
        var up = iconButton("Move " + box.dataset.title + " up", "up", '<path d="M6 15l6-6 6 6"/>');
        var down = iconButton("Move " + box.dataset.title + " down", "down", '<path d="M6 9l6 6 6-6"/>');
        var rm = iconButton("Remove " + box.dataset.title, "remove", '<path d="M6 6l12 12"/><path d="M18 6L6 18"/>');
        up.disabled = i === 0;
        down.disabled = i === list.length - 1;
        up.onclick = function () { move(i, -1, "up"); };
        down.onclick = function () { move(i, 1, "down"); };
        rm.onclick = function () { list.splice(i, 1); save(); render(); };
        tools.appendChild(up);
        tools.appendChild(down);
        tools.appendChild(rm);
        li.appendChild(tools);
        listEl.appendChild(li);
      });
      Object.keys(articles).forEach(function (slug) { articles[slug].hidden = list.indexOf(slug) < 0; });
      // Listed programs first, in list order, so :first-child is program 1.
      Object.keys(articles).forEach(function (slug) { if (list.indexOf(slug) < 0) holder.appendChild(articles[slug]); });
      list.slice().reverse().forEach(function (slug) { holder.insertBefore(articles[slug], holder.firstChild); });
      list.forEach(function (slug, i) {
        articles[slug].querySelector("[data-num]").textContent = (i + 1) + " of " + list.length;
      });
      boxes.forEach(function (b) { b.checked = list.indexOf(b.value) >= 0; });
    }

    function move(i, d, cls) {
      var j = i + d;
      var tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
      save();
      render();
      var btn = listEl.children[j] && listEl.children[j].querySelector("." + cls);
      if (btn && !btn.disabled) btn.focus();
    }

    // Picker: checking adds to the end of the list, unchecking removes.
    boxes.forEach(function (b) {
      b.addEventListener("change", function () {
        var at = list.indexOf(b.value);
        if (b.checked && at < 0) list.push(b.value);
        if (!b.checked && at >= 0) list.splice(at, 1);
        save();
        render();
      });
    });
    var index = getIndex();
    var pq = document.getElementById("picker-q");
    pq.addEventListener("input", function () {
      // The same search as the Search page: everyday names, abbreviations and small typos work here too.
      var result = index ? window.ABASearch.search(index, pq.value) : null;
      var found = {};
      if (result) result.matches.forEach(function (m) { found[m.slug] = true; });
      if (result) result.related.forEach(function (s) { found[s] = true; });
      var shown = 0;
      document.querySelectorAll("#picker .pick").forEach(function (li) {
        var ok = !result || !!found[li.dataset.slug];
        li.hidden = !ok;
        if (ok) shown++;
      });
      document.querySelectorAll("#picker .grouped").forEach(function (ul) {
        var any = ul.querySelector(".pick:not([hidden])");
        ul.hidden = !any;
        ul.previousElementSibling.hidden = !any;
      });
      var none = document.getElementById("picker-empty");
      var waiting = result ? result.development : [];
      none.hidden = shown > 0 && !waiting.length;
      none.textContent = waiting.length ? developmentText(waiting) : "No programs match.";
    });

    // Sheets (Add programs, Paste a list)
    var backdrop = document.getElementById("sheet-backdrop");
    var opener = null;
    function openSheet(id, from) {
      opener = from;
      var sheet = document.getElementById(id);
      sheet.hidden = false;
      backdrop.hidden = false;
      document.body.classList.add("sheet-open");
      (sheet.querySelector("input[type=search], textarea") || sheet).focus();
    }
    function closeSheets() {
      var ta = document.getElementById("paste-text");
      if (ta) ta.value = "";
      var pv = document.getElementById("paste-preview");
      if (pv) pv.innerHTML = "";
      document.querySelectorAll(".sheet").forEach(function (s) { s.hidden = true; });
      backdrop.hidden = true;
      document.body.classList.remove("sheet-open");
      if (opener) opener.focus();
    }
    document.querySelectorAll("[data-open]").forEach(function (b) {
      b.addEventListener("click", function () { openSheet(b.dataset.open, b); });
    });
    document.querySelectorAll(".sheet [data-close]").forEach(function (b) { b.addEventListener("click", closeSheets); });
    backdrop.addEventListener("click", closeSheets);
    document.addEventListener("keydown", function (e) {
      if (backdrop.hidden) return;
      if (e.key === "Escape") { closeSheets(); return; }
      if (e.key !== "Tab") return;
      // Keep keyboard focus inside the open sheet (it is a modal dialog).
      var sheet = document.querySelector(".sheet:not([hidden])");
      if (!sheet) return;
      var items = Array.prototype.filter.call(
        sheet.querySelectorAll("button, input, textarea, a[href], [tabindex]:not([tabindex='-1'])"),
        function (el) { return !el.disabled && el.offsetParent !== null; }
      );
      if (!items.length) return;
      var first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    // Pasted text is never kept when the page is left or hidden.
    window.addEventListener("pagehide", function () { var ta = document.getElementById("paste-text"); if (ta) ta.value = ""; });

    // Paste a list: each line is matched with the same index as Search. Exact, unique names are
    // ready to add; anything else needs a choice. Pasted text can hold client details, so the box is
    // emptied as soon as it is read and no line's text is ever shown again, stored or sent:
    // the preview refers to lines by number and shows only program titles.
    var titleOf = function (slug) { return bySlug[slug] ? bySlug[slug].dataset.title : slug; };
    var preview = document.getElementById("paste-preview");
    var pending = [];
    function el(tag, cls, text) {
      var e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text != null) e.textContent = text;
      return e;
    }
    function renderPreview(rows) {
      preview.innerHTML = "";
      pending = [];
      var table = el("ol", "paste-rows");
      var seen = {};
      list.forEach(function (s) { seen[s] = "list"; });
      var counts = { ready: 0, choose: 0, skipped: 0 };
      rows.forEach(function (r) {
        if (r.status === "empty") return;
        var li = el("li", "paste-row");
        li.appendChild(el("span", "paste-line", "Line " + r.line));
        var info = el("span", "paste-info");
        if (r.status === "exact") {
          if (seen[r.slug]) {
            info.textContent = titleOf(r.slug) + (seen[r.slug] === "list" ? " · already in this set" : " · duplicate of an earlier line");
            li.classList.add("is-skip");
            counts.skipped++;
          } else {
            seen[r.slug] = "paste";
            var cb = el("input");
            cb.type = "checkbox";
            cb.checked = true;
            cb.value = r.slug;
            cb.setAttribute("aria-label", "Add " + titleOf(r.slug));
            var lab = el("label", "check-row");
            lab.appendChild(cb);
            lab.appendChild(el("span", null, titleOf(r.slug) + " · exact match"));
            info.appendChild(lab);
            pending.push(cb);
            counts.ready++;
          }
        } else if (r.status === "suggest") {
          info.appendChild(el("span", "paste-ask", "No exact match. Choose one, or leave it out:"));
          if (r.note) info.appendChild(el("span", "fine paste-note", r.note));
          if (r.development && r.development.length) info.appendChild(el("span", "fine paste-note", developmentText(r.development)));
          var group = "pick-" + r.line;
          var opts = r.slugs.concat([""]);
          opts.forEach(function (slug) {
            var lab = el("label", "check-row");
            var rb = el("input");
            rb.type = "radio";
            rb.name = group;
            rb.value = slug;
            rb.checked = slug === "";
            lab.appendChild(rb);
            lab.appendChild(el("span", null, slug ? titleOf(slug) + (seen[slug] ? " (already listed)" : "") : "Leave this line out"));
            info.appendChild(lab);
            if (slug) pending.push(rb);
          });
          counts.choose++;
        } else if (r.status === "development") {
          info.textContent = developmentText(r.development) + " Left out.";
          li.classList.add("is-skip");
          counts.skipped++;
        } else if (r.status === "planned") {
          info.textContent = "“" + r.planned + "” is a planned topic, not a program yet. Left out.";
          li.classList.add("is-skip");
          counts.skipped++;
        } else if (r.status === "message") {
          info.textContent = r.message + " Left out.";
          li.classList.add("is-skip");
          counts.skipped++;
        } else {
          info.textContent = "No program found. Left out. You can add it with Add programs, or request it.";
          li.classList.add("is-skip");
          counts.skipped++;
        }
        li.appendChild(info);
        table.appendChild(li);
      });
      if (!table.children.length) {
        preview.appendChild(el("p", "fine", "Nothing to add: the box was empty."));
        return;
      }
      preview.appendChild(el("p", "paste-summary", counts.ready + " ready to add · " + counts.choose + " to choose · " + counts.skipped + " left out"));
      preview.appendChild(table);
      var add = el("button", "primary-button", "Add selected programs");
      add.type = "button";
      add.id = "paste-confirm";
      var cancel = el("button", "link-button", "Cancel");
      cancel.type = "button";
      add.addEventListener("click", function () {
        var added = 0;
        pending.forEach(function (input) {
          if (input.checked && input.value && list.indexOf(input.value) < 0) { list.push(input.value); added++; }
        });
        pending = [];
        save();
        render();
        preview.innerHTML = "";
        document.getElementById("paste-result").textContent = "Added " + added + (added === 1 ? " program." : " programs.");
      });
      cancel.addEventListener("click", function () { pending = []; preview.innerHTML = ""; document.getElementById("paste-result").textContent = "Nothing was added."; });
      var bar = el("p", "paste-actions");
      bar.appendChild(add);
      bar.appendChild(cancel);
      preview.appendChild(bar);
    }
    document.getElementById("paste-add").addEventListener("click", function () {
      var ta = document.getElementById("paste-text");
      var out = document.getElementById("paste-result");
      out.textContent = "";
      var rows = [];
      try {
        var lines = ta.value.split(/\r?\n/);
        ta.value = "";
        lines.forEach(function (l, i) {
          var m = index ? window.ABASearch.matchLine(index, l) : { status: "none" };
          m.line = i + 1;
          rows.push(m);
        });
        lines = null;
        renderPreview(rows);
      } catch (e) {
        preview.innerHTML = "";
        out.textContent = "Something went wrong. Nothing you pasted was kept. Try again or use Add programs.";
      } finally {
        ta.value = "";
      }
    });

    var undoList = null;
    var undoBar = document.getElementById("report-undo");
    document.getElementById("report-clear").addEventListener("click", function () {
      undoList = list.slice();
      list = [];
      save();
      render();
      if (undoBar) { undoBar.hidden = false; document.getElementById("report-undo-button").focus(); }
    });
    if (undoBar) document.getElementById("report-undo-button").addEventListener("click", function () {
      if (undoList) { list = undoList; undoList = null; save(); render(); }
      undoBar.hidden = true;
    });
    var fromSaved = document.getElementById("report-from-saved");
    if (fromSaved) fromSaved.addEventListener("click", function () {
      var added = 0;
      saved().forEach(function (s) { if (bySlug[s] && list.indexOf(s) < 0) { list.push(s); added++; } });
      save();
      render();
      var out = document.getElementById("report-saved-result");
      if (out) out.textContent = added ? "Added " + added + (added === 1 ? " saved program." : " saved programs.") : "No saved programs to add.";
    });

    // A shared link (report.html?p=slug1,slug2) loads that list; ask before replacing a different one.
    var params = new URLSearchParams(location.search);
    if (params.get("p") !== null) {
      var incoming = params.get("p").split(",").filter(function (s) { return bySlug[s]; });
      var url = new URL(location.href);
      url.searchParams.delete("p");
      history.replaceState(null, "", url);
      if (incoming.length && incoming.join(",") !== list.join(",")) {
        if (!list.length) { list = incoming; save(); }
        else {
          var banner = document.getElementById("report-import");
          document.getElementById("report-import-text").textContent =
            "This link has a list of " + incoming.length + (incoming.length === 1 ? " program" : " programs") +
            ". Replace your current list of " + list.length + "?";
          banner.hidden = false;
          banner.addEventListener("click", function (e) {
            var b = e.target.closest("[data-import]");
            if (!b) return;
            if (b.dataset.import === "replace") { list = incoming; save(); render(); }
            banner.hidden = true;
          });
        }
      }
    }

    window.addEventListener("storage", function (e) { if (e.key === KEY) { list = read(); render(); } });
    render();
  }

  ready(function () {
    setupReport();
    setupRequest();
    setupSearch();
    setupBookmarks();
    setupTabs();
    setupTagsSwitch();
    setupActions();
  });
})();
