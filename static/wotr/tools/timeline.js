// The Timeline (R99Z-C44): a scrollable chronology by age and era, built from the chronicles. The
// engine (wotr_tools.js) holds every row as baked from the public Chronicle pages
// (data/timeline.json, rust/tools/src/timeline.rs) and answers which rows pass the filters and the
// reader's gate; this file only draws what it answers, in the pixel UI kit's classes
// (rust/site/PIXEL-UI.md), and sets no style.
//
// Each age opens on a banner with its chronicle page's own icon; each era is a subhead; each row
// shows its year in its own words, the event, where and who, its kind, and the Paths it bears on as
// their sigils. The archive stands in 570: a line marks it, and every later row is tagged as a
// dated line in a later hand. A row from a written book or arc is veiled until the reader's point
// passes it (gate.js) or they lift the veil by hand.
//
// A page sets it with a wotr-tool block. Every option is a string, and a missing or bad one falls
// back to its default:
//
//   age       an age as its chronicle names it, such as The Dark Age (every age on the main strand)

import { baked, open } from "./wotr_tools.js";
import * as gate from "./gate.js";

const ANY = "";
const PATHS = { body: "Body", fate: "Fate", spirit: "Spirit" };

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

function href(slug) {
  const here = (document.body && document.body.getAttribute("data-slug")) || "index";
  return "../".repeat(here.split("/").length - 1) + slug;
}

// the site's root, from the site's own script tag, and the build's map of page icons
let site = null;
function icons() {
  if (site) return site;
  const me = document.querySelector("script[data-icons]");
  if (!me || !me.src) return (site = Promise.resolve({ root: null, map: {} }));
  const root = me.src.replace(/static\/wotr\/[^/]*$/, "");
  site = fetch(root + "static/wotr/" + me.getAttribute("data-icons"))
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
    .then((map) => ({ root, map: map || {} }));
  return site;
}

// a year's place written back as the chronicles write it
function year(k) {
  if (k === null || k === undefined) return "";
  const n = Math.abs(k).toLocaleString("en-US");
  return k < 0 ? `${n} before the count` : n;
}

function span(a) {
  if (a.from === null || a.from === undefined) return "";
  return a.from === a.to ? year(a.from) : `${year(a.from)} to ${year(a.to)}`;
}

