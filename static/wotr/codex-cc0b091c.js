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
    [118, 24, 118, 12, "middle", "top"], [46, 56, 6, 44, "start", "up"], [190, 56, 230, 44, "end", "up"],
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
      // Quartz links to "shelf/" but stores the page as "shelf/index".
      function linksOf(s) {
        return (idx[s].links || []).map(function (k) { return k.endsWith("/") ? k + "index" : k; });
      }
      function plain(s) { return s !== here && s !== "index" && Object.hasOwn(idx, s); }
      var out = new Set(linksOf(here).filter(plain));
      var back = new Set(Object.keys(idx).filter(function (s) { return plain(s) && linksOf(s).includes(here); }));
      var all = Array.from(new Set([...out, ...back]));
      function name(s) { return idx[s].title || s; }
      function href(s) { return rel(here, s) + (s.endsWith("/index") ? "/" : ""); }
      function direction(s) {
        if (out.has(s) && back.has(s)) return "Links both ways";
        return out.has(s) ? "This page links to it" : "Links to this page";
      }

      // The Way In's "Next door" trail and First Steps. Rank only actual neighbors.
      var trail = ["a-traveler's-first-evening", "the-world-in-one-page", "the-nine-realms",
        "the-war-and-the-binding", "meeting-the-peoples", "where-to-go-next"]
        .map(function (k) { return "the-way-in/" + k; });
      var step = trail.indexOf(here);
      function kind(s) {
        if (here === "the-way-in/index" && s === trail[0] && out.has(s)) return "Next step";
        if (step >= 0 && s === trail[step + 1] && out.has(s)) return "Next step";
        if (step > 0 && s === trail[step - 1]) return "Previous step";
        if (s === "the-magic-system/first-steps/one-exchange,-annotated") return "Example";
        if ((idx[s].tags || []).includes("first-steps")) return "First steps";
        return "Related";
      }
      var order = ["Next step", "Previous step", "Example", "First steps", "Related"];
      function rank(a, b) { return order.indexOf(kind(a)) - order.indexOf(kind(b)); }
      all.sort(function (a, b) { return rank(a, b) || name(a).localeCompare(name(b), "en"); });

      // Mix incoming and outgoing links within each rank in the compact preview.
      var ids = [], from = Array.from(out), to = Array.from(back);
      for (var i = 0; i < Math.max(from.length, to.length); i++) {
        if (from[i]) ids.push(from[i]);
        if (to[i]) ids.push(to[i]);
      }
      ids = Array.from(new Set(ids)).sort(rank).slice(0, SLOTS.length);

      box.textContent = "";
      box.removeAttribute("aria-hidden");
      var heading = box.parentElement.querySelector("h3");
      if (heading) heading.textContent = "Page links";
      function add(parent, tag, cls, text) {
        var node = document.createElement(tag);
        node.className = cls;
        if (text) node.textContent = text;
        parent.appendChild(node);
        return node;
      }
      add(box, "p", "g-note", "Mentions only. See the Relationship Web for character ties.");
      if (!all.length) {
        add(box, "p", "g-note", "No linked pages.");
        return;
      }
      var actions = add(box, "div", "g-actions");
      var open = add(actions, "button", "px-btn g-all", "All links (" + all.length + ")");
      var toggle = add(actions, "button", "px-btn g-toggle", "Preview");
      toggle.type = "button";
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-controls", "g-preview");
      toggle.addEventListener("click", function () {
        var expanded = toggle.getAttribute("aria-expanded") === "true";
        toggle.setAttribute("aria-expanded", String(!expanded));
        box.classList.toggle("g-expanded", !expanded);
      });
      open.type = "button";
      open.setAttribute("aria-haspopup", "dialog");
      open.addEventListener("click", function () {
        var dialog = add(box, "dialog", "px-dialog g-links");
        dialog.setAttribute("aria-labelledby", "g-heading");
        var head = add(dialog, "div", "g-head");
        add(head, "h3", "", "Page links").id = "g-heading";
        var close = add(head, "button", "px-btn", "Close");
        close.type = "button";
        close.addEventListener("click", function () { dialog.close(); });
        dialog.addEventListener("close", function () { dialog.remove(); });
        add(dialog, "p", "g-here", name(here));
        var label = add(dialog, "label", "g-search", "Search by title");
        var search = add(label, "input", "px-input");
        search.type = "search";
        search.autofocus = true;
        var count = add(dialog, "div", "g-count");
        count.setAttribute("role", "status");
        var list = add(dialog, "ul", "g-list");
        list.style.maxHeight = (all.length * 96) + "px";
        var rows = all.map(function (s) {
          var row = add(list, "li", "");
          var a = add(row, "a", "", name(s));
          a.href = href(s);
          add(a, "span", "", kind(s) + " · " + direction(s));
          return row;
        });
        function filter() {
          var query = search.value.trim().toLowerCase(), total = 0;
          rows.forEach(function (row, i) {
            row.hidden = !name(all[i]).toLowerCase().includes(query);
            if (!row.hidden) total++;
          });
          list.scrollTop = 0;
          count.textContent = total ? total + " of " + all.length + (all.length === 1 ? " page" : " pages") : "No matches. Try another title.";
        }
        filter();
        search.addEventListener("input", filter);
        dialog.addEventListener("keydown", function (ev) {
          if (ev.isComposing || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
          var key = ev.key, input = ev.target === search;
          if (key === "Escape" && search.value) {
            ev.preventDefault();
            search.value = "";
            filter();
            search.focus();
            return;
          }
          if (!input && !list.contains(ev.target)) return;
          if (key !== "ArrowDown" && key !== "ArrowUp" &&
              (input || (key !== "Home" && key !== "End"))) return;
          ev.preventDefault();
          var links = Array.from(list.querySelectorAll("li:not([hidden]) a"));
          var i = links.indexOf(ev.target);
          if (key === "Home") i = 0;
          else if (key === "End" || (input && key === "ArrowUp")) i = links.length - 1;
          else i += key === "ArrowDown" ? 1 : -1;
          (links[i] || search).focus();
        });
        list.addEventListener("click", function (ev) {
          if (ev.target.closest("a") && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey && !ev.altKey) dialog.close();
        });
        dialog.showModal();
      });

      var svg = el("svg", { id: "g-preview", viewBox: "0 0 236 188", role: "group", "aria-label": "Link preview for " + name(here), "shape-rendering": "crispEdges" });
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
          g.setAttribute("data-href", href(s));
          g.setAttribute("tabindex", "0");
          g.setAttribute("role", "link");
          g.setAttribute("aria-label", name(s) + ", " + kind(s) + ", " + direction(s));
          el("circle", { cx: p[0], cy: p[1], r: 16, fill: "transparent" }, g);
        }
        if (big) el("rect", { x: p[0] - z / 2, y: p[1] - z / 2, width: z, height: z, "class": "pulse" }, g);
        el("rect", { x: p[0] - z / 2, y: p[1] - z / 2, width: z, height: z }, g);
        el("text", { x: p[2], y: p[3], "text-anchor": p[4] }, g);
        var full = el("title", {}, g);
        full.textContent = big ? name(s) : g.getAttribute("aria-label");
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
        g.addEventListener("mouseleave", function () { lit(null); });
        if (!g.hasAttribute("data-href")) return;
        g.addEventListener("focus", function () { lit(g.getAttribute("data-s")); });
        g.addEventListener("blur", function () { lit(null); });
        g.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && g.getAttribute("data-href")) go(g.getAttribute("data-href")); });
      });
      svg.style.visibility = "hidden";
      box.appendChild(svg);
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
    if (slugHere() === "factions,-bloodlines--and--institutions/houses-and-bloodlines/how-houses-work/index") {
      var hash = location.hash === "#how-to-read-it" ? "#houses-reading-order" :
        location.hash === "#see-also" ? "#houses-comparisons" : "#how-houses-work";
      location.replace(toRoot(slugHere()) + "factions,-bloodlines--and--institutions/houses-and-bloodlines/" + location.search + hash);
      return;
    }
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

