// The pixel maps (figure.wotr-map, drawn by rust/site/src/pixels/maps.rs): pan and zoom, a card
// for the place under the pointer, the water's glint and one cloud shadow crossing the sheet.
// Without this script a map is still a whole picture whose places are links. An ES module that
// codex.js wakes on each page: mount(document) starts it, unmount() lets it go.
let undo = [];
let timers = [];

function still() {
  try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
}

function on(el, ev, fn, opt) {
  el.addEventListener(ev, fn, opt);
  undo.push(() => el.removeEventListener(ev, fn, opt));
}

function css(el, s) {
  for (const k in s) el.style[k] = s[k];
  return el;
}

const BTN = {
  font: "16px 'Pixelify Sans', sans-serif", lineHeight: "20px", width: "44px", height: "44px", padding: "0",
  color: "var(--px-gold2, #f0c96b)", background: "var(--px-panel, #1b140e)", cursor: "pointer",
  border: "2px solid var(--px-gold-deep, #8a5a12)", borderRadius: "0",
};

function button(label, title) {
  const b = css(document.createElement("button"), BTN);
  b.type = "button";
  b.textContent = label;
  b.setAttribute("aria-label", title);
  b.title = title;
  return b;
}

function map(fig) {
  const view = fig.querySelector(".wm-view");
  const pan = fig.querySelector(".wm-pan");
  const svg = fig.querySelector(".wm-over");
  if (!view || !pan || !svg || fig.dataset.wmLive) return;
  fig.dataset.wmLive = "1";
  undo.push(() => { delete fig.dataset.wmLive; });
  const natW = +fig.dataset.w || 1;

  // ---- pan and zoom: z is the sheet's width over the frame's; 1 shows it whole
  let z = 1, x = 0, y = 0;
  const steps = () => {
    const fit = view.clientWidth / natW; // screen pixels per map pixel at z = 1
    // stop where one map pixel is a whole number of screen pixels, so the art stays crisp
    const out = [1];
    for (let k = 1; k <= 6; k++) if (k / fit > 1.05) out.push(k / fit);
    return out;
  };
  const clamp = () => {
    const w = view.clientWidth, h = view.clientHeight;
    x = Math.min(0, Math.max(w - w * z, x));
    y = Math.min(0, Math.max(h - h * z, y));
  };
  // ---- the labels: nothing shows under 12 screen pixels. Each name is set larger, growing from the
  // side that faces its marker, as far as its kind allows (a region's name has room, a town's
  // label less); past that it hides until a zoom makes it readable. A name on a scroll is one group
  // with its scroll, so the two grow and hide together. Names never crowd: they are placed by rank
  // (data-p: a realm first, then regions, seas, capitals, cities, the rest), and one whose grown box
  // would touch a name already placed, or run off the sheet, waits for a closer zoom. The card still
  // names a place.
  const MIN = 12.5;
  const natH = +fig.dataset.h || 1;
  const roomOf = (p) => (p <= 2 ? 3.6 : p <= 4 ? 2.8 : p <= 5 ? 3.4 : 2.0);
  const texts = [...svg.querySelectorAll("[data-fs]")].map((el) => {
    const [ax, ay] = (el.dataset.a || "0 0").split(" ").map(Number);
    const b = (el.dataset.b || "").split(" ").map(Number);
    const p = el.dataset.p === undefined ? 7 : +el.dataset.p;
    return { el, fs: +el.dataset.fs || 8, ax, ay, b: b.length === 4 ? b : null, p, room: roomOf(p), f: 1, dx: 0, dy: 0, shown: true };
  }).sort((s, t) => s.p - t.p);
  let lastK = 0;
  const fitLabels = () => {
    const k = (view.clientWidth / natW) * z; // screen pixels per map pixel
    if (!k || Math.abs(k - lastK) < 1e-4) return;
    lastK = k;
    const placed = [];
    for (const t of texts) {
      const f = Math.max(1, MIN / (t.fs * k));
      let show = f <= t.room;
      let dx = 0, dy = 0, box = null;
      if (show && t.b) {
        // the box grown about its anchor, then nudged back onto the sheet
        let [x0, y0, x1, y1] = t.b.map((v, i) => (i % 2 ? t.ay + (v - t.ay) * f : t.ax + (v - t.ax) * f));
        if (x0 < 2) dx = 2 - x0; else if (x1 > natW - 2) dx = natW - 2 - x1;
        if (y0 < 2) dy = 2 - y0; else if (y1 > natH - 2) dy = natH - 2 - y1;
        box = [x0 + dx, y0 + dy, x1 + dx, y1 + dy];
        const pad = 2 / k; // two screen pixels between any two names
        if (placed.some((o) => box[0] < o[2] + pad && o[0] < box[2] + pad && box[1] < o[3] + pad && o[1] < box[3] + pad)) show = false;
      }
      if (show && box) placed.push(box);
      if (show !== t.shown) { t.el.style.display = show ? "" : "none"; t.shown = show; }
      if (!show || (Math.abs(f - t.f) < 1e-3 && dx === t.dx && dy === t.dy)) continue;
      t.f = f; t.dx = dx; t.dy = dy;
      const move = dx || dy ? `translate(${dx.toFixed(1)} ${dy.toFixed(1)}) ` : "";
      if (f > 1.001 || move) t.el.setAttribute("transform", `${move}translate(${t.ax} ${t.ay}) scale(${f.toFixed(3)}) translate(${-t.ax} ${-t.ay})`);
      else t.el.removeAttribute("transform");
    }
  };
  undo.push(() => {
    for (const t of texts) {
      t.el.style.display = "";
      t.el.removeAttribute("transform");
    }
  });
  const draw = () => {
    clamp();
    pan.style.transform = z === 1 ? "" : `translate(${x}px, ${y}px) scale(${z})`;
    view.style.cursor = z > 1 ? "grab" : "";
    fitLabels();
  };
  const zoomAt = (nz, cx, cy) => {
    nz = Math.max(1, Math.min(nz, steps().slice(-1)[0]));
    x = cx - (cx - x) * (nz / z);
    y = cy - (cy - y) * (nz / z);
    z = nz;
    draw();
  };
  const step = (dir, cx, cy) => {
    const s = steps();
    const i = s.findIndex((v) => v > z + 1e-6);
    const next = dir > 0 ? (i < 0 ? s[s.length - 1] : s[i]) : [...s].reverse().find((v) => v < z - 1e-6) || 1;
    zoomAt(next, cx === undefined ? view.clientWidth / 2 : cx, cy === undefined ? view.clientHeight / 2 : cy);
  };

  const bar = css(document.createElement("div"), { display: "flex", justifyContent: "flex-end", gap: "4px", marginBottom: "4px", lineHeight: "normal" });
  const plus = button("+", "Zoom in"), minus = button("−", "Zoom out"), fit = button("[ ]", "Show the whole map");
  bar.append(plus, minus, fit);
  bar.className = "wm-controls";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Map zoom");
  view.before(bar);
  undo.push(() => bar.remove());
  on(plus, "click", () => step(1));
  on(minus, "click", () => step(-1));
  on(fit, "click", () => { z = 1; x = 0; y = 0; draw(); });

  // the wheel zooms only with ctrl or cmd held, so reading down the page never gets caught
  on(view, "wheel", (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const r = view.getBoundingClientRect();
    step(e.deltaY < 0 ? 1 : -1, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  on(view, "dblclick", (e) => {
    if (e.target.closest && e.target.closest(".wm-place, button")) return;
    const r = view.getBoundingClientRect();
    step(e.shiftKey ? -1 : 1, e.clientX - r.left, e.clientY - r.top);
  });

  // drag with one pointer, pinch with two
  const pts = new Map();
  let start = null, moved = false;
  on(view, "pointerdown", (e) => {
    if (e.target.closest && e.target.closest("button")) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = false;
    start = { x, y, z, pts: new Map(pts) };
  });
  on(view, "pointermove", (e) => {
    if (!pts.has(e.pointerId) || !start) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const r = view.getBoundingClientRect();
    if (pts.size === 1 && start.pts.size === 1) {
      const p0 = start.pts.values().next().value;
      const dx = e.clientX - p0.x, dy = e.clientY - p0.y;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      if (z === 1) return; // a whole sheet has nowhere to go; let the page scroll
      moved = true;
      view.setPointerCapture(e.pointerId);
      view.style.cursor = "grabbing";
      x = start.x + dx; y = start.y + dy;
      draw();
    } else if (pts.size === 2 && start.pts.size === 2) {
      const [a, b] = [...pts.values()], [a0, b0] = [...start.pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), d0 = Math.hypot(a0.x - b0.x, a0.y - b0.y) || 1;
      const cx = (a.x + b.x) / 2 - r.left, cy = (a.y + b.y) / 2 - r.top;
      moved = true;
      z = start.z; x = start.x; y = start.y;
      zoomAt(start.z * (d / d0), cx, cy);
    }
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    start = pts.size ? { x, y, z, pts: new Map(pts) } : null;
    if (z > 1) view.style.cursor = "grab";
  };
  on(view, "pointerup", up);
  on(view, "pointercancel", up);
  // a drag that ends on a place is not a click on it
  on(view, "click", (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  on(view, "keydown", (e) => {
    if (e.key === "+" || e.key === "=") { step(1); e.preventDefault(); }
    else if (e.key === "-" || e.key === "_") { step(-1); e.preventDefault(); }
    else if (z > 1 && e.key.startsWith("Arrow") && !(e.target.closest && e.target.closest(".wm-place"))) {
      const d = 40;
      if (e.key === "ArrowLeft") x += d; else if (e.key === "ArrowRight") x -= d;
      else if (e.key === "ArrowUp") y += d; else y -= d;
      draw();
      e.preventDefault();
    }
  });
  if (!view.hasAttribute("tabindex")) view.tabIndex = 0;
  on(window, "resize", () => { if (z === 1) draw(); else { clamp(); draw(); } });
  // the frame's width can change without the window's (a sidebar, a fold opening): refit the labels
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => draw());
    ro.observe(view);
    undo.push(() => ro.disconnect());
  }
  draw();

  // ---- the card for a place: its name, its kind and the first line of its page
  const card = css(document.createElement("div"), {
    position: "absolute", zIndex: "3", display: "none", maxWidth: "260px", padding: "6px 8px", pointerEvents: "none",
    background: "var(--px-panel, #1b140e)", border: "2px solid var(--px-gold-deep, #8a5a12)", color: "var(--px-ink, #eadbbd)",
    font: "13px/1.35 'Pixelify Sans', sans-serif", whiteSpace: "normal",
  });
  view.append(card);
  undo.push(() => card.remove());
  const show = (a) => {
    const name = a.dataset.name || "", kind = a.dataset.kind || "", line = a.dataset.line || "";
    card.textContent = "";
    const h = css(document.createElement("div"), { font: "600 14px/1.3 'Pixelify Sans', sans-serif", color: "var(--px-gold2, #f0c96b)" });
    h.textContent = name + (kind ? " · " + kind : "");
    card.append(h);
    if (line) { const p = document.createElement("div"); p.textContent = line; card.append(p); }
    card.style.display = "block";
    const vr = view.getBoundingClientRect(), ar = a.getBoundingClientRect();
    let left = ar.left - vr.left + ar.width + 6, top = ar.top - vr.top - 4;
    if (left + card.offsetWidth > vr.width - 4) left = ar.left - vr.left - card.offsetWidth - 6;
    if (top + card.offsetHeight > vr.height - 4) top = vr.height - card.offsetHeight - 4;
    card.style.left = Math.max(4, left) + "px";
    card.style.top = Math.max(4, top) + "px";
  };
  const hide = () => { card.style.display = "none"; };
  for (const a of svg.querySelectorAll(".wm-place")) {
    // the card says what the tooltip said; keep only one of them
    const t = a.querySelector("title");
    if (t) { const tt = t; tt.remove(); undo.push(() => a.prepend(tt)); }
    on(a, "pointerenter", () => show(a));
    on(a, "pointerleave", hide);
    on(a, "focus", () => show(a));
    on(a, "blur", hide);
  }

  // ---- the water's glint and the cloud shadow, only while the map is on screen and motion is wanted
  if (still()) return;
  const g0 = svg.querySelectorAll(".wm-g0"), g1 = svg.querySelectorAll(".wm-g1");
  const cloud = svg.querySelector(".wm-cloud");
  const base = cloud ? (cloud.getAttribute("transform") || "") : "";
  let seen = false, tick = 0, cx = -natW * 0.4;
  const io = new IntersectionObserver((es) => { seen = es.some((e) => e.isIntersecting); });
  io.observe(fig);
  undo.push(() => io.disconnect());
  if (cloud) { cloud.style.display = ""; undo.push(() => { cloud.style.display = "none"; cloud.setAttribute("transform", base); }); }
  const id = setInterval(() => {
    if (!seen || document.hidden) return;
    tick++;
    const a = tick % 2 === 0;
    for (const p of g0) p.style.opacity = a ? "1" : "0.15";
    for (const p of g1) p.style.opacity = a ? "0.15" : "1";
    if (cloud) {
      cx += 4; // one map pixel at a time: the shadow moves in steps, as the sheet does
      if (cx > natW * 1.1) cx = -natW * 0.4;
      cloud.setAttribute("transform", `translate(${cx} ${Math.round(natH * 0.08)}) ${base}`);
    }
  }, 700);
  timers.push(id);
}

// ---- the switcher (div.wotr-mapset): one frame, every map, a selector grouped by world. The
// choice rides in the address (#map=<slug>) so a link can open on one world; ground a sheet marks
// (data-opens: a world on the Nine, a quarter on the world sheet) opens that map when clicked.
function mapHash() {
  const m = /(?:^|[#&])map=([a-z0-9-]+)/.exec(location.hash || "");
  return m ? m[1] : null;
}

function mapset(set) {
  const pick = set.querySelector(".wm-pick");
  const figs = [...set.children].filter((f) => f.matches && f.matches("figure.wotr-map"));
  if (!pick || !figs.length || set.dataset.wmLive) return;
  set.dataset.wmLive = "1";
  undo.push(() => { delete set.dataset.wmLive; });
  const has = (s) => figs.some((f) => f.dataset.map === s);
  // an era sheet not opened on is a placeholder (figure.wm-lazy): its figure is fetched from
  // static/wotr/maps/<slug>.html the first time its period is picked, its links resolved against
  // the site's root, and laid in where the placeholder stood
  const root = new URL("../../", import.meta.url);
  const fetchFig = (ph) => {
    if (ph._wm) return ph._wm;
    ph._wm = fetch(new URL("maps/" + ph.dataset.map + ".html", import.meta.url)).then((r) => {
      if (!r.ok) throw new Error(ph.dataset.map + ": " + r.status);
      return r.text();
    }).then((html) => {
      const t = document.createElement("template");
      t.innerHTML = html.trim();
      const fig = t.content.querySelector("figure.wotr-map");
      if (!fig) throw new Error(ph.dataset.map + ": no figure");
      for (const [sel, at] of [["a[href]", "href"], ["img[src]", "src"]]) {
        for (const el of fig.querySelectorAll(sel)) {
          const h = el.getAttribute(at);
          if (h && !/^([a-z]+:|\/|#)/i.test(h)) el.setAttribute(at, new URL(h, root).href);
        }
      }
      fig.hidden = ph.hidden;
      ph.replaceWith(fig);
      figs[figs.indexOf(ph)] = fig;
      map(fig);
      return fig;
    });
    return ph._wm;
  };
  const title = (s) => { const o = pick.querySelector(`option[value="${s}"]`); return o ? o.textContent.replace(/^· /, "") : s; };
  // a map drawn in other periods carries a Period selector (div.wm-erapick) under the Map list;
  // its era sheets (figure[data-era-of]) are not in the list, so the list shows the base map
  const eras = [...set.querySelectorAll("div.wm-erapick")];
  const baseOf = (slug) => { const f = figs.find((g) => g.dataset.map === slug); return (f && f.dataset.eraOf) || slug; };
  const show = (slug) => {
    if (!has(slug)) return;
    const ph = figs.find((f) => f.dataset.map === slug && f.classList.contains("wm-lazy"));
    if (ph) {
      fetchFig(ph).then(() => show(slug)).catch((e) => { if (window.console) console.error(e); });
      return;
    }
    // unhiding a figure resizes its frame, and the frame's observer re-runs the name pass
    for (const f of figs) f.hidden = f.dataset.map !== slug;
    const base = baseOf(slug);
    if (pick.value !== base) pick.value = base;
    for (const l of eras) {
      l.hidden = l.dataset.for !== base;
      const sel = l.querySelector(".wm-era");
      if (!l.hidden && sel && sel.value !== slug) sel.value = slug;
    }
  };
  const go = (slug) => {
    show(slug);
    try { history.replaceState(history.state, "", "#map=" + slug); } catch (e) { location.hash = "map=" + slug; }
  };
  for (const l of eras) {
    const sel = l.querySelector(".wm-era");
    if (sel) on(sel, "change", () => go(sel.value));
  }
  const start = mapHash();
  if (start) show(start);
  on(pick, "change", () => go(pick.value));
  on(window, "hashchange", () => { const s = mapHash(); if (s) show(s); });
  for (const fig of figs) {
    const rects = (fig.dataset.opens || "").split(";").map((s) => s.trim().split(/\s+/))
      .filter((p) => p.length === 5 && has(p[4]))
      .map((p) => ({ x0: +p[0], y0: +p[1], x1: +p[2], y1: +p[3], slug: p[4] }));
    if (!rects.length) continue;
    const svg = fig.querySelector(".wm-over"), view = fig.querySelector(".wm-view");
    if (!svg || !view) continue;
    const at = (e) => {
      if (e.target.closest && e.target.closest(".wm-place, button")) return null;
      const r = svg.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      const mx = (e.clientX - r.left) * (+fig.dataset.w || 1) / r.width;
      const my = (e.clientY - r.top) * (+fig.dataset.h || 1) / r.height;
      return rects.find((o) => mx >= o.x0 && mx < o.x1 && my >= o.y0 && my < o.y1) || null;
    };
    on(svg, "click", (e) => { const o = at(e); if (o) location.hash = "map=" + o.slug; });
    let over = null;
    on(svg, "pointermove", (e) => {
      const o = at(e);
      if (o === over) return;
      over = o;
      svg.style.cursor = o ? "pointer" : "";
      view.title = o ? "Open the map of " + title(o.slug) : "";
    });
    undo.push(() => { svg.style.cursor = ""; view.title = ""; });
  }
}

export function mount(root) {
  for (const set of (root || document).querySelectorAll("div.wotr-mapset")) {
    try { mapset(set); } catch (e) { if (window.console) console.error(e); }
  }
  for (const fig of (root || document).querySelectorAll("figure.wotr-map")) {
    try { map(fig); } catch (e) { if (window.console) console.error(e); }
  }
}

export function unmount() {
  for (const id of timers) clearInterval(id);
  timers = [];
  for (const f of undo.reverse()) { try { f(); } catch (e) { /* the page is going anyway */ } }
  undo = [];
}
