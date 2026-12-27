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

  /* ---------- area tabs ---------- */

  function renderTabs() {
    var tabs = [{ area: "All", count: IDEAS.length }].concat(
      AREA_ORDER
        .filter(function (a) { return areaCount(a) > 0; })
        .map(function (a) { return { area: a, count: areaCount(a) }; })
    );
    var el = $("area-tabs");
    el.innerHTML = tabs.map(function (t) {
      var active = state.area === t.area ? " active" : "";
      return '<button role="tab" aria-selected="' + (active ? "true" : "false") + '" data-area="' +
        esc(t.area) + '" class="' + active.trim() + '">' + esc(t.area) +
        ' <span class="count">' + t.count + "</span></button>";
    }).join("");
    el.onclick = function (e) {
      var btn = e.target.closest("button[data-area]");
      if (!btn) return;
      state.area = btn.getAttribute("data-area");
      renderTabs();
      el.querySelector("button.active").focus(); // the clicked button was re-rendered
      renderResults();
    };
  }

  /* ---------- results ---------- */

  function renderResults() {
    var list = sorted(filtered());
    var box = $("results");
    $("result-count").textContent =
      "showing " + list.length + " of " + IDEAS.length + " ideas" +
      (state.area !== "All" ? " · area: " + state.area : "") +
      (state.complexity !== "All" ? " · complexity: " + state.complexity.toLowerCase() : "") +
      (state.query ? ' · query: "' + state.query + '"' : "");

    if (!list.length) {
      box.innerHTML =
        '<div class="empty-state">' +
        '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/><path d="M8.5 11h5"/></svg>' +
        '<p style="margin:0">No ideas match that filter combination.</p>' +
        '<button class="btn btn-square" id="reset-filters">Reset filters</button></div>';
      $("reset-filters").onclick = function () {
        state.area = "All"; state.query = ""; state.complexity = "All";
        $("search").value = "";
        $("complexity-filter").value = "All";
        renderTabs(); renderResults();
      };
      return;
    }

    box.innerHTML = state.view === "grid" ? gridHtml(list) : indexHtml(list);
  }

  function gridHtml(list) {
    // pad the last row of the 3-column grid so the gray grid background
    // doesn't show through as a solid block after the final card
    var fillers = (3 - (list.length % 3)) % 3;
    var fillerHtml = "";
    for (var f = 0; f < fillers; f++) fillerHtml += '<div class="card-filler" aria-hidden="true"></div>';
    return '<div class="cards-grid">' + list.map(function (i, idx) {
      return '<button class="card" data-idea="' + i.num + '" style="--i:' + idx + '">' +
        '<div class="card-top"><span class="num">' + pad(i.num) + "</span>" +
        '<span class="area-tag">' + esc(i.area) + "</span></div>" +
        "<h3>" + hl(i.name) + "</h3>" +
        '<p class="tldr">' + hl(i.tldr) + "</p>" +
        '<div class="card-meta"><span>' + esc(i.complexity) + "</span><span>" +
        esc(i.automation) + "</span></div></button>";
    }).join("") + fillerHtml + "</div>";
  }

  function indexHtml(list) {
    return '<div class="index-table">' + list.map(function (i) {
      return '<button class="index-row" data-idea="' + i.num + '">' +
        '<span class="i-num">' + pad(i.num) + "</span>" +
        '<span class="i-name">' + hl(i.name) + "</span>" +
        '<span class="i-area">' + esc(i.area) + "</span>" +
        '<span class="i-meta">' + esc(i.complexity.toLowerCase()) + " · " +
        esc(i.automation.toLowerCase()) + "</span></button>";
    }).join("") + "</div>";
  }

  /* ---------- modal ---------- */

  function tableHtml(headers, rows) {
    if (!rows || !rows.length) return "";
    var head = "<tr>" + headers.map(function (h) { return "<th>" + h + "</th>"; }).join("") + "</tr>";
    var body = rows.map(function (r) {
      return "<tr>" + r.map(function (c) { return "<td>" + fmt(c) + "</td>"; }).join("") + "</tr>";
    }).join("");
    return '<table class="m-table">' + head + body + "</table>";
  }

  function listHtml(items) {
    return "<ul>" + items.map(function (x) { return "<li>" + fmt(x) + "</li>"; }).join("") + "</ul>";
  }

  function modalHtml(i) {
    var h = "";

    h += '<div class="modal-head"><div>' +
      '<div class="m-num">IDEA ' + pad(i.num) + " · " + esc(dirName(i)) + "</div>" +
      '<h2 id="modal-title">' + esc(i.name) + "</h2>" +
      '<div class="m-tags"><span class="area-tag">' + esc(i.area) + "</span>" +
      '<span class="area-tag">Complexity: ' + esc(i.complexity) + "</span>" +
      '<span class="area-tag">Automation: ' + esc(i.automation) + "</span></div></div>" +
      '<button class="modal-close" id="modal-close" aria-label="Close">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>';

    h += '<div class="modal-body">';

    h += '<div class="m-section"><h4>TL;DR</h4><p>' + fmt(i.tldr) + "</p>" +
      '<p class="impact-note"><b>Why it matters:</b> ' + fmt(i.impact) + "</p></div>";

    h += '<div class="m-section"><h4>Problem</h4><p>' + fmt(i.problem_intro) + "</p>" +
      listHtml(i.problem) + "</div>";

    h += '<div class="m-section"><h4>AI Opportunity</h4>' +
      tableHtml(["AI capability", "How it helps"], i.capabilities) + "</div>";

    h += '<div class="m-section"><h4>Proposed Solution</h4><p>' + fmt(i.solution) + "</p><ol>" +
      i.steps.map(function (s) { return "<li><b>" + fmt(s[0]) + "</b> — " + fmt(s[1]) + "</li>"; }).join("") +
      "</ol><p class='dim'><b>Human-in-the-loop:</b> " + fmt(i.hitl) + "</p></div>";

    h += '<div class="m-section"><h4>Architecture</h4>' +
      '<div class="m-diagram"><div class="diag-title">high-level flow</div><pre>' + esc(i.diagram) + "</pre></div></div>";

    h += '<div class="m-section"><h4>Components</h4>' +
      tableHtml(["Component", "Responsibility"], i.components) +
      "<h4 style='margin-top:24px'>Data Flow</h4><ol>" +
      i.flow.map(function (f) { return "<li>" + fmt(f) + "</li>"; }).join("") + "</ol></div>";

    h += '<div class="m-section"><h4>AI Platforms</h4>' +
      tableHtml(["Category", "Options", "Role"], i.platforms) + "</div>";

    h += '<div class="m-section"><h4>DevOps Integrations</h4>' +
      tableHtml(["System / tool", "Integration point"], i.integrations) + "</div>";

    h += '<div class="m-section"><h4>Context &amp; Data Sources</h4><div class="chips">' +
      i.context.map(function (c) { return '<span class="chip">' + esc(c) + "</span>"; }).join("") + "</div></div>";

    if (i.tools && i.tools.length) {
      h += '<div class="m-section"><h4>Tools the AI may call</h4>' + listHtml(i.tools) + "</div>";
    }

    h += '<div class="m-section"><h4>Expected Benefits</h4>' + listHtml(i.benefits) + "</div>";
    h += '<div class="m-section"><h4>Safety &amp; Guardrails</h4>' + listHtml(i.security) + "</div>";

    if (i.variations) {
      h += '<div class="m-section"><h4>Alternative Approaches</h4>' + listHtml(i.variations) + "</div>";
    }
    if (i.cost) {
      h += '<div class="m-section"><h4>Cost Considerations</h4><p class="dim">' + fmt(i.cost) + "</p></div>";
    }

    h += '<div class="m-section"><h4>Future Implementation</h4>' + listHtml(i.future) + "</div>";

    if (i.related && i.related.length) {
      h += '<div class="m-section"><h4>Related Ideas</h4><div class="chips">' +
        i.related.map(function (r) {
          return '<button class="chip clickable" data-related="' + r.num + '">' +
            pad(r.num) + " · " + esc(r.name) + "</button>";
        }).join("") + "</div></div>";
    }

    h += "</div>";

    h += '<div class="modal-foot">' +
      '<div class="mf-left">' +
      '<div class="m-nav" aria-label="Idea navigation">' +
      '<button class="m-nav-btn" id="modal-prev" aria-label="Previous idea">&#8249;</button>' +
      '<span class="m-nav-count">' + pad(i.num) + " / " + pad(IDEAS.length) + "</span>" +
      '<button class="m-nav-btn" id="modal-next" aria-label="Next idea">&#8250;</button>' +
      "</div>" +
      '<span class="result-count" style="margin:0">📐 architecture documented · no implementation yet</span>' +
      "</div>" +
      '<div class="links">' +
      '<button class="pill" id="copy-link" type="button">copy link</button>' +
      '<a class="pill" href="' + ghUrl(i, "README.md") + '" target="_blank" rel="noopener">README.md ↗</a>' +
      '<a class="pill" href="' + ghUrl(i, "architecture/architecture.md") + '" target="_blank" rel="noopener">architecture.md ↗</a>' +
      "</div></div>";

    return h;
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
    var items = $("modal").querySelectorAll("button, a[href]");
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

  function copyIdeaLink(btn) {
    var url = location.href;
    var done = function (ok) {
      var original = "copy link";
      btn.textContent = ok ? "copied ✓" : "copy failed";
      setTimeout(function () { btn.textContent = original; }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { done(true); }, function () { done(false); });
    } else {
      done(false);
    }
  }

  function openModal(num, pushHash) {
    var idea = IDEAS.find(function (x) { return x.num === num; });
    if (!idea) return;
    if (!document.body.classList.contains("modal-open")) lastFocus = document.activeElement;
    currentIdea = num;
    $("modal-content").innerHTML = modalHtml(idea);
    $("modal-overlay").classList.add("open");
    document.body.classList.add("modal-open");
    $("modal-overlay").scrollTop = 0;
    $("modal").scrollTop = 0;
    $("modal-close").focus();
    if (pushHash !== false) {
      history.replaceState(null, "", "#idea-" + pad(idea.num));
    }
  }

  function closeModal(keepHash) {
    $("modal-overlay").classList.remove("open");
    document.body.classList.remove("modal-open");
    if (keepHash !== true) history.replaceState(null, "", location.pathname + location.search);
    currentIdea = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* ---------- UI polish: mobile menu, scroll-spy, reveal, counters, terminal ---------- */

  var prefersReducedMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function initMobileMenu() {
    var toggle = $("nav-toggle");
    var menu = $("mobile-menu");
    if (!toggle || !menu) return;
    toggle.addEventListener("click", function () {
      var open = menu.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });
    menu.addEventListener("click", function (e) {
      if (e.target.closest("a")) {
        menu.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-label", "Open menu");
      }
    });
  }

  function initScrollSpy() {
    var links = Array.prototype.slice.call(
      document.querySelectorAll(".site-nav a.nav-link[href^='#']")
    );
    var byId = {};
    links.forEach(function (l) { byId[l.getAttribute("href").slice(1)] = l; });
    if (!("IntersectionObserver" in window)) return;
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var link = byId[entry.target.id];
        if (!link) return;
        if (entry.isIntersecting) {
          links.forEach(function (l) { l.classList.remove("active"); });
          link.classList.add("active");
        }
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    Object.keys(byId).forEach(function (id) {
      var section = document.getElementById(id);
      if (section) spy.observe(section);
    });
  }

  function initReveal() {
    if (prefersReducedMotion || !("IntersectionObserver" in window)) return;
    var targets = document.querySelectorAll(
      ".hero-badges, .hero .display, .hero-sub, .hero-actions, .terminal, " +
      ".section-head, .hairline-grid, .catalog-toolbar, .author-card, .cta, .marquee, .demo-terminal, .atlas-grid"
    );
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    Array.prototype.forEach.call(targets, function (el, idx) {
      el.classList.add("reveal");
      el.style.setProperty("--reveal-delay", Math.min(idx % 4, 3) * 60 + "ms");
      observer.observe(el);
    });
  }

  function initStatCounters() {
    if (prefersReducedMotion) return;
    var nums = document.querySelectorAll(".stat .num");
    if (!nums.length || !("IntersectionObserver" in window)) return;
    var observer = new IntersectionObserver(function (entries) {
      if (!entries.some(function (e) { return e.isIntersecting; })) return;
      observer.disconnect();
      Array.prototype.forEach.call(nums, function (el) {
        var m = el.innerHTML.match(/^\s*(\d+)([\s\S]*)$/);
        if (!m) return;
        var target = parseInt(m[1], 10);
        var rest = m[2];
        var start = null;
        var duration = 900;
        function tick(ts) {
          if (start === null) start = ts;
          var p = Math.min((ts - start) / duration, 1);
          var eased = 1 - Math.pow(1 - p, 3);
          el.innerHTML = Math.round(target * eased) + rest;
          if (p < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
    }, { threshold: 0.4 });
    observer.observe(document.querySelector(".stats"));
  }

  function initTerminalReveal() {
    if (prefersReducedMotion) return;
    var body = document.querySelector(".terminal-body");
    if (!body) return;
    var nodes = Array.prototype.slice.call(body.childNodes);
    var lines = [[]];
    nodes.forEach(function (n) {
      if (n.nodeName === "BR") lines.push([]);
      else lines[lines.length - 1].push(n);
    });
    body.innerHTML = "";
    lines.forEach(function (lineNodes, idx) {
      var span = document.createElement("span");
      span.className = "t-line";
      span.style.setProperty("--l", idx);
      lineNodes.forEach(function (n) { span.appendChild(n); });
      body.appendChild(span);
      if (idx < lines.length - 1) body.appendChild(document.createElement("br"));
    });
  }



  /* ---------- living demos (animated, looping terminal walk-throughs) ---------- */

  var DEMOS = [
    {
      title: "ai-devops — idea 02 · kubernetes troubleshooter",
      lines: [
        '<span class="t-prompt">$</span> <span class="t-cmd">ai-devops k8s investigate --pod checkout-api-7f2</span>',
        '<span class="t-ok">✔</span> events: <span class="t-val">CrashLoopBackOff · 12 restarts in 34 min</span>',
        '<span class="t-ok">✔</span> logs: <span class="t-val">tail 2,000 → 41 relevant</span> <span class="t-dim">· secrets redacted</span>',
        '<span class="t-ok">✔</span> owner chain: <span class="t-arg">deploy/checkout-api → replicaset → pod</span>',
        '<span class="t-dim">&nbsp;</span>',
        '&nbsp;&nbsp;<span class="t-key">root cause</span>&nbsp;&nbsp;<span class="t-val">liveness probe targets :8080</span>',
        '&nbsp;&nbsp;<span class="t-key">evidence</span>&nbsp;&nbsp;&nbsp;&nbsp;<span class="t-val">container listens on :3000 (NODE_PORT)</span>',
        '&nbsp;&nbsp;<span class="t-key">suggestion</span>&nbsp;&nbsp;<span class="t-val">probe port 3000 · path /healthz</span>',
        '<span class="t-dim">&nbsp;</span>',
        '<span class="t-dim">→ fix drafted as PR #847 — awaiting human review</span>'
      ]
    },
    {
      title: "ai-devops — idea 21 · terraform plan explainer",
      lines: [
        '<span class="t-prompt">$</span> <span class="t-cmd">ai-devops tf explain --plan main.tfplan</span>',
        '<span class="t-ok">✔</span> parsed: <span class="t-val">42 resources · 3 to change · 1 to replace</span>',
        '<span class="t-ok">✔</span> policy check: <span class="t-val">0 violations</span> <span class="t-dim">· state backup verified</span>',
        '<span class="t-dim">&nbsp;</span>',
        '&nbsp;&nbsp;<span class="t-key">⚠ replace</span>&nbsp;&nbsp;&nbsp;<span class="t-val">aws_instance.web (ami-0a1b → ami-0c2d)</span>',
        '&nbsp;&nbsp;<span class="t-key">impact</span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<span class="t-val">~2 min downtime · public IP changes</span>',
        '&nbsp;&nbsp;<span class="t-key">suggestion</span>&nbsp;&nbsp;<span class="t-val">create_before_destroy + elastic IP</span>',
        '<span class="t-dim">&nbsp;</span>',
        '<span class="t-dim">→ explanation posted to PR #311 — awaiting human review</span>'
      ]
    },
    {
      title: "ai-devops — idea 36 · postmortem generator",
      lines: [
        '<span class="t-prompt">$</span> <span class="t-cmd">ai-devops postmortem --incident INC-2291 --window 4h</span>',
        '<span class="t-ok">✔</span> timeline: <span class="t-val">14 events from PagerDuty + Slack + deploys</span>',
        '<span class="t-ok">✔</span> factors: <span class="t-val">3 contributing · blast radius: checkout + cart</span>',
        '<span class="t-ok">✔</span> similar past incidents: <span class="t-arg">2 (2025-Q3)</span>',
        '<span class="t-dim">&nbsp;</span>',
        '&nbsp;&nbsp;<span class="t-key">impact</span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<span class="t-val">23 min degraded checkout · 1,140 users</span>',
        '&nbsp;&nbsp;<span class="t-key">action items</span>&nbsp;<span class="t-val">5 drafted · owners from CODEOWNERS</span>',
        '<span class="t-dim">&nbsp;</span>',
        '<span class="t-dim">→ draft ready in /postmortems/INC-2291.md — for human edit &amp; sign-off</span>'
      ]
    }
  ];

  var demoIdx = 0, demoToken = 0, demoInView = false;

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function renderDemoTabs() {
    var el = $("demo-tabs");
    if (!el) return;
    var labels = ["idea 02 · k8s troubleshooter", "idea 21 · tf plan explainer", "idea 36 · postmortem generator"];
    el.innerHTML = DEMOS.map(function (d, i) {
      return '<button role="tab" aria-selected="' + (i === 0 ? "true" : "false") +
        '" data-demo="' + i + '" class="' + (i === 0 ? "active" : "") + '">' + labels[i] + "</button>";
    }).join("");
    el.onclick = function (e) {
      var btn = e.target.closest("button[data-demo]");
      if (!btn) return;
      playDemo(parseInt(btn.getAttribute("data-demo"), 10));
    };
  }

  async function playDemo(idx) {
    var token = ++demoToken;
    demoIdx = idx;
    var demo = DEMOS[idx];
    var body = $("demo-body");
    if (!body) return;
    $("demo-title").textContent = demo.title;
    Array.prototype.forEach.call(document.querySelectorAll("#demo-tabs button"), function (t, i) {
      t.classList.toggle("active", i === idx);
      t.setAttribute("aria-selected", i === idx ? "true" : "false");
    });
    body.innerHTML = "";

    if (prefersReducedMotion || !demoInView) {
      body.innerHTML = demo.lines.join("<br>") + '<span class="cursor"></span>';
      return;
    }

    for (var i = 0; i < demo.lines.length; i++) {
      if (token !== demoToken) return;
      if (i > 0) body.appendChild(document.createElement("br"));
      if (i === 0) {
        // command line: type it out character by character
        var wrap = document.createElement("span");
        wrap.innerHTML = demo.lines[0];
        var target = wrap.querySelector(".t-cmd");
        var cmdText = target.textContent;
        target.textContent = "";
        body.appendChild(wrap);
        for (var c = 0; c < cmdText.length; c++) {
          if (token !== demoToken) return;
          target.textContent += cmdText[c];
          await sleep(24);
        }
      } else {
        var span = document.createElement("span");
        span.className = "demo-line";
        span.innerHTML = demo.lines[i];
        body.appendChild(span);
        await sleep(i === demo.lines.length - 1 ? 500 : 430);
      }
    }
    body.appendChild(document.createElement("br"));
    var cur = document.createElement("span");
    cur.className = "cursor";
    body.appendChild(cur);

    // hold, then loop like a gif
    await sleep(5200);
    if (token === demoToken && demoInView && !document.hidden) playDemo(idx);
  }

  function initDemos() {
    if (!$("demo-body")) return;
    renderDemoTabs();
    if (!("IntersectionObserver" in window)) {
      $("demo-body").innerHTML = DEMOS[0].lines.join("<br>") + '<span class="cursor"></span>';
      $("demo-title").textContent = DEMOS[0].title;
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        demoInView = entry.isIntersecting;
        if (entry.isIntersecting) playDemo(demoIdx);
        else demoToken++; // stop playback while off-screen
      });
    }, { threshold: 0.25 });
    io.observe($("demo-body"));
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && demoInView) playDemo(demoIdx);
      else demoToken++;
    });
  }

  /* ---------- idea atlas (70-cell mosaic, colored by area) ---------- */

  var AREA_COLORS = {
    "CI/CD": "ac-teal",
    "Kubernetes": "ac-charcoal",
    "IaC": "ac-deepteal",
    "Cloud": "ac-graphite",
    "Observability & SRE": "ac-outlineaqua",
    "SRE": "ac-amidtone",
    "DevSecOps": "ac-warmgray",
    "Developer Experience": "ac-mist",
    "Platform Engineering": "ac-steel",
    "Agentic DevOps": "ac-rule"
  };

  function renderAtlas() {
    var grid = $("atlas-grid");
    var legend = $("atlas-legend");
    if (!grid) return;
    grid.innerHTML = IDEAS.map(function (i) {
      return '<button class="atlas-cell ' + (AREA_COLORS[i.area] || "ac-rule") +
        '" data-idea="' + i.num + '" data-tip="' + esc(i.name) +
        '" aria-label="Idea ' + pad(i.num) + ": " + esc(i.name) + '">' + pad(i.num) + "</button>";
    }).join("");
    grid.onclick = function (e) {
      var cell = e.target.closest("[data-idea]");
      if (cell) openModal(parseInt(cell.getAttribute("data-idea"), 10));
    };
    if (legend) {
      legend.innerHTML = AREA_ORDER.filter(function (a) { return areaCount(a) > 0; })
        .map(function (a) {
          return '<span class="legend-item"><i class="swatch ' + (AREA_COLORS[a] || "ac-rule") +
            '"></i>' + esc(a) + " · " + areaCount(a) + "</span>";
        }).join("");
    }
  }

  /* ---------- platform ticker ---------- */

  var TICKER_ITEMS = [
    "K8sGPT", "HolmesGPT", "kagent", "kubectl-ai", "LangGraph", "LiteLLM",
    "OpenRouter", "Langfuse", "pgvector", "Qdrant", "vLLM", "Ollama",
    "promptfoo", "CodeRabbit", "mcp-grafana", "Terraform MCP", "GitHub MCP",
    "PydanticAI", "CrewAI", "OTel GenAI", "Arize Phoenix", "Qwen 3", "DeepSeek", "Llama 4"
  ];

  function renderMarquee() {
    var track = $("marquee-track");
    if (!track) return;
    var seq = TICKER_ITEMS.map(function (name) {
      return '<span class="marquee-item">' + esc(name) + '<i class="sep">✦</i></span>';
    }).join("");
    track.innerHTML = seq + seq; // two copies for a seamless -50% loop
  }

  function delegateResults(e) {
    var card = e.target.closest("[data-idea]");
    if (card) openModal(parseInt(card.getAttribute("data-idea"), 10));
  }

  function init() {
    renderTabs();
    renderResults();

    initMobileMenu();
    initScrollSpy();
    initReveal();
    initStatCounters();
    initTerminalReveal();
    initDemos();
    renderAtlas();
    renderMarquee();

    $("results").addEventListener("click", delegateResults);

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

    $("random-idea").addEventListener("click", function () {
      openModal(IDEAS[Math.floor(Math.random() * IDEAS.length)].num);
    });

    $("modal-overlay").addEventListener("click", function (e) {
      if (e.target === $("modal-overlay")) closeModal();
    });

    $("modal-content").addEventListener("click", function (e) {
      if (e.target.closest("#modal-close")) { closeModal(); return; }
      if (e.target.closest("#modal-prev")) { stepIdea(-1); return; }
      if (e.target.closest("#modal-next")) { stepIdea(1); return; }
      if (e.target.closest("#copy-link")) { copyIdeaLink(e.target.closest("#copy-link")); return; }
      var rel = e.target.closest("[data-related]");
      if (rel) openModal(parseInt(rel.getAttribute("data-related"), 10));
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && document.body.classList.contains("modal-open")) closeModal();
      if (document.body.classList.contains("modal-open")) {
        if (e.key === "Tab") trapFocus(e);
        if (e.altKey || e.ctrlKey || e.metaKey) return; // leave browser shortcuts alone
        if (e.key === "ArrowLeft") stepIdea(-1);
        if (e.key === "ArrowRight") stepIdea(1);
        return;
      }
      if (e.key === "/" && !e.altKey && !e.ctrlKey && !e.metaKey && document.activeElement !== $("search")) {
        e.preventDefault();
        $("search").focus();
      }
    });

    var header = document.querySelector(".site-header");
    window.addEventListener("scroll", function () {
      header.classList.toggle("scrolled", window.scrollY > 8);
    }, { passive: true });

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