;(() => {
  "use strict";
  const narrow = matchMedia("(width < 1200px)");
  const phone = matchMedia("(max-width: 800px)");
  const last = "wotr-reader-last";
  const off = "wotr-reader-off";
  let session;

  // Keep Quartz's own toggle, permalink IDs and keyboard links. Its generated
  // outline can skip subheadings, and its list ID is shared with the explorer.
  function contents(article, heads, signal) {
    const toc = document.querySelector("#quartz-body > .right > .toc");
    if (!toc) return;
    const toggle = toc.querySelector(".toc-header");
    const list = toc.querySelector(".toc-content");
    const rail = toc.parentElement;
    // Let the list open over the page without pushing the reader to a different section.
    const dock = document.createElement("div");
    dock.className = "reader-dock";
    const links = new Map([...list.querySelectorAll("a[data-for]")].map(a => [a.dataset.for, a]));
    list.id = "wotr-article-sections";
    toggle.setAttribute("aria-controls", list.id);
    toggle.querySelector("h3").textContent = "Contents";
    toc.setAttribute("role", "navigation");
    toc.setAttribute("aria-label", "Article contents");
    toc.classList.add("reader-toc");

    const end = list.querySelector(".overflow-end");
    for (const h of heads) {
      let link = links.get(h.id);
      if (!link) {
        link = document.createElement("a");
        link.dataset.for = h.id;
        link.textContent = h.textContent.trim();
        const item = document.createElement("li");
        item.className = "depth-" + Math.max(0, Number(h.tagName[1]) - 2);
        item.append(link);
        links.set(h.id, link);
      }
      link.href = "#" + encodeURIComponent(h.id);
      list.insertBefore(link.parentElement, end);
    }
    function place() {
      if (narrow.matches) {
        article.before(dock);
        dock.append(toc);
      } else {
        rail.prepend(toc);
        dock.remove();
      }
      toggle.classList.toggle("collapsed", narrow.matches);
      list.classList.toggle("collapsed", narrow.matches);
      toggle.setAttribute("aria-expanded", String(!narrow.matches));
    }
    place();
    narrow.addEventListener("change", place, {signal});
    signal.addEventListener("abort", () => {
      rail.prepend(toc);
      dock.remove();
    });
    function dismiss(event) {
      if (narrow.matches && !list.classList.contains("collapsed") && !toc.contains(event.target))
        toggle.click();
    }
    document.addEventListener("pointerdown", dismiss, {signal});
    document.addEventListener("focusin", dismiss, {signal});
    toc.addEventListener("keydown", event => {
      if (event.key === "Escape" && !list.classList.contains("collapsed")) {
        toggle.click();
        toggle.focus({preventScroll: true});
      }
    }, {signal});
    toc.addEventListener("click", event => {
      if (toggle.contains(event.target) && !list.classList.contains("collapsed")) {
        if (narrow.matches) {
          const top = dock.getBoundingClientRect().top;
          dock.style.setProperty("--reader-top", Math.max(0, top) + "px");
        }
        const active = list.querySelector("[aria-current]");
        if (active) list.scrollTop = active.offsetTop - list.clientHeight / 3;
      }
      const link = event.target.closest("a[data-for]");
      if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const target = document.getElementById(link.dataset.for);
      if (!target) return;
      if (narrow.matches) toggle.click();
      target.tabIndex = -1;
      target.focus({preventScroll: true});
      // Quartz handles the fragment and history after this event bubbles up.
    }, {signal});
    return {toc, links, list};
  }

  function readingPlace(slug, heads, nav, signal) {
    if (typeof fetchData === "undefined") return;
    const box = document.createElement("div");
    box.className = "reader-place";
    const note = document.createElement("span");
    const button = document.createElement("button");
    button.type = "button";
    box.append(note, button);
    (nav?.toc || document.querySelector("#quartz-body > .right")).append(box);
    signal.addEventListener("abort", () => box.remove());
    let page, previous, current;
    function storageFailed() {
      note.textContent = "Reading place unavailable on this device.";
      button.hidden = true;
    }
    function preference() {
      const enabled = localStorage.getItem(off) !== "1";
      note.textContent = enabled ? "Reading place on this device" : "Reading place is off";
      button.textContent = enabled ? "Clear and turn off" : "Save my place";
      return enabled;
    }
    function save() {
      if (!page || signal.aborted || slug === "start-here") return;
      const section = current?.id || "";
      if (section === previous) return;
      try {
        if (localStorage.getItem(off) === "1") return;
        localStorage.setItem(last, JSON.stringify({slug, title: page.title, section}));
        previous = section;
      } catch { storageFailed(); }
    }
    button.addEventListener("click", () => {
      try {
        if (preference()) {
          localStorage.setItem(off, "1");
          localStorage.removeItem(last);
          box.querySelector("a")?.remove();
        } else localStorage.removeItem(off);
        previous = undefined;
        if (preference()) save();
      } catch { storageFailed(); }
    }, {signal});
    window.addEventListener("storage", event => {
      if (event.key === off || event.key === last || event.key === null) {
        box.querySelector("a")?.remove();
        try { preference(); } catch { storageFailed(); }
      }
    }, {signal});

    // Use the same public index promise as the graph. Never render a stored
    // title or use an unverified path from another page on the origin.
    fetchData.then(data => {
      if (signal.aborted) return;
      const index = data.content || data;
      if (!Object.hasOwn(index, slug)) { box.remove(); return; }
      page = index[slug];
      if (!preference()) return;
      let saved;
      try { saved = JSON.parse(localStorage.getItem(last)); } catch { /* Start fresh. */ }
      if (typeof saved?.slug === "string" && Object.hasOwn(index, saved.slug) && typeof saved.section === "string" &&
          (slug === "start-here" || (saved.slug === slug && saved.section && !location.hash))) {
        const link = document.createElement("a");
        const same = saved.slug === slug;
        const target = same && heads.find(h => h.id === saved.section);
        if (!same || target) {
          const base = document.body.dataset.basepath || "";
          link.href = (same ? "" : base + "/" + saved.slug.split("/").map(encodeURIComponent).join("/")) +
            (saved.section ? "#" + encodeURIComponent(saved.section) : "");
          link.textContent = "Continue reading · " + (target ? target.textContent.trim() : index[saved.slug].title);
          box.prepend(link);
          if (same) {
            link.dataset.for = target.id;
            if (!current) previous = "";
          }
        }
      }
      save();
    }).catch(storageFailed);

    // A binary search avoids measuring every heading on each scroll frame.
    let frame = 0;
    function update() {
      frame = 0;
      const line = Math.max(88, innerHeight * 0.2);
      let lo = 0, hi = heads.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (heads[mid].getBoundingClientRect().top <= line) lo = mid + 1;
        else hi = mid;
      }
      let next = heads[lo - 1];
      if (scrollY + innerHeight >= document.documentElement.scrollHeight - 2) {
        const target = heads.find(h => "#" + encodeURIComponent(h.id) === location.hash);
        next = target && target.getBoundingClientRect().top >= 0 ? target : heads.at(-1);
      }
      if (current === next) return;
      nav?.links.get(current?.id)?.removeAttribute("aria-current");
      current = next;
      const active = nav?.links.get(current?.id);
      if (active) {
        active.setAttribute("aria-current", "location");
        if (!narrow.matches && !nav.list.matches(":focus-within,:hover"))
          nav.list.scrollTop = active.offsetTop - nav.list.clientHeight / 3;
      }
      save();
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(update); }
    window.addEventListener("scroll", schedule, {signal, passive: true});
    window.addEventListener("resize", schedule, {signal});
    signal.addEventListener("abort", () => cancelAnimationFrame(frame));
    // Quartz scrolls before the new article has its tables and phone rail.
    // Recheck a deep link after those changes, including on a direct visit.
    const anchor = heads.find(h => "#" + encodeURIComponent(h.id) === location.hash);
    if (anchor) {
      anchor.scrollIntoView({behavior: "instant"});
      document.fonts.ready.then(() => {
        if (!signal.aborted && Math.abs(anchor.getBoundingClientRect().top) < innerHeight)
          anchor.scrollIntoView({behavior: "instant"});
      });
    }
    update();
  }

  function opening(body, signal) {
    const tree = body.querySelector(":scope > .wotr-px + .wotr-tree");
    if (!tree) return;
    const banner = tree.previousElementSibling;
    let after = tree;
    while (after.nextElementSibling?.matches("blockquote,p,ul,ol")) after = after.nextElementSibling;
    if (after === tree) return;
    function place() { (phone.matches ? after : banner).after(tree); }
    place();
    phone.addEventListener("change", place, {signal});
    signal.addEventListener("abort", () => banner.after(tree));
  }

  function tables(body, signal) {
    for (const table of body.querySelectorAll(".table-container > table")) {
      const columns = [...table.querySelectorAll("thead th")];
      if (!columns.some(th => th.textContent.trim())) continue;
      const container = table.parentElement;
      columns.forEach(th => th.scope = "col");
      container.setAttribute("role", "region");
      container.setAttribute("aria-label", columns.map(th => th.textContent.trim()).filter(Boolean).join(", "));
      container.tabIndex = 0;
      const control = document.createElement("button");
      control.type = "button";
      control.className = "reader-table";
      control.textContent = "Full table";
      control.addEventListener("click", () => {
        const full = container.classList.toggle("reader-grid");
        control.textContent = full ? "Stack rows" : "Full table";
        container.scrollTo(0, 0);
      }, {signal});
      container.before(control);
      signal.addEventListener("abort", () => control.remove());
    }
  }

  document.addEventListener("prenav", () => session?.abort());
  document.addEventListener("nav", () => {
    session?.abort();
    const article = document.querySelector("#quartz-body > .center > article");
    const body = article?.querySelector(":scope > .markdown-rendered");
    const heads = body && [...body.querySelectorAll(":is(h1,h2,h3,h4,h5,h6)[id]")];
    if (!heads?.length || document.body.dataset.slug === "factions,-bloodlines--and--institutions/houses-and-bloodlines/how-houses-work/index") return;
    session = new AbortController();
    const {signal} = session;
    opening(body, signal);
    tables(body, signal);
    const nav = contents(article, heads, signal);
    readingPlace(document.body.dataset.slug, heads, nav, signal);
  });
})();