export async function mount(el, opts = {}) {
  const [data, ic] = await Promise.all([baked("timeline"), icons(), gate.ready()]);
  if (!data) {
    el.replaceChildren(h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "No chronicle" }), " The chronicles did not load."));
    return { unmount() {} };
  }
  const door = await open("timeline", data);
  const info = door("ages", {});
  const ages = info.ages;
  const want = ages.findIndex((a) => a.title.toLowerCase() === String(opts.age || "").trim().toLowerCase());
  const state = { age: want >= 0 ? String(want) : ANY, era: ANY, category: ANY, path: ANY, q: "", revealed: [] };

  const root = h("div", { class: "px-stack" });
  el.replaceChildren(root);
  const gp = await gate.picker(root);

  const ageSel = h("select", { class: "px-select" },
    h("option", { value: ANY, text: "Every age, from the oldest" }),
    ages.map((a, i) => h("option", { value: String(i), text: a.strand === "cross" ? `${a.title} (read alone)` : a.title })));
  const eraSel = h("select", { class: "px-select" });
  const catSel = h("select", { class: "px-select" }, h("option", { value: ANY, text: "Every kind" }), info.categories.map((c) => h("option", { value: c, text: c.charAt(0).toUpperCase() + c.slice(1) })));
  const pathSel = h("select", { class: "px-select" }, h("option", { value: ANY, text: "Any Path" }), Object.entries(PATHS).map(([k, v]) => h("option", { value: k, text: v })));
  const q = h("input", { class: "px-input", type: "search", placeholder: "A name, a place, a year", autocomplete: "off", spellcheck: "false" });
  const eraField = h("label", { class: "px-field" }, h("span", { class: "px-label", text: "Era" }), eraSel);
  ageSel.value = state.age;
  root.append(h("div", { class: "px-row" },
    h("label", { class: "px-field" }, h("span", { class: "px-label", text: "Age" }), ageSel),
    eraField,
    h("label", { class: "px-field" }, h("span", { class: "px-label", text: "Kind" }), catSel),
    h("label", { class: "px-field" }, h("span", { class: "px-label", text: "Path" }), pathSel),
    h("label", { class: "px-field" }, h("span", { class: "px-label", text: "Find" }), q)));

  // the jump bar: one button per age on the main strand
  const jumps = h("div", { class: "px-jumps", role: "navigation", "aria-label": "Jump to an age" });
  root.append(jumps);
  const count = h("p", { class: "px-note", role: "status" });
  const scroll = h("div", { class: "px-chrono", tabindex: "0", "aria-label": "The chronology" });
  root.append(count, scroll);

  const fillEras = () => {
    const a = state.age === ANY ? null : ages[+state.age];
    eraSel.replaceChildren(h("option", { value: ANY, text: "Every era" }), ...(a ? a.eras.map((e, i) => h("option", { value: String(i), text: e || a.title })) : []));
    eraSel.value = state.era;
    eraField.hidden = !a || a.eras.length < 2;
  };

  const sigils = (r) => r.paths.map((p) => ic.root
    ? h("img", { class: "px-sigil", src: `${ic.root}assets/sigils/path/path-${p}-16.svg`, width: 16, height: 16, alt: "" })
    : null);

  const rowEl = (r) => {
    if (!r.open) {
      return h("li", { class: "px-chrono-row" },
        h("span", { class: "px-chrono-year", text: r.year }),
        h("div", { class: "px-veil" },
          h("span", { class: "px-veil-words", text: `Behind ${r.mark}.` }),
          h("button", { class: "px-btn", type: "button", text: "Show it", onclick: () => { state.revealed.push(r.id); draw(); } })));
    }
    const meta = [r.where, r.who].filter(Boolean).join(" · ");
    const tie = r.paths.length ? `Path: ${r.paths.map((p) => PATHS[p]).join(", ")}` : null;
    return h("li", { class: "px-chrono-row" },
      h("span", { class: "px-chrono-year", text: r.year }),
      h("div", { class: "px-chrono-body" },
        h("p", { class: "px-chrono-event", text: r.event }),
        h("p", { class: "px-chrono-meta" },
          meta ? h("span", { text: meta }) : null,
          r.category ? h("span", { class: "px-tag", text: r.category }) : null,
          r.paths.length ? h("span", { class: "px-chrono-paths", title: r.path_words || tie }, sigils(r), h("span", { class: "px-sr", text: tie })) : null,
          r.later ? h("span", { class: "px-tag", text: "Later hand", title: "A dated line in a later hand: the archive stands in 570." }) : null,
          r.mark ? h("span", { class: "px-tag", text: r.mark }) : null)));
  };

  let drawing = 0;
  async function draw() {
    const n = ++drawing;
    const input = { point: await gate.point(), revealed: state.revealed };
    if (state.age !== ANY) input.age = +state.age;
    if (state.era !== ANY) input.era = +state.era;
    if (state.category !== ANY) input.category = state.category;
    if (state.path !== ANY) input.path = state.path;
    if (state.q.trim()) input.q = state.q;
    const rows = door("rows", input).rows;
    if (n !== drawing) return;
    const out = [];
    const jumpTo = [];
    let age = -1;
    let era = -1;
    let sealed = false;
    let list = null;
    for (const r of rows) {
      if (r.age !== age) {
        age = r.age;
        era = -1;
        const a = ages[age];
        const own = ic.map[a.page] && ic.map[a.page].indexOf("assets/") === 0 ? ic.map[a.page] : null;
        const id = `wotr-age-${age}`;
        out.push(h("div", { class: "px-chrono-age", id },
          own ? h("img", { src: ic.root + own, width: 32, height: 32, alt: "", loading: "lazy", decoding: "async" }) : null,
          h("div", { class: "px-stack" },
            h("a", { class: "px-heading", role: "heading", "aria-level": "3", href: href(a.page), text: a.title }),
            span(a) ? h("span", { class: "px-chrono-span", text: span(a) }) : null)));
        jumpTo.push([age, id]);
      }
      if (r.era !== era) {
        era = r.era;
        const name = ages[age].eras[era];
        if (name) out.push(h("p", { class: "px-chrono-era", role: "heading", "aria-level": "4", text: name }));
        list = null;
      }
      if (!sealed && r.later) {
        sealed = true;
        out.push(h("p", { class: "px-chrono-seal", role: "separator", text: "The archive stands in 570. What follows is set down in a later hand." }));
        list = null;
      }
      if (!list) {
        list = h("ol", { class: "px-chrono-rows" });
        out.push(list);
      }
      list.append(rowEl(r));
    }
    scroll.replaceChildren(...out);
    if (!rows.length) scroll.append(h("p", { class: "px-note", text: "No row in the chronicles matches." }));
    jumps.replaceChildren(...jumpTo.map(([i, id]) => h("button", {
      class: "px-jump", type: "button", text: ages[i].title,
      onclick: () => {
        const t = scroll.querySelector("#" + id);
        if (t) scroll.scrollTop += t.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 8;
      },
    })));
    jumps.hidden = jumpTo.length < 2;
    const veiled = rows.filter((r) => !r.open).length;
    count.textContent = `${rows.length} ${rows.length === 1 ? "entry" : "entries"}` + (veiled ? `, ${veiled} veiled until you have read further.` : ".");
  }

  ageSel.addEventListener("change", () => { state.age = ageSel.value; state.era = ANY; fillEras(); draw(); scroll.scrollTop = 0; });
  eraSel.addEventListener("change", () => { state.era = eraSel.value; draw(); scroll.scrollTop = 0; });
  catSel.addEventListener("change", () => { state.category = catSel.value; draw(); });
  pathSel.addEventListener("change", () => { state.path = pathSel.value; draw(); });
  q.addEventListener("input", () => { state.q = q.value; draw(); });
  const moved = () => draw();
  window.addEventListener("wotr-gate", moved);
  fillEras();
  await draw();
  return {
    unmount() {
      window.removeEventListener("wotr-gate", moved);
      gp.unmount();
    },
  };
}
