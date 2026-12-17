// The Atlas (R99Z-C44): the gazetteer laid beside the page's pixel map. The map is the page's own
// switcher (div.wotr-mapset, drawn by the site's map sheets): every realm, every city and site a
// link. This tool reads the places off that switcher, every present-day sheet's, and hands them to
// the engine (wotr_tools.js), which merges, sorts, gates and filters them (rust/tools/src/atlas.rs)
// against the baked gates (data/atlas.json). It draws only with the pixel UI kit's classes
// (rust/site/PIXEL-UI.md) and sets no style.
//
// Each place wears its page's own icon when the page has drawn art, else the map's own marker for
// its kind, cloned from the sheet's key. "Show on map" opens its sheet in the switcher and points
// at it. A place whose page stands behind a book or arc the reader has not reached is veiled, here
// and on the map, until the reader's point passes it (gate.js) or they lift the veil by hand.
//
// A page sets it under its map with a wotr-tool block; no option is needed:
//
//   ```wotr-tool atlas
//   ```

import { baked, open } from "./wotr_tools.js";
import * as gate from "./gate.js";

const ALL = "";

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  el.append(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}

const keyOf = (p) => p.replace(/\.html$/, "").replace(/(^|\/)index$/, "").replace(/\/+$/, "").replace(/^\/+/, "");
const decode = (p) => { try { return decodeURIComponent(p); } catch { return p; } };
const slugHere = () => (document.body && document.body.getAttribute("data-slug")) || "index";

// the site's root path, from where the reader stands and the page's own slug
function base() {
  const p = keyOf(decode(location.pathname));
  const s = keyOf(slugHere());
  if (!s) return p ? p + "/" : "";
  return p.slice(-s.length) === s ? p.slice(0, p.length - s.length) : "";
}

// a link's page slug on this site, or null for a link that leaves it
function slugOf(attr) {
  if (!attr) return null;
  try {
    const u = new URL(attr, location.href);
    if (u.origin !== location.origin) return null;
    const k = keyOf(decode(u.pathname));
    const b = base();
    return b && k.indexOf(b) === 0 ? k.slice(b.length) : k;
  } catch {
    return null;
  }
}

function href(slug) {
  const here = slugHere();
  return "../".repeat(here.split("/").length - 1) + slug;
}

// the build's one map of page icons (data-icons on the site's script tag), fetched once
let iconMap = null;
function icons() {
  if (iconMap) return iconMap;
  const me = document.querySelector("script[data-icons]");
  if (!me || !me.src) return (iconMap = Promise.resolve({ site: "", map: {} }));
  const site = me.src.replace(/static\/wotr\/[^/]*$/, "");
  iconMap = fetch(site + "static/wotr/" + me.getAttribute("data-icons"))
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
    .then((map) => ({ site, map: map || {} }));
  return iconMap;
}

// a page's own drawn icon (a path under assets/), never a shelf's stand-in; the site links a
// folder's hub page by its folder, so the hub's own name is tried too
function iconOf(map, slug) {
  const last = slug.split("/").pop();
  for (const k of [slug, slug + "/index", slug + "/" + last]) {
    const p = map[k] || map[decode(k)];
    if (p && p.indexOf("assets/") === 0) return p;
  }
  return null;
}

// the places the page's switcher shows, every present-day sheet's (a period sheet loads only when
// its period is picked, and the gazetteer is the world now)
function seen(set) {
  const out = [];
  for (const opt of set.querySelectorAll("select.wm-pick option")) {
    const map = opt.value;
    const fig = set.querySelector(`figure.wotr-map[data-map="${CSS.escape(map)}"]:not(.wm-lazy)`);
    if (!fig) continue;
    const words = opt.textContent || "";
    const realm = opt.parentElement && opt.parentElement.label ? opt.parentElement.label : "";
    for (const p of fig.querySelectorAll(".wm-place[data-name]")) {
      out.push({
        name: p.getAttribute("data-name"),
        kind: p.getAttribute("data-kind") || "",
        page: slugOf(p.getAttribute("href") || p.getAttribute("data-veiled-href")),
        map,
        map_title: words.replace(/^· /, ""),
        realm,
        part: words.startsWith("· "),
      });
    }
  }
  return out;
}

// the map's own marker for a kind, from the sheet's key
function marker(set, maps, kind) {
  for (const m of maps) {
    const fig = set.querySelector(`figure.wotr-map[data-map="${CSS.escape(m)}"]`);
    if (!fig) continue;
    for (const k of fig.querySelectorAll(".wm-key .wm-k")) {
      const svg = k.querySelector("svg");
      if (svg && (k.textContent || "").trim() === kind) {
        const c = svg.cloneNode(true);
        c.setAttribute("aria-hidden", "true");
        return c;
      }
    }
  }
  return null;
}

// veils on the map itself: a closed place keeps its marker and loses its link and its line
function veilMap(set, gated) {
  const undo = [];
  for (const a of set.querySelectorAll(".wm-place[data-name]")) {
    const g = gated.get(a.getAttribute("data-name").trim() + "\n" + (slugOf(a.getAttribute("href") || a.getAttribute("data-veiled-href")) || "").trim().toLowerCase());
    if (!g || gate.isOpen(g)) continue;
    const hr = a.getAttribute("href");
    const line = a.getAttribute("data-line");
    if (hr) {
      a.setAttribute("data-veiled-href", hr);
      a.removeAttribute("href");
    }
    a.setAttribute("data-line", `Behind ${gate.label(g)}.`);
    undo.push(() => {
      if (hr) {
        a.setAttribute("href", hr);
        a.removeAttribute("data-veiled-href");
      }
      a.setAttribute("data-line", line || "");
    });
  }
  return () => undo.forEach((f) => f());
}

