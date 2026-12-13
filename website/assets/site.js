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

  // The link Share and Copy link use. The Report page swaps in a link that carries its list.
  var shareURL = function () { return location.href.split("#")[0]; };

  function ready(fn) {
    if (document.readyState !== "loading") fn();
    else document.addEventListener("DOMContentLoaded", fn);
  }

  // Lowercase, accents removed, so "préposition" finds "preposition" (as in the app).
  function normalize(s) {
    return (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  }

  // ---------- Search (index.html) ----------
  function setupSearch() {
    var input = document.getElementById("q");
    var list = document.getElementById("results");
    if (!input || !list) return;
    var cards = Array.prototype.slice.call(list.querySelectorAll(".program-card"));
    var chips = Array.prototype.slice.call(document.querySelectorAll(".chip"));
    var label = document.getElementById("result-label");
    var empty = document.getElementById("empty");
    var domain = "";
    var designSelect = document.getElementById("design");

    var params = new URLSearchParams(location.search);
    if (params.get("q")) input.value = params.get("q");
    if (params.get("domain")) domain = params.get("domain");
    if (params.get("design") && designSelect) designSelect.value = params.get("design");

    function update() {
      var words = normalize(input.value).split(/\s+/).filter(Boolean);
      var scored = [];
      cards.forEach(function (card) {
        var design = designSelect ? designSelect.value : "";
        var okDomain = (!domain || card.dataset.domain === domain) &&
          (!design || (card.dataset.designs || "").split("|").indexOf(design) >= 0);
        var hay = normalize(card.dataset.search);
        var ok = okDomain && words.every(function (w) { return hay.indexOf(w) >= 0; });
        card.hidden = !ok;
        if (ok) {
          var title = normalize(card.dataset.title);
          var score = 0;
          if (words.length && title.indexOf(words.join(" ")) >= 0) score += 2;
          if (words.length && words.every(function (w) { return title.indexOf(w) >= 0; })) score += 1;
          scored.push([card, score]);
        }
      });
      // Title matches first, then by title (ProgramSearch.results in the app).
      scored.sort(function (a, b) {
        return b[1] - a[1] || a[0].dataset.title.localeCompare(b[0].dataset.title, "en");
      });
      scored.forEach(function (pair) { list.appendChild(pair[0]); });

      var n = scored.length;
      var dz = designSelect && designSelect.value ? " with a " + designSelect.value + " study" : "";
      label.textContent = (n === 1 ? "1 program" : n + " programs") + (domain ? " in " + domain : "") + dz;
      var q = input.value.trim();
      // A build with no programs shows its own empty-library card instead.
      empty.hidden = n > 0 || !!empty.dataset.none;
      empty.textContent = empty.dataset.none
        ? "No programs are published yet. Programs appear here after a BCBA reviews them."
        : q
        ? "No programs match “" + q + "” yet."
        : "No programs in " + (domain || "this domain") + " yet. More are being drafted.";
      chips.forEach(function (c) {
        var on = c.dataset.domain === domain;
        c.classList.toggle("selected", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });

      var url = new URL(location.href);
      if (q) url.searchParams.set("q", q); else url.searchParams.delete("q");
      if (domain) url.searchParams.set("domain", domain); else url.searchParams.delete("domain");
      if (designSelect && designSelect.value) url.searchParams.set("design", designSelect.value); else url.searchParams.delete("design");
      history.replaceState(null, "", url);
    }

    input.addEventListener("input", update);
    if (designSelect) designSelect.addEventListener("change", update);
    chips.forEach(function (c) {
      c.addEventListener("click", function () { domain = c.dataset.domain; update(); });
    });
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
        b.setAttribute("aria-label", on ? "Remove from saved" : "Save program");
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
        history.replaceState(null, "", id === "protocol" ? location.pathname + location.search : "#" + id);
      });
      t.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          var next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
          select(next.getAttribute("aria-controls"), true);
        }
      });
    });
    select(location.hash === "#sources" || location.hash === "#simplified" ? location.hash.slice(1) : "protocol");

    // Sidebar links ("On this page") switch to the right tab first, then scroll.
    document.querySelectorAll("[data-tab]").forEach(function (link) {
      link.addEventListener("click", function (e) {
        e.preventDefault();
        select(link.dataset.tab);
        var target = document.querySelector(link.getAttribute("href"));
        var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (link.dataset.tab === "sources") target = document.querySelector(".segmented");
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
    var native = document.querySelector("[data-share-native]");
    if (native && navigator.share) native.hidden = false;
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeShare(); });
    document.addEventListener("click", function (e) {
      var copy = e.target.closest("[data-copy]");
      if (copy) {
        var text = copy.dataset.copy;
        var done = function () {
          var span = copy.querySelector("span");
          span.textContent = "Copied";
          setTimeout(function () { span.textContent = "Copy citation"; }, 1800);
        };
        if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () {});
        return;
      }
      // Print or save as PDF: the regular protocol or the simplified one for behavior technicians.
      var printButton = e.target.closest("[data-print]");
      if (printButton) {
        closeShare();
        var root = document.documentElement;
        var simple = printButton.dataset.print === "simplified";
        root.classList.toggle("print-simplified", simple);
        var previousTitle = document.title;
        if (simple) document.title = "Simplified · " + previousTitle; // suggested PDF file name
        window.addEventListener("afterprint", function () {
          root.classList.remove("print-simplified");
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
      // A GitHub issue while the repository is public; otherwise an email to the maintainers.
      var url = form.dataset.repo
        ? form.dataset.repo + "/issues/new?labels=new-program" +
          "&title=" + encodeURIComponent("New program: " + name) +
          "&body=" + encodeURIComponent(body)
        : "mailto:" + form.dataset.email +
          "?subject=" + encodeURIComponent("New program: " + name) +
          "&body=" + encodeURIComponent(body.replace(/\*\*/g, "").replace(/_/g, ""));
      var link = document.getElementById("request-link");
      link.href = url;
      document.getElementById("request-fallback").hidden = false;
      if (form.dataset.repo) { try { window.open(url, "_blank", "noopener"); } catch (err) {} }
      else window.location.href = url;
    });
  }

  // ---------- Report: many programs on one page ----------
  function norm(s) {
    return normalize(s)
      .replace(/^\s*(?:\d+[.)]|[-*\u2022])\s+/, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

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
    var pq = document.getElementById("picker-q");
    pq.addEventListener("input", function () {
      var words = normalize(pq.value).split(/\s+/).filter(Boolean);
      var shown = 0;
      document.querySelectorAll("#picker .pick").forEach(function (li) {
        var hay = normalize(li.dataset.search);
        var ok = words.every(function (w) { return hay.indexOf(w) >= 0; });
        li.hidden = !ok;
        if (ok) shown++;
      });
      document.querySelectorAll("#picker .grouped").forEach(function (ul) {
        var any = ul.querySelector(".pick:not([hidden])");
        ul.hidden = !any;
        ul.previousElementSibling.hidden = !any;
      });
      document.getElementById("picker-empty").hidden = shown > 0;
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

    // Paste a list: match each line to a program title.
    var candidates = boxes.map(function (b) {
      var title = b.dataset.title;
      var names = [norm(title), norm(title.replace(/\([^)]*\)/g, "")), norm(b.value.replace(/-/g, " "))];
      // Earlier titles of renamed programs, so an old progress report still matches.
      (b.dataset.former || "").split("\n").forEach(function (f) { if (f) names.push(norm(f)); });
      var paren = title.match(/\(([^)]*)\)/);
      if (paren) names.push(norm(paren[1]));
      return { slug: b.value, names: names.filter(Boolean) };
    });
    function match(line) {
      var n = norm(line);
      if (!n) return null;
      var exact = candidates.filter(function (c) { return c.names.indexOf(n) >= 0; });
      if (exact.length === 1) return exact[0].slug;
      if (n.length < 4) return null;
      var loose = candidates.filter(function (c) {
        return c.names.some(function (x) { return x.indexOf(n) >= 0 || n.indexOf(x) >= 0; });
      });
      return loose.length === 1 ? loose[0].slug : null;
    }
    // Pasted text can hold client details. Only matched program slugs are kept; every other line
    // is dropped as soon as it is read, and the box is emptied even if something goes wrong.
    document.getElementById("paste-add").addEventListener("click", function () {
      var ta = document.getElementById("paste-text");
      var out = document.getElementById("paste-result");
      var added = 0, already = 0, missed = 0, failed = false;
      try {
        var lines = ta.value.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
        ta.value = "";
        lines.forEach(function (l) {
          var slug = match(l);
          if (!slug) missed++;
          else if (list.indexOf(slug) >= 0) already++;
          else { list.push(slug); added++; }
        });
        lines = null;
        save();
        render();
      } catch (e) {
        failed = true;
      } finally {
        ta.value = "";
      }
      out.textContent = failed
        ? "Something went wrong. Nothing you pasted was kept. Try again or use Add programs."
        : "Added " + added + (added === 1 ? " program" : " programs") +
          (already ? " (" + already + " already in the report)" : "") + "." +
          (missed ? " " + missed + (missed === 1 ? " line didn't" : " lines didn't") +
            " match a program and " + (missed === 1 ? "was" : "were") + " discarded. Add those with Add programs, or request them." : "");
    });

    document.getElementById("report-clear").addEventListener("click", function () {
      list = [];
      save();
      render();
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

    // Printing: show every program's sources too.
    var opened = [];
    window.addEventListener("beforeprint", function () {
      opened = [];
      holder.querySelectorAll("details:not([open])").forEach(function (d) { d.open = true; opened.push(d); });
    });
    window.addEventListener("afterprint", function () { opened.forEach(function (d) { d.open = false; }); });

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
