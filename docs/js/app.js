/* DevOps AI Implementation Ideas — catalog rendering & interactions */
(function () {
  "use strict";

  var REPO = "https://github.com/NotHarshhaa/devops-ai-implementation-ideas";
  var BRANCH = "master";
  var IDEAS = window.IDEAS || [];

  var AREA_ORDER = [
    "CI/CD", "Kubernetes", "IaC", "Cloud", "Observability & SRE", "SRE",
    "DevSecOps", "Developer Experience", "Platform Engineering", "Agentic DevOps"
  ];

  var state = { area: "All", query: "", view: "grid", complexity: "All", sort: "num" };
  var lastFocus = null;
  var currentIdea = null;

  var COMPLEXITY_RANK = { Low: 0, Medium: 1, High: 2 };

  /* ---------- helpers ---------- */

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function dirName(idea) { return pad(idea.num) + "-" + idea.slug; }

  function ghUrl(idea, file) {
    return REPO + "/blob/" + BRANCH + "/" + dirName(idea) + "/" + file;
  }

  function areaCount(area) {
    return IDEAS.filter(function (i) { return i.area === area; }).length;
  }

  /* Escape text and render `backtick` spans as <code> */
  function fmt(s) {
    return esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");
  }

  function queryTerms() {
    return state.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  }

  /* Wrap query terms in <mark>. Matching runs on the raw text and each piece is
     escaped afterwards, so a term can never match inside an HTML entity. */
  function mark(text) {
    var terms = queryTerms();
    if (!terms.length) return esc(text);
    var pattern = terms
      .sort(function (a, b) { return b.length - a.length; }) // prefer the longest match
      .map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); })
      .join("|");
    // split() with one capture group puts the matches at the odd indexes
    return String(text).split(new RegExp("(" + pattern + ")", "gi")).map(function (part, i) {
      return i % 2 ? "<mark>" + esc(part) + "</mark>" : esc(part);
    }).join("");
  }

  /* Like fmt(), with search highlighting */
  function hl(text) {
    return String(text == null ? "" : text).split(/`([^`]+)`/).map(function (part, i) {
      return i % 2 ? "<code>" + mark(part) + "</code>" : mark(part);
    }).join("");
  }

  /* ---------- filtering ---------- */

  function haystack(idea) {
    if (!idea._hay) {
      idea._hay = [
        idea.name, idea.tldr, idea.area, idea.problem_intro, idea.solution,
        (idea.problem || []).join(" "),
        (idea.integrations || []).map(function (x) { return x[0] + " " + x[1]; }).join(" "),
        (idea.platforms || []).map(function (x) { return x[0] + " " + x[1]; }).join(" "),
        (idea.context || []).join(" ")
      ].join(" ").toLowerCase();
    }
    return idea._hay;
  }

  function filtered() {
    var terms = queryTerms();
    return IDEAS.filter(function (i) {
      if (state.area !== "All" && i.area !== state.area) return false;
      if (state.complexity !== "All" && i.complexity !== state.complexity) return false;
      var hay = haystack(i);
      return terms.every(function (t) { return hay.indexOf(t) !== -1; });
    });
  }

  function sorted(list) {
    var copy = list.slice();
    if (state.sort === "name") {
      copy.sort(function (a, b) { return a.name.localeCompare(b.name); });
    } else if (state.sort === "complexity") {
      copy.sort(function (a, b) {
        var ra = COMPLEXITY_RANK[a.complexity] != null ? COMPLEXITY_RANK[a.complexity] : 9;
        var rb = COMPLEXITY_RANK[b.complexity] != null ? COMPLEXITY_RANK[b.complexity] : 9;
        return ra - rb || a.num - b.num;
      });
    } else {
      copy.sort(function (a, b) { return a.num - b.num; });
    }
    return copy;
  }

  /* ---------- lines ---------- */

  /* Each focus area is a line: its letter, and the key of its colors in styles.css */
  var LINES = {
    "CI/CD": "C", "Kubernetes": "K", "IaC": "I", "Observability & SRE": "O", "SRE": "S",
    "Cloud": "L", "DevSecOps": "D", "Developer Experience": "X",
    "Platform Engineering": "P", "Agentic DevOps": "A"
  };

  function letter(area) { return LINES[area] || area.charAt(0).toUpperCase(); }

  /* Attribute that gives an element and its children the line's colors */
  function lineAttr(area) { return ' data-line="' + (LINES[area] || "A").toLowerCase() + '"'; }

  function bullet(area, text) {
    return '<span class="bullet"' + lineAttr(area) + ' aria-hidden="true"><span>' +
      esc(text == null ? letter(area) : text) + "</span></span>";
  }

  function byNum(num) {
    return IDEAS.find(function (i) { return i.num === num; });
  }

  function gauge(idea) {
    var level = COMPLEXITY_RANK[idea.complexity];
    return '<span class="gauge"><i aria-hidden="true">' + [0, 1, 2].map(function (n) {
      return "<b" + (n <= level ? ' class="on"' : "") + "></b>";
    }).join("") + "</i>" + esc(idea.complexity) + '<span class="sr-only"> complexity</span></span>';
  }

  /* ---------- area filter ---------- */

  function usedAreas() {
    return AREA_ORDER.filter(function (a) { return areaCount(a) > 0; });
  }

  function renderTabs() {
    $("area-tabs").innerHTML = ["All"].concat(usedAreas()).map(function (a) {
      var all = a === "All";
      var active = state.area === a;
      return '<button type="button" data-area="' + esc(a) + '" aria-pressed="' + active + '"' +
        (all ? "" : lineAttr(a)) + (active ? ' class="active"' : "") + ">" +
        (all ? "" : bullet(a)) + (all ? "All lines" : esc(a)) +
        ' <span class="count">' + (all ? IDEAS.length : areaCount(a)) + "</span></button>";
    }).join("");
  }

  function setArea(area) {
    state.area = area;
    renderTabs();
    renderResults();
  }

  function initTabs() {
    renderTabs();
    $("area-tabs").addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-area]");
      if (!btn) return;
      setArea(btn.getAttribute("data-area"));
      $("area-tabs").querySelector("button.active").focus({ preventScroll: true }); // the clicked button was re-rendered
    });
  }

  /* ---------- results ---------- */

  var FIRST_TICKETS = 24; // tickets shown before "Show the other …"

  function renderResults(showAll) {
    var list = sorted(filtered());
    var box = $("results");
    $("result-count").textContent =
      (list.length === IDEAS.length ? "All " + list.length + " ideas" : list.length + " of " + IDEAS.length + " ideas") +
      (state.area !== "All" ? " on the " + state.area + " line" : "") +
      (state.complexity !== "All" ? ", " + state.complexity.toLowerCase() + " complexity" : "") +
      (state.query.trim() ? ', matching “' + state.query.trim() + "”" : "");

    if (!list.length) {
      box.innerHTML =
        '<div class="empty-state"><p>No ideas match that combination.</p>' +
        '<button type="button" class="btn btn-solid" id="reset-filters">Reset filters</button></div>';
      $("reset-filters").onclick = function () {
        state.query = ""; state.complexity = "All";
        $("search").value = "";
        $("complexity-filter").value = "All";
        setArea("All");
        $("search").focus({ preventScroll: true });
      };
      return;
    }

    if (state.view === "index") { box.innerHTML = indexHtml(list); return; }

    var limit = showAll === true || list.length <= FIRST_TICKETS + 3 ? list.length : FIRST_TICKETS;
    box.innerHTML = gridHtml(list.slice(0, limit)) + (limit < list.length
      ? '<button type="button" class="btn btn-solid show-more" id="show-more">Show the other ' + (list.length - limit) + " ideas</button>"
      : "");
    if (limit < list.length) {
      $("show-more").onclick = function () {
        renderResults(true);
        box.querySelectorAll(".card")[limit].focus({ preventScroll: true });
      };
    }
  }

  function gridHtml(list) {
    return '<div class="cards-grid">' + list.map(function (i) {
      return '<button type="button" class="card" data-idea="' + i.num + '"' + lineAttr(i.area) + ">" +
        '<span class="card-top"><span class="area">' + bullet(i.area) + esc(i.area) + "</span>" +
        '<span class="num">' + pad(i.num) + "</span></span>" +
        '<div class="card-main"><h3>' + hl(i.name) + "</h3><p>" + hl(i.tldr) + "</p></div>" +
        '<span class="card-stub">' + gauge(i) + '<span class="auto">' + esc(i.automation) + "</span></span></button>";
    }).join("") + "</div>";
  }

  function indexHtml(list) {
    return '<div class="index-table">' + list.map(function (i) {
      return '<button type="button" class="index-row" data-idea="' + i.num + '"' + lineAttr(i.area) + ">" +
        bullet(i.area) +
        '<span class="i-num">' + pad(i.num) + "</span>" +
        '<span class="i-name">' + hl(i.name) + "</span>" +
        '<span class="i-area">' + esc(i.area) + "</span>" + gauge(i) +
        '<span class="i-auto">' + esc(i.automation) + "</span></button>";
    }).join("") + "</div>";
  }

  /* ---------- build prompts ---------- */

  /* prompts.js is only needed once an idea is open, so it loads then.
     A script tag, unlike fetch(), also works when the site is opened from disk. */
  var promptsLoad = null;

  function loadPrompts() {
    if (!promptsLoad) {
      promptsLoad = new Promise(function (resolve, reject) {
        var s = document.createElement("script");
        s.src = "./data/prompts.js";
        s.onload = function () { window.PROMPTS ? resolve(window.PROMPTS) : reject(); };
        s.onerror = reject;
        document.head.appendChild(s);
      });
      promptsLoad.catch(function () { promptsLoad = null; }); // try again with the next idea
    }
    return promptsLoad;
  }

  /* Fill in the open sheet's prompt and turn on its copy buttons */
  function showPrompt(num) {
    loadPrompts().then(function (prompts) {
      if (currentIdea !== num || !prompts[num]) return;
      $("prompt-text").textContent = prompts[num];
      Array.prototype.forEach.call($("modal").querySelectorAll("[data-copy-prompt]"), function (b) { b.disabled = false; });
    }, function () {
      if (currentIdea === num) $("prompt-text").textContent = "The prompt did not load. Use “Open on GitHub” instead.";
    });
  }

  function promptHtml(i) {
    return "<p>Paste this into an AI coding tool, such as Claude Code, Cursor or GitHub Copilot, that is open in an empty repository. " +
      "It asks the tool to plan first, then build a small first version that runs on sample data.</p>" +
      '<div class="m-prompt"><div class="m-prompt-bar">' +
      '<button type="button" class="btn" data-copy-prompt disabled>Copy prompt</button>' +
      '<a href="' + ghUrl(i, "PROMPT.md") + '" target="_blank" rel="noopener">Open on GitHub ↗</a></div>' +
      '<pre id="prompt-text" tabindex="0" role="region" aria-label="Build prompt">Loading the prompt…</pre></div>';
  }

  /* ---------- idea sheet ---------- */

  function tableHtml(headers, rows) {
    var head = "<tr>" + headers.map(function (h) { return "<th>" + h + "</th>"; }).join("") + "</tr>";
    var body = rows.map(function (r) {
      return "<tr>" + r.map(function (c) { return "<td>" + fmt(c) + "</td>"; }).join("") + "</tr>";
    }).join("");
    return '<div class="table-wrap"><table class="m-table">' + head + body + "</table></div>";
  }

  function listHtml(items, tag) {
    tag = tag || "ul";
    return "<" + tag + ">" + items.map(function (x) { return "<li>" + fmt(x) + "</li>"; }).join("") + "</" + tag + ">";
  }

  function routeHtml(i) {
    return '<ol class="route">' + i.steps.map(function (s) {
      return "<li><b>" + fmt(s[0]) + "</b><span>" + fmt(s[1]) + "</span></li>";
    }).join("") + '<li class="human"><b>Human in the loop</b><span>' + fmt(i.hitl) + "</span></li></ol>";
  }

  function transfersHtml(i) {
    return '<ul class="transfer-list">' + i.related.map(function (r) {
      var idea = byNum(r.num);
      return '<li><button type="button" data-related="' + r.num + '">' +
        bullet(idea ? idea.area : i.area) + "<span>" + pad(r.num) + "&ensp;" + esc(r.name) + "</span></button></li>";
    }).join("") + "</ul>";
  }

  /* [heading, html, label in the jump bar]; entries without html are left out */
  function sheetSections(i) {
    function has(x) { return x && x.length; }
    return [
      ["Problem", "<p>" + fmt(i.problem_intro) + "</p>" + listHtml(i.problem), "Problem"],
      ["What AI adds", has(i.capabilities) && tableHtml(["AI capability", "How it helps"], i.capabilities)],
      ["Proposed solution", "<p>" + fmt(i.solution) + "</p>" + routeHtml(i), "Solution"],
      ["Architecture", '<div class="m-diagram" tabindex="0" role="region" aria-label="Architecture diagram"><pre>' + esc(i.diagram) + "</pre></div>", "Architecture"],
      ["Components", has(i.components) && tableHtml(["Component", "Responsibility"], i.components)],
      ["Data flow", has(i.flow) && listHtml(i.flow, "ol")],
      ["AI platforms", has(i.platforms) && tableHtml(["Category", "Options", "Role"], i.platforms), "Platforms"],
      ["DevOps integrations", has(i.integrations) && tableHtml(["System or tool", "Integration point"], i.integrations)],
      ["Context and data sources", has(i.context) && '<ul class="chips">' +
        i.context.map(function (c) { return "<li>" + fmt(c) + "</li>"; }).join("") + "</ul>"],
      ["Tools the AI may call", has(i.tools) && listHtml(i.tools)],
      ["Expected benefits", has(i.benefits) && listHtml(i.benefits)],
      ["Safety and guardrails", has(i.security) && listHtml(i.security), "Safety"],
      ["Alternative approaches", has(i.variations) && listHtml(i.variations)],
      ["Cost considerations", i.cost && "<p>" + fmt(i.cost) + "</p>"],
      ["Future implementation", has(i.future) && listHtml(i.future)],
      ["Build it with this prompt", promptHtml(i), "Prompt"],
      ["Transfer to a related idea", has(i.related) && transfersHtml(i), "Related"]
    ].filter(function (s) { return s[1]; });
  }

  function modalHtml(i) {
    var sections = sheetSections(i);
    return '<div class="modal-head"><div class="m-where">' + bullet(i.area) +
      "<span>" + esc(i.area) + ", idea " + pad(i.num) + "</span></div>" +
      '<h2 id="modal-title">' + esc(i.name) + "</h2>" +
      '<button type="button" class="modal-close" id="modal-close" aria-label="Close">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M19 5 5 19M5 5l14 14"/></svg></button></div>' +
      '<div class="m-facts">' + gauge(i) + "<span>" + esc(i.automation) + "</span>" +
      '<span class="dim">Architecture documented, no implementation yet</span></div>' +
      '<div class="m-build"><button type="button" class="btn btn-solid" data-copy-prompt disabled>Copy build prompt</button>' +
      "<span>Paste it into your AI coding tool to build a first version.</span></div>" +
      '<div class="m-jump" role="group" aria-label="Jump to a section">' + sections.map(function (s, n) {
        return s[2] ? '<button type="button" data-jump="' + n + '">' + s[2] + "</button>" : "";
      }).join("") + "</div>" +
      '<div class="modal-body"><div class="m-section"><p class="m-lead">' + fmt(i.tldr) + "</p>" +
      "<p><b>Why it matters:</b> " + fmt(i.impact) + "</p></div>" +
      sections.map(function (s, n) {
        return '<section class="m-section" id="m-section-' + n + '"><h3>' + s[0] + "</h3>" + s[1] + "</section>";
      }).join("") + "</div>" +
      '<div class="modal-foot"><div class="m-nav">' +
      '<button type="button" class="icon-btn" id="modal-prev" aria-label="Previous idea"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button>' +
      '<span class="m-nav-count">' + pad(i.num) + " / " + pad(IDEAS.length) + "</span>" +
      '<button type="button" class="icon-btn" id="modal-next" aria-label="Next idea"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button></div>' +
      '<div class="links"><button id="copy-link" type="button">Copy link</button>' +
      '<a class="readme" href="' + ghUrl(i, "README.md") + '" target="_blank" rel="noopener">README ↗</a>' +
      '<a href="' + ghUrl(i, "architecture/architecture.md") + '" target="_blank" rel="noopener">Architecture ↗</a></div></div>';
  }

  function stepIdea(delta) {
    if (!currentIdea) return;
    var focusedId = document.activeElement && document.activeElement.id;
    var next = ((currentIdea - 1 + delta + IDEAS.length) % IDEAS.length) + 1;
    openModal(next);
    // keep focus on prev/next so it can be pressed repeatedly
    if (focusedId === "modal-prev" || focusedId === "modal-next") $(focusedId).focus();
  }

  /* Keep Tab / Shift+Tab inside the open dialog */
  function trapFocus(e) {
    var items = Array.prototype.filter.call(
      $("modal").querySelectorAll("button:not(:disabled), a[href], [tabindex='0']"),
      function (el) { return el.offsetParent !== null; } // skip links hidden on phones
    );
    var first = items[0], last = items[items.length - 1];
    var inside = $("modal").contains(document.activeElement);
    if (e.shiftKey && (!inside || document.activeElement === first)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
      e.preventDefault();
      first.focus();
    }
  }

  /* Copy text and report the result on the button for a moment */
  function copyText(btn, text, onFail) {
    var label = btn.getAttribute("data-label") || btn.textContent;
    btn.setAttribute("data-label", label); // a second click must not save "Copied" as the label
    var done = function (ok) {
      btn.textContent = ok ? "Copied" : "Copy failed";
      setTimeout(function () { btn.textContent = label; }, 1400);
      if (!ok && onFail) onFail();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
    } else {
      done(false);
    }
  }

  /* When the browser blocks copying, select the prompt so it can be copied by hand */
  function selectPrompt() {
    if (!$("prompt-text")) return;
    $("prompt-text").scrollIntoView({ block: "center" });
    window.getSelection().selectAllChildren($("prompt-text"));
  }

  function openModal(num, pushHash) {
    var idea = byNum(num);
    if (!idea) return;
    if (!document.body.classList.contains("modal-open")) lastFocus = document.activeElement;
    currentIdea = num;
    $("modal").setAttribute("data-line", letter(idea.area).toLowerCase());
    $("modal-content").innerHTML = modalHtml(idea);
    $("modal-overlay").classList.add("open");
    document.body.classList.add("modal-open");
    $("modal").scrollTop = 0;
    $("modal-close").focus();
    showPrompt(num);
    if (pushHash !== false) {
      history.replaceState(null, "", "#idea-" + pad(idea.num));
    }
  }

  function closeModal(keepHash) {
    $("modal-overlay").classList.remove("open");
    document.body.classList.remove("modal-open");
    if (keepHash !== true) history.replaceState(null, "", location.pathname + location.search);
    currentIdea = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  /* ---------- header: mobile menu, theme, scroll-spy ---------- */

  var prefersReducedMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function initMobileMenu() {
    var toggle = $("nav-toggle");
    var menu = $("mobile-menu");
    function set(open) {
      menu.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    }
    toggle.addEventListener("click", function () { set(!menu.classList.contains("open")); });
    menu.addEventListener("click", function (e) { if (e.target.closest("a")) set(false); });
  }

  function initTheme() {
    var btn = $("theme-toggle");
    var root = document.documentElement;
    var system = window.matchMedia("(prefers-color-scheme: dark)");
    function isDark() {
      var set = root.getAttribute("data-theme");
      return set ? set === "dark" : system.matches;
    }
    function label() {
      btn.setAttribute("aria-label", "Switch to " + (isDark() ? "light" : "dark") + " theme");
    }
    btn.addEventListener("click", function () {
      var next = isDark() ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("theme", next); } catch (e) { /* not saved: lasts for this visit */ }
      label();
    });
    if (system.addEventListener) system.addEventListener("change", label);
    label();
  }

  function initScrollSpy() {
    var links = Array.prototype.slice.call(document.querySelectorAll(".site-nav a.nav-link"));
    if (!("IntersectionObserver" in window)) return;
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        links.forEach(function (l) {
          l.classList.toggle("active", l.getAttribute("href") === "#" + entry.target.id);
        });
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    links.forEach(function (l) { spy.observe($(l.getAttribute("href").slice(1))); });
  }

  /* ---------- network map ---------- */

  /* Track corners for the wide (desktop) and tall (phone and tablet) maps.
     Stations are not placed by hand: placeStations() spreads each area's ideas
     along its track, so new ideas appear without touching these numbers. */
  var MAPS = {
    wide: {
      w: 1240, h: 490,
      labelX: { "SRE": 836, "Agentic DevOps": 1012 }, // short lines sit bottom right; the rest are named at x = 16
      tracks: {
        "CI/CD": [[236, 34], [500, 34], [686, 220], [800, 220], [862, 282], [1220, 282]],
        "Kubernetes": [[236, 96], [622, 96], [684, 34], [1220, 34]],
        "IaC": [[236, 158], [688, 158], [750, 96], [1220, 96]],
        "Observability & SRE": [[236, 220], [654, 220], [716, 158], [910, 158], [1158, 406], [1220, 406]],
        "Cloud": [[236, 282], [440, 282], [502, 344], [1220, 344]],
        "DevSecOps": [[236, 344], [464, 344], [526, 406], [1070, 406]],
        "Developer Experience": [[236, 406], [400, 406], [462, 468], [790, 468]],
        "Platform Engineering": [[236, 468], [300, 468], [486, 282], [800, 282], [862, 220], [1220, 220]],
        "SRE": [[906, 468], [952, 468]],
        "Agentic DevOps": [[1172, 468], [1218, 468]]
      }
    },
    tall: {
      w: 360, h: 736,
      tracks: {
        "CI/CD": [[24, 60], [24, 250], [157.5, 383.5], [157.5, 716]],
        "Kubernetes": [[68.5, 60], [68.5, 330], [24, 374.5], [24, 640]],
        "IaC": [[113, 60], [113, 375], [68.5, 419.5], [68.5, 640]],
        "Observability & SRE": [[157.5, 60], [157.5, 355], [113, 399.5], [113, 716]],
        "Cloud": [[202, 60], [202, 260], [246.5, 304.5], [246.5, 580]],
        "DevSecOps": [[246.5, 60], [246.5, 225], [291, 269.5], [291, 580]],
        "Developer Experience": [[291, 60], [291, 180], [335.5, 224.5], [335.5, 500]],
        "Platform Engineering": [[335.5, 60], [335.5, 130], [202, 263.5], [202, 580]],
        "SRE": [[246.5, 670], [246.5, 716]],
        "Agentic DevOps": [[313, 670], [313, 716]]
      }
    }
  };

  var STATION_R = 13;
  var tallMap = window.matchMedia("(max-width: 1040px)");
  var stations = {}; // idea number -> { x, y } on the current map

  /* Polyline to path data, with the corners rounded off */
  function trackPath(pts) {
    var d = "M" + pts[0].join(" ");
    for (var i = 1; i < pts.length - 1; i++) {
      var a = pts[i - 1], p = pts[i], b = pts[i + 1];
      var cut = function (q) {
        var len = Math.hypot(q[0] - p[0], q[1] - p[1]);
        var t = Math.min(16, len / 2) / len;
        return (p[0] + (q[0] - p[0]) * t) + " " + (p[1] + (q[1] - p[1]) * t);
      };
      d += "L" + cut(a) + "Q" + p.join(" ") + " " + cut(b);
    }
    return d + "L" + pts[pts.length - 1].join(" ");
  }

  /* Spread each area's stations evenly along its track, skipping crossings */
  function placeStations(svg, areas) {
    var samples = {};
    areas.forEach(function (area) {
      var path = svg.querySelector('.track[data-area="' + area + '"]');
      var len = path.getTotalLength();
      samples[area] = [];
      for (var s = 0; s <= len; s += 4) samples[area].push(path.getPointAtLength(s));
    });
    stations = {};
    areas.forEach(function (area) {
      var ideas = IDEAS.filter(function (i) { return i.area === area; });
      var clear = samples[area].filter(function (p) {
        return areas.every(function (other) {
          return other === area || samples[other].every(function (q) {
            return Math.abs(p.x - q.x) > 23 || Math.hypot(p.x - q.x, p.y - q.y) > 23;
          });
        });
      });
      ideas.forEach(function (idea, n) {
        var at = ideas.length === 1 ? 0.5 : n / (ideas.length - 1);
        var p = clear[Math.round(at * (clear.length - 1))];
        stations[idea.num] = { x: p.x, y: p.y };
      });
    });
  }

  function lineNameSvg(area, map) {
    var start = map.tracks[area][0];
    var tall = !map.labelX; // the tall map has room for the letter only, above the line
    var x = tall ? start[0] : map.labelX[area] || 16;
    var y = tall ? start[1] - 38 : start[1];
    return '<g class="line-name" tabindex="0" role="button" data-area="' + esc(area) + '"' + lineAttr(area) +
      ' aria-label="Show the ' + esc(area) + ' ideas in the catalog">' +
      (tall ? "" : '<rect x="' + (x - 16) + '" y="' + (y - 18) + '" width="' + (map.labelX && map.labelX[area] ? 150 : 210) + '" height="36" fill="transparent"/>') +
      '<circle cx="' + x + '" cy="' + y + '" r="14"/>' +
      '<text class="letter" x="' + x + '" y="' + (y + 6) + '">' + letter(area) + "</text>" +
      (tall ? "" : '<text class="name" x="' + (x + 24) + '" y="' + (y + 6) + '">' + esc(area) + "</text>") + "</g>";
  }

  function renderMap() {
    var svg = $("metro");
    var map = MAPS[tallMap.matches ? "tall" : "wide"];
    var areas = usedAreas().filter(function (a) { return map.tracks[a]; });
    svg.setAttribute("viewBox", "0 0 " + map.w + " " + map.h);

    svg.innerHTML = areas.map(function (a) {
      var d = trackPath(map.tracks[a]);
      return '<g><path class="casing" d="' + d + '"/><path class="track" id="track-' + letter(a) +
        '" data-area="' + esc(a) + '"' + lineAttr(a) + ' d="' + d + '"/></g>';
    }).join("");
    placeStations(svg, areas);

    // three trains shuttle back and forth
    var trains = prefersReducedMotion ? "" : [["C", 38], ["O", 46], ["P", 31]].map(function (t) {
      return '<rect class="train" x="-15" y="-6" width="30" height="12" rx="4"><animateMotion dur="' + t[1] +
        's" repeatCount="indefinite" rotate="auto" calcMode="linear" keyPoints="0;1;0" keyTimes="0;0.5;1">' +
        '<mpath href="#track-' + t[0] + '"/></animateMotion></rect>';
    }).join("");

    svg.insertAdjacentHTML("beforeend", trains + '<g id="transfers"></g>' +
      areas.map(function (a) { return lineNameSvg(a, map); }).join("") +
      IDEAS.filter(function (i) { return stations[i.num]; }).map(function (i) {
        var p = stations[i.num];
        return '<g class="station" tabindex="0" role="button" data-idea="' + i.num + '" transform="translate(' +
          p.x.toFixed(1) + " " + p.y.toFixed(1) + ')" aria-label="Idea ' + pad(i.num) + ": " + esc(i.name) + '">' +
          '<circle class="hit" r="21"/><circle class="dot" r="' + STATION_R + '"/><text y="4.8">' + i.num + "</text></g>";
      }).join(""));
  }

  function showSign(idea) {
    $("map-sign-inner").innerHTML = bullet(idea.area) +
      "<div><b>" + pad(idea.num) + "&ensp;" + esc(idea.name) + "</b><p>" + fmt(idea.tldr) + "</p></div>" +
      '<div class="transfers">Related' + idea.related.map(function (r) {
        var other = byNum(r.num);
        return other ? bullet(other.area, r.num) : "";
      }).join("") + "</div>";
  }

  /* Light up a station: its line, its related ideas, and the sign below the map */
  function focusStation(num) {
    var svg = $("metro");
    var idea = byNum(num);
    var linked = idea ? idea.related.map(function (r) { return r.num; }).filter(function (n) { return stations[n]; }) : [];
    svg.classList.toggle("focused", !!idea);
    Array.prototype.forEach.call(svg.querySelectorAll(".station"), function (el) {
      var n = +el.getAttribute("data-idea");
      el.classList.toggle("current", n === num);
      el.classList.toggle("linked", linked.indexOf(n) !== -1);
    });
    Array.prototype.forEach.call(svg.querySelectorAll(".track"), function (el) {
      el.classList.toggle("on", !!idea && el.getAttribute("data-area") === idea.area);
    });
    $("transfers").innerHTML = linked.map(function (n) {
      var a = stations[num], b = stations[n];
      return '<path class="transfer" d="M' + a.x + " " + a.y + "L" + b.x + " " + b.y + '"/>';
    }).join("");
    if (idea) showSign(idea);
  }

  function initMap() {
    var svg = $("metro");
    renderMap();
    showSign(IDEAS[0]);
    $("map-key").innerHTML = usedAreas().map(function (a) {
      return '<button type="button" data-area="' + esc(a) + '">' + bullet(a) + esc(a) + "</button>";
    }).join("");

    function numAt(e) {
      var el = e.target.closest(".station");
      return el ? +el.getAttribute("data-idea") : null;
    }
    function activate(e) {
      var num = numAt(e);
      var name = e.target.closest("[data-area]:not(.track)");
      if (num) openModal(num);
      else if (name) {
        setArea(name.getAttribute("data-area"));
        $("catalog").scrollIntoView();
      }
    }
    svg.addEventListener("click", activate);
    $("map-key").addEventListener("click", activate);
    svg.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      activate(e);
    });
    svg.addEventListener("pointerover", function (e) {
      if (e.pointerType !== "touch") focusStation(numAt(e));
    });
    svg.addEventListener("pointerleave", function () { focusStation(null); });
    svg.addEventListener("focusin", function (e) { focusStation(numAt(e)); });
    svg.addEventListener("focusout", function () { focusStation(null); });
    if (tallMap.addEventListener) tallMap.addEventListener("change", renderMap);
  }

  /* ---------- living demos (looping terminal walk-throughs) ---------- */

  var STAGES = ["Trigger", "Collect", "Diagnose", "Propose", "Human review"];

  /* Each line is [stage index, html] */
  var DEMOS = [
    {
      idea: 1,
      lines: [
        [0, '<span class="t-prompt">$</span> <span class="t-cmd">ai-devops analyze --pipeline 1874</span>'],
        [1, '<span class="t-ok">✔</span> logs: 14,203 lines → 38 relevant <span class="t-dim">· secrets redacted</span>'],
        [1, '<span class="t-ok">✔</span> context: <span class="t-arg">commit 9f2c1e · lockfile diff · 3 similar past failures</span>'],
        [1, "&nbsp;"],
        [2, '&nbsp;&nbsp;<span class="t-key">root cause</span>&nbsp;&nbsp;redis connection pool exhausted'],
        [2, '&nbsp;&nbsp;<span class="t-key">evidence</span>&nbsp;&nbsp;&nbsp;&nbsp;checkout-api/pod-7f2 · OOMKilled · exit 137'],
        [3, '&nbsp;&nbsp;<span class="t-key">suggestion</span>&nbsp;&nbsp;bump pool size 10 → 25 · add readiness probe'],
        [3, "&nbsp;"],
        [4, '<span class="t-dim">→ fix drafted as PR #512, awaiting human review</span>']
      ]
    },
    {
      idea: 2,
      lines: [
        [0, '<span class="t-prompt">$</span> <span class="t-cmd">ai-devops k8s investigate --pod checkout-api-7f2</span>'],
        [1, '<span class="t-ok">✔</span> events: CrashLoopBackOff · 12 restarts in 34 min'],
        [1, '<span class="t-ok">✔</span> logs: tail 2,000 → 41 relevant <span class="t-dim">· secrets redacted</span>'],
        [1, '<span class="t-ok">✔</span> owner chain: <span class="t-arg">deploy/checkout-api → replicaset → pod</span>'],
        [1, "&nbsp;"],
        [2, '&nbsp;&nbsp;<span class="t-key">root cause</span>&nbsp;&nbsp;liveness probe targets :8080'],
        [2, '&nbsp;&nbsp;<span class="t-key">evidence</span>&nbsp;&nbsp;&nbsp;&nbsp;container listens on :3000 (NODE_PORT)'],
        [3, '&nbsp;&nbsp;<span class="t-key">suggestion</span>&nbsp;&nbsp;probe port 3000 · path /healthz'],
        [3, "&nbsp;"],
        [4, '<span class="t-dim">→ fix drafted as PR #847, awaiting human review</span>']
      ]
    },
    {
      idea: 21,
      lines: [
        [0, '<span class="t-prompt">$</span> <span class="t-cmd">ai-devops tf explain --plan main.tfplan</span>'],
        [1, '<span class="t-ok">✔</span> parsed: 42 resources · 3 to change · 1 to replace'],
        [1, '<span class="t-ok">✔</span> policy check: 0 violations <span class="t-dim">· state backup verified</span>'],
        [1, "&nbsp;"],
        [2, '&nbsp;&nbsp;<span class="t-key">⚠ replace</span>&nbsp;&nbsp;&nbsp;aws_instance.web (ami-0a1b → ami-0c2d)'],
        [2, '&nbsp;&nbsp;<span class="t-key">impact</span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;~2 min downtime · public IP changes'],
        [3, '&nbsp;&nbsp;<span class="t-key">suggestion</span>&nbsp;&nbsp;create_before_destroy + elastic IP'],
        [3, "&nbsp;"],
        [4, '<span class="t-dim">→ explanation posted to PR #311, awaiting human review</span>']
      ]
    },
    {
      idea: 36,
      lines: [
        [0, '<span class="t-prompt">$</span> <span class="t-cmd">ai-devops postmortem --incident INC-2291 --window 4h</span>'],
        [1, '<span class="t-ok">✔</span> timeline: 14 events from PagerDuty + Slack + deploys'],
        [1, '<span class="t-ok">✔</span> similar past incidents: <span class="t-arg">2 (2025-Q3)</span>'],
        [2, '<span class="t-ok">✔</span> factors: 3 contributing · blast radius: checkout + cart'],
        [2, "&nbsp;"],
        [2, '&nbsp;&nbsp;<span class="t-key">impact</span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;23 min degraded checkout · 1,140 users'],
        [3, '&nbsp;&nbsp;<span class="t-key">action items</span>&nbsp;&nbsp;5 drafted · owners from CODEOWNERS'],
        [3, "&nbsp;"],
        [4, '<span class="t-dim">→ draft ready in /postmortems/INC-2291.md, for human edit &amp; sign-off</span>']
      ]
    }
  ];

  var demoIdx = 0, demoToken = 0, demoInView = false;

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function setStage(stage) {
    Array.prototype.forEach.call($("journey").children, function (li, i) {
      li.classList.toggle("done", i < stage);
      li.classList.toggle("here", i === stage);
    });
  }

  async function playDemo(idx) {
    var token = ++demoToken;
    demoIdx = idx;
    var demo = DEMOS[idx];
    var body = $("demo-body");
    $("demo-title").textContent = "Sample run: " + byNum(demo.idea).name;
    Array.prototype.forEach.call($("demo-tabs").children, function (t, i) {
      t.classList.toggle("active", i === idx);
      t.setAttribute("aria-pressed", i === idx ? "true" : "false");
    });

    if (prefersReducedMotion || !demoInView) {
      body.innerHTML = demo.lines.map(function (l) { return l[1]; }).join("<br>");
      setStage(STAGES.length - 1);
      return;
    }

    body.innerHTML = "";
    for (var i = 0; i < demo.lines.length; i++) {
      if (token !== demoToken) return;
      setStage(demo.lines[i][0]);
      var span = document.createElement("span");
      span.innerHTML = demo.lines[i][1];
      if (i === 0) {
        // command line: type it out character by character
        var target = span.querySelector(".t-cmd");
        var cmdText = target.textContent;
        target.textContent = "";
        body.appendChild(span);
        for (var c = 0; c < cmdText.length; c++) {
          if (token !== demoToken) return;
          target.textContent += cmdText[c];
          await sleep(24);
        }
      } else {
        span.className = "demo-line";
        body.appendChild(document.createElement("br"));
        body.appendChild(span);
        await sleep(480);
      }
    }
    if (token !== demoToken) return;
    body.insertAdjacentHTML("beforeend", '<br><span class="cursor"></span>');

    // hold, then loop
    await sleep(5200);
    if (token === demoToken && demoInView && !document.hidden) playDemo(idx);
  }

  function initDemos() {
    $("journey").innerHTML = STAGES.map(function (s) { return "<li>" + s + "</li>"; }).join("");
    $("demo-tabs").innerHTML = DEMOS.map(function (d, i) {
      var idea = byNum(d.idea);
      return '<button type="button" data-demo="' + i + '">' + bullet(idea.area, d.idea) +
        esc(idea.name.replace(/^AI /, "")) + "</button>";
    }).join("");
    $("demo-tabs").addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-demo]");
      if (btn) playDemo(+btn.getAttribute("data-demo"));
    });
    playDemo(0);
    if (!("IntersectionObserver" in window)) return;
    new IntersectionObserver(function (entries) {
      var inView = entries[entries.length - 1].isIntersecting;
      if (inView === demoInView) return;
      demoInView = inView;
      if (inView) playDemo(demoIdx);
      else demoToken++; // stop playback while off-screen
    }, { threshold: 0.25 }).observe($("demo-body"));
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && demoInView) playDemo(demoIdx);
      else demoToken++;
    });
  }

  /* ---------- random idea: the counter flips, then the idea opens ---------- */

  function initRandom() {
    var btn = $("random-idea"), flap = $("flap"), rolling = false;
    function pick() { return IDEAS[Math.floor(Math.random() * IDEAS.length)].num; }
    btn.addEventListener("click", async function () {
      if (rolling) return;
      rolling = true;
      for (var n = 0; !prefersReducedMotion && n < 9; n++) {
        flap.textContent = pad(pick());
        await sleep(35 + n * 9);
      }
      var num = pick();
      flap.textContent = pad(num);
      await sleep(prefersReducedMotion ? 0 : 220);
      rolling = false;
      if (!currentIdea) openModal(num);
    });
  }

  function init() {
    initTabs();
    renderResults();
    initMobileMenu();
    initTheme();
    initScrollSpy();
    initMap();
    initDemos();
    initRandom();

    $("results").addEventListener("click", function (e) {
      var card = e.target.closest("[data-idea]");
      if (card) openModal(+card.getAttribute("data-idea"));
    });

    var searchTimer = null;
    $("search").addEventListener("input", function (e) {
      clearTimeout(searchTimer);
      var v = e.target.value;
      searchTimer = setTimeout(function () {
        state.query = v;
        renderResults();
      }, 120);
    });

    $("view-grid").addEventListener("click", function () { setView("grid"); });
    $("view-index").addEventListener("click", function () { setView("index"); });

    $("complexity-filter").addEventListener("change", function (e) {
      state.complexity = e.target.value;
      renderResults();
    });

    $("sort").addEventListener("change", function (e) {
      state.sort = e.target.value;
      renderResults();
    });

    $("modal-overlay").addEventListener("click", function (e) {
      if (e.target === $("modal-overlay")) closeModal();
    });

    $("modal-content").addEventListener("click", function (e) {
      if (e.target.closest("#modal-close")) { closeModal(); return; }
      if (e.target.closest("#modal-prev")) { stepIdea(-1); return; }
      if (e.target.closest("#modal-next")) { stepIdea(1); return; }
      if (e.target.closest("#copy-link")) { copyText(e.target.closest("#copy-link"), location.href); return; }
      var copyPrompt = e.target.closest("[data-copy-prompt]");
      if (copyPrompt) { copyText(copyPrompt, $("prompt-text").textContent, selectPrompt); return; }
      var jump = e.target.closest("[data-jump]");
      if (jump) {
        $("m-section-" + jump.getAttribute("data-jump"))
          .scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth" });
        return;
      }
      var rel = e.target.closest("[data-related]");
      if (rel) openModal(+rel.getAttribute("data-related"));
    });

    document.addEventListener("keydown", function (e) {
      if (document.body.classList.contains("modal-open")) {
        if (e.key === "Escape") { closeModal(); return; }
        if (e.key === "Tab") trapFocus(e);
        if (e.altKey || e.ctrlKey || e.metaKey) return; // leave browser shortcuts alone
        if (document.activeElement.matches(".m-diagram, #prompt-text")) return; // arrows scroll the diagram or prompt
        if (e.key === "ArrowLeft") stepIdea(-1);
        if (e.key === "ArrowRight") stepIdea(1);
        return;
      }
      if (e.key === "/" && !e.altKey && !e.ctrlKey && !e.metaKey && document.activeElement !== $("search")) {
        e.preventDefault();
        $("search").focus();
      }
    });

    // deep link: #idea-07
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
  }

  function openFromHash() {
    var m = location.hash.match(/^#idea-(\d{2})$/);
    if (m) openModal(parseInt(m[1], 10), false);
    else if (currentIdea) closeModal(true);
  }

  function setView(v) {
    state.view = v;
    $("view-grid").classList.toggle("active", v === "grid");
    $("view-index").classList.toggle("active", v === "index");
    $("view-grid").setAttribute("aria-pressed", v === "grid");
    $("view-index").setAttribute("aria-pressed", v === "index");
    renderResults();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
