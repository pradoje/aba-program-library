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

    var params = new URLSearchParams(location.search);
    if (params.get("q")) input.value = params.get("q");
    if (params.get("domain")) domain = params.get("domain");

    function update() {
      var words = normalize(input.value).split(/\s+/).filter(Boolean);
      var scored = [];
      cards.forEach(function (card) {
        var okDomain = !domain || card.dataset.domain === domain;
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
      label.textContent = (n === 1 ? "1 program" : n + " programs") + (domain ? " in " + domain : "");
      var q = input.value.trim();
      empty.hidden = n > 0;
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
      history.replaceState(null, "", url);
    }

    input.addEventListener("input", update);
    chips.forEach(function (c) {
      c.addEventListener("click", function () { domain = c.dataset.domain; update(); });
    });
    update();
  }

  // ---------- Bookmarks and Saved ----------
  function setupBookmarks() {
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

  // ---------- Program page: Protocol / Sources ----------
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
        history.replaceState(null, "", id === "sources" ? "#sources" : location.pathname + location.search);
      });
      t.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          var next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
          select(next.getAttribute("aria-controls"), true);
        }
      });
    });
    select(location.hash === "#sources" ? "sources" : "protocol");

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
      if (e.target.closest("[data-print]")) {
        closeShare();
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
        navigator.share({ title: document.title, url: location.href.split("#")[0] }).catch(function () {});
        return;
      }
      var copyLink = e.target.closest("[data-copy-link]");
      if (copyLink) {
        var label = copyLink.querySelector("span");
        var url = location.href.split("#")[0];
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

  // ---------- Request a program: open a pre-filled GitHub issue ----------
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
      var url = form.dataset.repo + "/issues/new?labels=new-program" +
        "&title=" + encodeURIComponent("New program: " + name) +
        "&body=" + encodeURIComponent(body);
      var link = document.getElementById("request-link");
      link.href = url;
      document.getElementById("request-fallback").hidden = false;
      try { window.open(url, "_blank", "noopener"); } catch (err) {}
    });
  }

  ready(function () {
    setupRequest();
    setupSearch();
    setupBookmarks();
    setupTabs();
    setupTagsSwitch();
    setupActions();
  });
})();