export async function mount(el) {
  const set = (el.closest("article") || document).querySelector(".wotr-mapset");
  const [data, ic] = await Promise.all([baked("atlas"), icons(), gate.ready()]);
  const door = await open("atlas", data || { gates: [], marks: [] });
  const call = async (op, input) => door(op, input);
  const places = set ? seen(set) : [];
  const state = { realm: ALL, kind: ALL, q: "", revealed: [] };

  const root = h("div", { class: "px-stack" });
  el.replaceChildren(root);
  if (!set) {
    root.append(h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "No map here" }), " The Atlas reads the map set on its page, and this page carries none."));
    return { unmount() {} };
  }

  const facets = await call("facets", { places });
  const gp = await gate.picker(root);
  const realm = h("select", { class: "px-select" }, h("option", { value: ALL, text: "Every realm" }), facets.realms.map((r) => h("option", { value: r.name, text: `${r.name} (${r.count})` })));
  const kind = h("select", { class: "px-select" }, h("option", { value: ALL, text: "Every kind" }), facets.kinds.map((k) => h("option", { value: k.kind, text: `${k.kind} (${k.count})` })));
  const q = h("input", { class: "px-input", type: "search", placeholder: "A name", autocomplete: "off", spellcheck: "false" });
  root.append(
    h("div", { class: "px-row" },
      h("label", { class: "px-field" }, h("span", { class: "px-label", text: "Realm" }), realm),
      h("label", { class: "px-field" }, h("span", { class: "px-label", text: "Kind" }), kind),
      h("label", { class: "px-field" }, h("span", { class: "px-label", text: "Find" }), q)),
  );
  const count = h("p", { class: "px-note", role: "status" });
  const list = h("ul", { class: "px-entries", "aria-label": "Places on the map" });
  root.append(count, list);

  // the gates of the places the engine knows, for the map's own veils
  const all = await call("list", { places, point: await gate.point(), revealed: [] });
  const gated = new Map(all.places.filter((p) => p.gate).map((p) => [p.name + "\n" + (p.page || ""), p.gate]));
  let unveil = veilMap(set, gated);

  const showOnMap = (p) => {
    const map = p.maps[0];
    if (!map) return;
    location.hash = "map=" + map;
    set.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setTimeout(() => {
      const fig = set.querySelector(`figure.wotr-map[data-map="${CSS.escape(map)}"]`);
      if (!fig) return;
      const at = [...fig.querySelectorAll(".wm-place[data-name]")].find((a) => a.getAttribute("data-name") === p.name);
      if (!at) return;
      if (at.matches("a[href]")) at.focus({ preventScroll: true });
      else at.dispatchEvent(new PointerEvent("pointerenter"));
    }, 120);
  };

  const row = (p) => {
    if (!p.open) {
      return h("li", { class: "px-entry" },
        h("span", { class: "px-entry-icon", "aria-hidden": "true" }, marker(set, p.maps, p.kind)),
        h("div", { class: "px-veil" },
          h("span", { class: "px-veil-words", text: `A place in ${p.realm}, behind ${p.mark}.` }),
          h("button", { class: "px-btn", type: "button", text: "Show it", onclick: () => { state.revealed.push(p.id); draw(); } })));
    }
    const own = p.page ? iconOf(ic.map, p.page) : null;
    const icon = own
      ? h("img", { src: ic.site + own, width: 24, height: 24, alt: "", loading: "lazy", decoding: "async" })
      : marker(set, p.maps, p.kind);
    const name = p.page ? h("a", { href: href(p.page), text: p.name }) : h("span", { text: p.name });
    return h("li", { class: "px-entry" },
      h("span", { class: "px-entry-icon", "aria-hidden": "true" }, icon),
      h("div", { class: "px-entry-body" },
        h("span", { class: "px-entry-name" }, name),
        h("span", { class: "px-entry-line" }, `${p.kind} in ${p.land}`, p.mark ? h("span", { class: "px-tag", text: p.mark }) : null)),
      h("button", { class: "px-btn", type: "button", text: "Show on map", "aria-label": `Show ${p.name} on the map`, onclick: () => showOnMap(p) }));
  };

  let drawing = 0;
  async function draw() {
    const n = ++drawing;
    const out = await call("list", { places, point: await gate.point(), q: state.q, realm: state.realm, kind: state.kind, revealed: state.revealed });
    if (n !== drawing) return;
    list.replaceChildren(...out.places.slice(0, 400).map(row));
    const shown = out.places.length;
    count.textContent = shown === out.total
      ? `${out.total} places on the map.`
      : `${shown} of ${out.total} places.` + (shown > 400 ? " The first 400 are listed; narrow the search to see the rest." : "");
  }

  realm.addEventListener("change", () => { state.realm = realm.value; draw(); });
  kind.addEventListener("change", () => { state.kind = kind.value; draw(); });
  q.addEventListener("input", () => { state.q = q.value; draw(); });
  const moved = () => { unveil(); unveil = veilMap(set, gated); draw(); };
  window.addEventListener("wotr-gate", moved);
  await draw();
  return {
    unmount() {
      window.removeEventListener("wotr-gate", moved);
      gp.unmount();
      unveil();
    },
  };
}
