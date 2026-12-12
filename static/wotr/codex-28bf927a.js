// The pixel codex: the pixel-text toggle, the "Codex discovered" counter and the gem on every
// link to a page already read, the skill trees, the pixel graph and the table labels a phone
// stacks rows by. A blocking script in the head, kept
// across page changes (data-persist); each page's work runs on Quartz's "nav" event.
(function () {
  "use strict";
  var root = document.documentElement;
  var me = document.currentScript;
  var TOTAL = me ? parseInt(me.getAttribute("data-total") || "0", 10) || 0 : 0;
  var KEY_TEXT = "wotr-text";
  var KEY_FOUND = "wotr-codex";
  var mem = {};
  function get(k) {
    try { return localStorage.getItem(k); } catch (e) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; }
  }
  function put(k, v) {
    try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; }
  }
  var still = false;
  try { still = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { still = false; }

  // ---------------------------------------------------------------- pixel text, before first paint
  function setText(mode) {
    if (mode === "pixel") root.setAttribute("data-wotr-text", "pixel");
    else root.removeAttribute("data-wotr-text");
    var b = document.querySelector(".wotr-textmode");
    if (b) b.setAttribute("aria-pressed", String(mode === "pixel"));
  }
  setText(get(KEY_TEXT) === "pixel" ? "pixel" : "serif");

  // ---------------------------------------------------------------- paths, as Quartz writes them
  function slugHere() { return (document.body && document.body.getAttribute("data-slug")) || "index"; }
  function toRoot(slug) {
    var n = slug.split("/").length - 1;
    return n ? new Array(n + 1).join("../") : "./";
  }
  function simple(slug) {
    var s = slug.replace(/(^|\/)index$/, "");
    return s;
  }
  function rel(from, to) { return toRoot(from) + simple(to); }

  // ---------------------------------------------------------------- codex discovered
  function found() {
    try {
      var v = JSON.parse(get(KEY_FOUND) || "[]");
      return Array.isArray(v) ? v.filter(function (s) { return typeof s === "string"; }) : [];
    } catch (e) { return []; }
  }
  function paint(list, bump) {
    var n = Math.min(list.length, TOTAL || list.length);
    document.querySelectorAll(".wotr-codex").forEach(function (box) {
      var b = box.querySelector(".disc-n");
      if (b) {
        b.textContent = String(n);
        if (bump && !still) { b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); }
      }
      var bar = box.querySelector(".px-bar");
      var fill = box.querySelector(".px-bar i");
      var pct = TOTAL ? Math.min(100, (n / TOTAL) * 100) : 0;
      if (fill) fill.style.width = "calc(" + pct.toFixed(2) + "% - 4px)";
      if (bar) bar.setAttribute("aria-valuenow", String(n));
    });
  }
  function toast(name) {
    var t = document.querySelector(".wotr-toast");
    if (!t) return;
    var b = t.querySelector("b");
    if (b) b.textContent = name;
    t.hidden = true;
    void t.offsetWidth;
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.hidden = true; }, 5200);
  }
  function discover() {
    var list = found();
    var slug = slugHere();
    var fresh = false;
    if (document.body && document.body.getAttribute("data-codex") === "1" && list.indexOf(slug) === -1) {
      list.push(slug);
      put(KEY_FOUND, JSON.stringify(list));
      fresh = true;
    }
    paint(list, fresh);
    if (fresh) {
      toast(document.title || "");
      // sound.js rings the find-chime for it
      document.dispatchEvent(new CustomEvent("wotr-discover", { detail: { slug: slug } }));
    }
  }

  // ---------------------------------------------------------------- a gem on every link to a page already read
  function keyOf(path) {
    return path.replace(/\.html$/, "").replace(/(^|\/)index$/, "").replace(/\/+$/, "").replace(/^\/+/, "");
  }
  function decode(p) { try { return decodeURIComponent(p); } catch (e) { return p; } }
  function siteBase() {
    var p = keyOf(decode(location.pathname));
    var s = keyOf(slugHere());
    if (!s) return p ? p + "/" : "";
    return p.slice(-s.length) === s ? p.slice(0, p.length - s.length) : "";
  }
  function marks() {
    var set = {};
    found().forEach(function (s) { set[keyOf(s)] = true; });
    var base = siteBase();
    document.querySelectorAll(".explorer-content a[href], .center article a.internal[href]:not([role=anchor])").forEach(function (a) {
      var k;
      try { k = keyOf(decode(new URL(a.getAttribute("href"), location.href).pathname)); } catch (e) { return; }
      if (base && k.indexOf(base) === 0) k = k.slice(base.length);
      a.classList.toggle("wotr-found", !!set[k]);
    });
    linkIcons();
  }

  // ---------------------------------------------------------------- each page's own icon in the explorer and the trees
  // The build writes one map, page slug to icon path from the site's root (data-icons on this tag):
  // a page's own art, else its shelf's icon. Fetched once from this site, never from anywhere else.
  var ICONS = me ? me.getAttribute("data-icons") : null;
  var SITE = me && me.src ? me.src.replace(/static\/wotr\/[^\/]*$/, "") : "";
  var icons = null, asked = false;
  function iconUrl(p) { return "url('" + SITE + p.replace(/'/g, "%27") + "')"; }
  function hrefKey(a, base) {
    var k;
    try { k = keyOf(decode(new URL(a.getAttribute("href"), location.href).pathname)); } catch (e) { return ""; }
    return base && k.indexOf(base) === 0 ? k.slice(base.length) : k;
  }
  function linkIcons() {
    if (!ICONS || !SITE) return;
    if (!icons) {
      if (!asked && typeof fetch === "function") {
        asked = true;
        fetch(SITE + "static/wotr/" + ICONS)
          .then(function (r) { return r.ok ? r.json() : {}; })
          .then(function (m) { icons = m || {}; linkIcons(); pageIcon(); }, function () { icons = {}; });
      }
      return;
    }
    var base = siteBase();
    document.querySelectorAll(".explorer-content a.nav-file-title[href]").forEach(function (a) {
      var p = icons[hrefKey(a, base)];
      if (p) a.style.setProperty("--lk", iconUrl(p));
    });
    document.querySelectorAll(".explorer-content .folder-container[data-folderpath]").forEach(function (f) {
      var p = icons[f.getAttribute("data-folderpath")];
      if (p && p.indexOf("assets/") === 0) f.style.setProperty("--shelf", iconUrl(p));
    });
    document.querySelectorAll(".wotr-tree a.node[href]").forEach(function (a) {
      var p = icons[hrefKey(a, base)];
      if (p && p.indexOf("assets/") === 0) a.style.setProperty("--lk", iconUrl(p));
    });
  }
  // A page wears its own icon large, framed, beside its opening paragraph (Isaac, 2026-12-05);
  // never a person's page, whose banner sprite already carries them, nor a shelf's stand-in icon.
  function pageIcon() {
    var body = document.querySelector(".center article .markdown-rendered") || document.querySelector(".center article");
    if (!icons || !body || body.querySelector(".wotr-page-icon")) return;
    var slug = keyOf(slugHere());
    if (slug.indexOf("characters/") === 0) return;
    var p = icons[slug] || icons[slug ? slug + "/index" : "index"];
    if (!p || p.indexOf("assets/") !== 0) return;
    var first = null;
    var ps = body.querySelectorAll(":scope > p");
    for (var i = 0; i < ps.length; i++) {
      var t = (ps[i].textContent || "").trim();
      if (t.length < 60) continue;
      if (ps[i].children.length === 1 && ps[i].firstElementChild.tagName === "EM" && ps[i].firstElementChild.textContent.trim() === t) continue;
      first = ps[i];
      break;
    }
    if (!first) return;
    var box = document.createElement("span");
    box.className = "wotr-page-icon";
    box.setAttribute("aria-hidden", "true");
    var img = document.createElement("img");
    img.src = SITE + p;
    img.width = 96;
    img.height = 96;
    img.alt = "";
    img.decoding = "async";
    box.appendChild(img);
    first.insertBefore(box, first.firstChild);
  }
  // A hover preview wears its page's icon in its top-right corner (Isaac, 2026-12-05). Quartz adds
  // each preview to the body once, as div#popover-<pathname>, and shows it again after.
  function popIcon(pop) {
    if (!icons || pop.querySelector(".wotr-pop-icon")) return;
    var inner = pop.querySelector(".popover-inner");
    if (!inner || inner.getAttribute("data-content-type") !== "text/html") return;
    var base = siteBase();
    var k = keyOf(decode(pop.id.slice("popover-".length)));
    if (base && k.indexOf(base) === 0) k = k.slice(base.length);
    var p = icons[k] || icons[k + "/index"] || icons[k ? k + "/index" : "index"];
    if (!p) return;
    var img = document.createElement("img");
    img.className = "wotr-pop-icon";
    img.src = SITE + p;
    img.width = 32;
    img.height = 32;
    img.alt = "";
    pop.appendChild(img);
    pop.classList.add("wotr-has-icon");
  }
  function watchPops() {
    if (typeof MutationObserver === "undefined" || !document.body || document.body.wotrPops) return;
    document.body.wotrPops = true;
    new MutationObserver(function (records) {
      records.forEach(function (r) {
        r.addedNodes.forEach(function (n) {
          if (n.nodeType !== 1 || !n.classList.contains("popover") || n.id.indexOf("popover-") !== 0) return;
          if (icons) popIcon(n);
          else { linkIcons(); setTimeout(function () { popIcon(n); }, 400); }
        });
      });
    }).observe(document.body, { childList: true });
  }
  // On the first page of a visit Quartz's explorer scrolls its open page into view, and with it the
  // whole window, past the banner. Give it a place to start instead, then bring the open page into
  // view inside the explorer's own list only.
  var firstTree = false;
  try {
    if (sessionStorage.getItem("explorerScrollTop") === null) { sessionStorage.setItem("explorerScrollTop", "0"); firstTree = true; }
  } catch (e) { firstTree = false; }
  function showActive() {
    var a = document.querySelector(".explorer-content a.active");
    if (!a) return false;
    for (var box = a.parentElement; box && !box.classList.contains("sidebar"); box = box.parentElement) {
      var o = getComputedStyle(box).overflowY;
      if ((o === "auto" || o === "scroll") && box.scrollHeight > box.clientHeight) {
        var top = a.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
        if (top > box.scrollTop + box.clientHeight - 32) box.scrollTop = Math.max(0, top - box.clientHeight / 3);
        return true;
      }
    }
    return true;
  }

  // the explorer draws its tree after the page's own work: mark it again each time it does
  var watch = null;
  function watchExplorer() {
    if (watch) watch.disconnect();
    if (typeof MutationObserver === "undefined") return;
    var queued = false;
    watch = new MutationObserver(function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; marks(); if (firstTree && showActive()) firstTree = false; });
    });
    document.querySelectorAll(".explorer-content").forEach(function (box) { watch.observe(box, { childList: true, subtree: true }); });
  }

  // ---------------------------------------------------------------- skill trees
  function treeOf(el) { return el.closest(".wotr-tree"); }
  function light(tree, id) {
    var on = {};
    var paths = tree.querySelectorAll("path.link");
    if (id) {
      on[id] = true;
      // the whole road: back to the roots and on to the leaves
      var up = [id], down = [id], k;
      while (up.length) {
        k = up.pop();
        paths.forEach(function (p) { var a = p.getAttribute("data-a"); if (p.getAttribute("data-b") === k && !on[a]) { on[a] = true; up.push(a); } });
      }
      var seen = {}; seen[id] = true;
      while (down.length) {
        k = down.pop();
        paths.forEach(function (p) { var b = p.getAttribute("data-b"); if (p.getAttribute("data-a") === k && !seen[b]) { seen[b] = true; on[b] = true; down.push(b); } });
      }
    }
    tree.querySelectorAll(".node").forEach(function (n) { n.classList.toggle("is-lit", !!on[n.getAttribute("data-id")] && n.getAttribute("data-id") !== id); });
    paths.forEach(function (p) { p.classList.toggle("is-lit", !!(on[p.getAttribute("data-a")] && on[p.getAttribute("data-b")])); });
  }
  function read(node) {
    var tree = treeOf(node);
    var box = tree && tree.querySelector(".tree-read");
    if (!box) return;
    tree.querySelectorAll(".node").forEach(function (n) { n.classList.toggle("is-chosen", n === node); n.removeAttribute("aria-current"); });
    node.setAttribute("aria-current", "true");
    box.textContent = "";
    var name = document.createElement("span");
    name.className = "tr-name";
    name.textContent = node.getAttribute("data-name") || "";
    box.appendChild(name);
    var text = document.createElement("p");
    text.className = "tr-text";
    text.textContent = node.getAttribute("data-desc") || "";
    box.appendChild(text);
    var href = node.getAttribute("href");
    if (href) {
      var go = document.createElement("a");
      go.className = "tr-go internal";
      go.href = href;
      go.textContent = "Open the page";
      box.appendChild(go);
    }
    box.hidden = false;
  }
  document.addEventListener("mouseover", function (ev) {
    var n = ev.target.closest && ev.target.closest(".wotr-tree .node");
    if (n) light(treeOf(n), n.getAttribute("data-id"));
  });
  document.addEventListener("mouseout", function (ev) {
    var t = ev.target.closest && ev.target.closest(".wotr-tree .tree");
    if (t && !(ev.relatedTarget && t.contains(ev.relatedTarget))) light(treeOf(t), null);
  });
  document.addEventListener("focusin", function (ev) {
    var n = ev.target.closest && ev.target.closest(".wotr-tree .node");
    if (n) light(treeOf(n), n.getAttribute("data-id"));
  });
  document.addEventListener("focusout", function (ev) {
    var n = ev.target.closest && ev.target.closest(".wotr-tree .node");
    if (n && !(ev.relatedTarget && ev.relatedTarget.closest && ev.relatedTarget.closest(".wotr-tree .node"))) light(treeOf(n), null);
  });
  document.addEventListener("keydown", function (ev) {
    var n = ev.target.closest && ev.target.closest(".wotr-tree span.node");
    if (n && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); read(n); }
  });

  // ---------------------------------------------------------------- clicks
  document.addEventListener("click", function (ev) {
    var t = ev.target;
    if (!t.closest) return;
    var tm = t.closest(".wotr-textmode");
    if (tm) {
      var next = root.getAttribute("data-wotr-text") === "pixel" ? "serif" : "pixel";
      put(KEY_TEXT, next);
      setText(next);
      return;
    }
    var n = t.closest(".wotr-tree .node");
    if (n && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey) {
      ev.preventDefault();
      ev.stopPropagation();
      read(n);
      return;
    }
    var g = t.closest(".wotr-graph-box [data-href]");
    if (g) {
      ev.preventDefault();
      go(g.getAttribute("data-href"));
    }
  });
  function go(href) {
    var url = new URL(href, location.href);
    if (typeof window.spaNavigate === "function") window.spaNavigate(url, false);
    else location.assign(url.href);
  }

  // ---------------------------------------------------------------- tables: each cell carries its column's name
  function tables() {
    document.querySelectorAll("article table").forEach(function (tbl) {
      var names = Array.prototype.map.call(tbl.querySelectorAll("thead th"), function (th) { return (th.textContent || "").trim(); });
      if (!names.length) return;
      tbl.querySelectorAll("tbody tr").forEach(function (tr) {
        Array.prototype.forEach.call(tr.children, function (td, i) { if (names[i]) td.setAttribute("data-label", names[i]); });
      });
    });
  }

  // ---------------------------------------------------------------- the pixel graph: this page and its neighbors
  var SVG = "http://www.w3.org/2000/svg";
  function el(name, attrs, parent) {
    var e = document.createElementNS(SVG, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  // the mock's slots: the page in the middle, its neighbors around it, each label at the panel's edge
  // [x, y, label x, label y, anchor, row]. The roomiest come first, and the longest names take them.
  var SLOTS = [
    [118, 24, 118, 12, "middle", "top"], [46, 46, 6, 34, "start", "up"], [190, 46, 230, 34, "end", "up"],
    [26, 112, 6, 128, "start", "mid"], [210, 112, 230, 128, "end", "mid"], [40, 160, 6, 178, "start", "low"],
    [206, 164, 230, 180, "end", "low"], [132, 162, 132, 180, "middle", "low"]
  ];
  var HERE = [118, 92, 118, 110, "middle", "here"];
  var JOIN = /^(?:of|and|in|on|the|to|a|an|at|for|by|with|from|—|–|-|&)$/i;
  // a name cut to fit its slot: first a name of its own (whole words that stop at a joining word or a
  // comma, "Sealed Charter"), then whole words and a stop, a short word keeping a stem of the next
  // ("Black Con."), and only a name of one long word is cut inside it
  function short(name, n) {
    name = name.replace(/^The\s+/, "");
    if (name.length <= n) return name;
    var w = name.split(/\s+/), keep = [], natural = "";
    for (var i = 0; i < w.length; i++) {
      var t = keep.concat(w[i]).join(" ").replace(/[,;:]$/, "");
      if (t.length > n) break;
      keep.push(w[i]);
      if (!JOIN.test(w[i]) && (/[,;:]$/.test(w[i]) || JOIN.test(w[i + 1] || ""))) natural = t;
    }
    if (natural.length >= 5) return natural;
    if (!keep.length) return w[0].slice(0, n - 1) + ".";
    while (keep.length > 1 && JOIN.test(keep[keep.length - 1])) keep.pop();
    var head = keep.join(" ").replace(/[,;:]$/, ""), next = w[keep.length] || "";
    if (keep.length === 1 && head.length < 6 && next.length >= 6 && !JOIN.test(next) && head.length + 5 <= n) return head + " " + next.slice(0, 3) + ".";
    return head + ".";
  }
  function graph() {
    var box = document.querySelector(".wotr-graph-box");
    if (!box || typeof fetchData === "undefined") return;
    var here = slugHere();
    fetchData.then(function (data) {
      var idx = (data && data.content) || data || {};
      var me = idx[here];
      if (!me || !document.body.contains(box)) return;
      var linksOf = function (s) { return (idx[s] && idx[s].links) || []; };
      // the front page links to everything: it is no one's neighbor
      var plain = function (s) { return idx[s] && s !== here && s !== "index"; };
      var out = linksOf(here).filter(plain);
      var back = Object.keys(idx).filter(function (s) { return plain(s) && linksOf(s).indexOf(here) !== -1; });
      // the page's own links and the pages that link to it, taken in turn
      var seen = {}, ids = [];
      for (var i = 0; ids.length < SLOTS.length && (i < out.length || i < back.length); i++) {
        [out[i], back[i]].forEach(function (s) { if (s && !seen[s] && ids.length < SLOTS.length) { seen[s] = true; ids.push(s); } });
      }
      var svg = el("svg", { viewBox: "0 0 236 188", role: "img", "aria-label": "Pages joined to this one", "shape-rendering": "crispEdges" });
      var pos = {}; pos[here] = HERE;
      var title = function (s) { return (idx[s].title || s).replace(/^The\s+/, ""); };
      ids.slice().sort(function (a, b) { return title(b).length - title(a).length; }).forEach(function (s, i) { pos[s] = SLOTS[i]; });
      var edges = [];
      ids.forEach(function (s) { edges.push([here, s]); });
      ids.forEach(function (a, i) {
        ids.slice(i + 1).forEach(function (b) {
          if (linksOf(a).indexOf(b) !== -1 || linksOf(b).indexOf(a) !== -1) edges.push([a, b]);
        });
      });
      var lines = edges.map(function (e) {
        var a = pos[e[0]], b = pos[e[1]];
        return { a: e[0], b: e[1], el: el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], "class": "g-edge" }, svg) };
      });
      var nodes = [here].concat(ids).map(function (s) {
        var p = pos[s], big = s === here, z = big ? 10 : 6;
        var g = el("g", { "class": "g-node" + (big ? " is-here" : ""), "data-s": s }, svg);
        if (!big) {
          g.setAttribute("data-href", rel(here, s));
          g.setAttribute("tabindex", "0");
          g.setAttribute("role", "link");
          g.setAttribute("aria-label", idx[s].title || s);
        }
        if (big) el("rect", { x: p[0] - z / 2, y: p[1] - z / 2, width: z, height: z, "class": "pulse" }, g);
        el("rect", { x: p[0] - z / 2, y: p[1] - z / 2, width: z, height: z }, g);
        el("text", { x: p[2], y: p[3], "text-anchor": p[4] }, g);
        var full = el("title", {}, g);
        full.textContent = idx[s].title || s;
        return g;
      });
      function lit(s) {
        var on = {};
        lines.forEach(function (l) {
          var hit = !!s && (l.a === s || l.b === s);
          l.el.classList.toggle("is-lit", hit);
          if (hit) { on[l.a] = true; on[l.b] = true; }
        });
        nodes.forEach(function (g) { var k = g.getAttribute("data-s"); g.classList.toggle("is-lit", !!on[k] && k !== s); });
      }
      nodes.forEach(function (g) {
        g.addEventListener("mouseenter", function () { lit(g.getAttribute("data-s")); });
        g.addEventListener("focus", function () { lit(g.getAttribute("data-s")); });
        g.addEventListener("mouseleave", function () { lit(null); });
        g.addEventListener("blur", function () { lit(null); });
        g.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && g.getAttribute("data-href")) go(g.getAttribute("data-href")); });
      });
      box.textContent = "";
      svg.style.visibility = "hidden";
      box.appendChild(svg);
      box.removeAttribute("aria-hidden");
      // each label as long as its row has room for, measured in the face it is drawn in
      (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () {
        var row = {};
        nodes.forEach(function (g) {
          var s = g.getAttribute("data-s"), p = pos[s];
          (row[p[5]] = row[p[5]] || {})[p[4]] = { t: g.querySelector("text"), name: idx[s].title || s };
        });
        var r = function (k, a) { return (row[k] || {})[a]; };
        fit(r("top", "middle"), 170);
        fit(r("here", "middle"), 160);
        share([r("up", "start"), r("up", "end")]);
        share([r("mid", "start"), r("mid", "end")]);
        var w = share([r("low", "start"), r("low", "middle"), r("low", "end")]), M = r("low", "middle");
        // the middle label sits under its node, or as near it as its neighbors leave room for
        if (M) M.t.setAttribute("x", Math.round(Math.min(Math.max(132, 18 + w[0] + w[1] / 2), 218 - w[2] - w[1] / 2)));
        svg.style.visibility = "";
      });
    }).catch(function () {});
  }
  // the labels of one row across the panel's 224 px, two letters apart: the longest gives way first
  function share(list) {
    var w = list.map(function (l) { return fit(l, 224); });
    var gaps = 12 * (list.filter(Boolean).length - 1);
    for (var g = 0; g < 60 && w[0] + w[1] + (w[2] || 0) + gaps > 224; g++) {
      var i = w.indexOf(Math.max.apply(null, w));
      w[i] = fit(list[i], w[i] - 4);
    }
    return w;
  }
  // a label cut down until it fits; its width (letters at 5.4 px when the panel is not laid out)
  function fit(l, max) {
    if (!l) return 0;
    var full = l.name.replace(/^The\s+/, ""), t = l.t;
    var w = function () { return t.getComputedTextLength() || t.textContent.length * 5.4; };
    t.textContent = full;
    for (var n = full.length - 1; n >= 4 && w() > max; n--) t.textContent = short(l.name, n);
    return w();
  }

  // ---------------------------------------------------------------- the tools (rust/site/PIXEL-UI.md)
  // a page's ```wotr-tool block is a .wotr-widget; its tool is static/wotr/tools/<name>.js beside
  // this script, an ES module whose mount(el, opts) draws into el in the kit's classes and may
  // hand back an object whose unmount() runs as the reader leaves the page, while it is still there
  var TOOLS = me && me.src ? me.src.replace(/[^/]*$/, "tools/") : "";
  var mounted = [];
  function drop(h) {
    try { h.unmount(); } catch (e) { if (window.console) console.error(e); }
  }
  function untools() {
    mounted.splice(0).forEach(drop);
  }
  function tools() {
    untools();
    if (!TOOLS) return;
    Array.prototype.forEach.call(document.querySelectorAll(".wotr-widget[data-tool]:not([data-state])"), function (el) {
      var name = el.getAttribute("data-tool") || "";
      if (!/^[a-z0-9-]+$/.test(name)) return;
      var opts = {};
      try { opts = JSON.parse(el.getAttribute("data-opts") || "{}") || {}; } catch (e) { opts = {}; }
      el.setAttribute("data-state", "loading");
      import(TOOLS + name + ".js").then(function (m) {
        if (typeof m.mount !== "function") throw new Error("the tool " + name + " has no mount()");
        // the reader may have left while it loaded
        return el.isConnected ? m.mount(el, opts) : null;
      }).then(function (h) {
        el.setAttribute("data-state", "ready");
        if (h && typeof h.unmount === "function") {
          if (el.isConnected) mounted.push(h);
          else drop(h);
        }
      }).catch(function (e) {
        el.setAttribute("data-state", "failed");
        if (window.console) console.error(e);
      });
    });
  }

  // a page's figures (.wotr-fx, the explainers and charts) wake from static/wotr/diagrams.js beside
  // this script, an ES module whose mount(document) starts them and whose unmount() lets them go
  var FX = me && me.src ? me.src.replace(/[^/]*$/, "diagrams.js") : "";
  var fxmod = null;
  function figures() {
    if (!FX || !document.querySelector(".wotr-fx")) return;
    import(FX).then(function (m) { fxmod = m; m.mount(document); }).catch(function (e) { if (window.console) console.error(e); });
  }
  function unfigures() {
    if (!fxmod) return;
    try { fxmod.unmount(); } catch (e) { if (window.console) console.error(e); }
  }

  // every strip that scrolls sideways takes arrow buttons from static/wotr/scroll.js beside this
  // script, an ES module like diagrams.js
  var SCROLL = me && me.src ? me.src.replace(/[^/]*$/, "scroll.js") : "";
  var STRIPS = ".table-container, .tree-scroll, .chart-scroll, .wd-scroll, [data-scroll]";
  var scrollmod = null;
  function scrollers() {
    if (!SCROLL || !document.querySelector(STRIPS)) return;
    import(SCROLL).then(function (m) { scrollmod = m; m.mount(document); }).catch(function (e) { if (window.console) console.error(e); });
  }
  function unscrollers() {
    if (!scrollmod) return;
    try { scrollmod.unmount(); } catch (e) { if (window.console) console.error(e); }
  }

  // the pixel maps (figure.wotr-map) pan, zoom and show their places from static/wotr/maps.js
  var MAPS = me && me.src ? me.src.replace(/[^/]*$/, "maps.js") : "";
  var mapmod = null;
  function maps() {
    if (!MAPS || !document.querySelector("figure.wotr-map")) return;
    import(MAPS).then(function (m) { mapmod = m; m.mount(document); }).catch(function (e) { if (window.console) console.error(e); });
  }
  function unmaps() {
    if (!mapmod) return;
    try { mapmod.unmount(); } catch (e) { if (window.console) console.error(e); }
  }

  // A long title must stay inside its banner. On the wide layout the words sit in a fixed box,
  // so the title steps down the title face's crisp sizes (a 9px grid) until the words fit.
  var FIT = [54, 45, 36, 27, 18];
  function spills(w, t) {
    var top = w.firstElementChild.getBoundingClientRect().top;
    var pad = parseFloat(getComputedStyle(w).paddingTop) || 0;
    return top < w.getBoundingClientRect().top + pad - 1 || (t.clientWidth > 0 && t.scrollWidth > t.clientWidth + 1);
  }
  function fitTitles() {
    Array.prototype.forEach.call(document.querySelectorAll(".wotr-px .wotr-words, .wotr-banner .wotr-words"), function (w) {
      var t = w.querySelector(".wt");
      if (!t || !w.firstElementChild) return;
      t.style.fontSize = t.style.lineHeight = t.style.overflowWrap = "";
      if (getComputedStyle(w).position !== "absolute") return;
      t.style.overflowWrap = "normal";
      var size = parseFloat(getComputedStyle(t).fontSize);
      for (var i = 0; i < FIT.length && spills(w, t); i++) {
        if (FIT[i] >= size) continue;
        t.style.fontSize = t.style.lineHeight = FIT[i] + "px";
      }
      t.style.overflowWrap = spills(w, t) ? "anywhere" : "";
    });
  }
  var fitting = 0;
  window.addEventListener("resize", function () {
    if (fitting) return;
    fitting = requestAnimationFrame(function () { fitting = 0; fitTitles(); });
  });

  document.addEventListener("nav", function () {
    setText(root.getAttribute("data-wotr-text") === "pixel" ? "pixel" : "serif");
    discover();
    marks();
    watchExplorer();
    watchPops();
    pageIcon();
    tables();
    graph();
    tools();
    figures();
    scrollers();
    maps();
    fitTitles();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTitles);
  });

  document.addEventListener("prenav", function () {
    untools();
    unfigures();
    unscrollers();
    unmaps();
  });
})();
