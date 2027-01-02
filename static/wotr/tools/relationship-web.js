// The relationship web: who knows, owes, hates or loves whom, drawn from the public character cards
// and filterable by house. The engine (wotr_tools.js, rust/tools/src/web.rs) reads the cards' Ties
// tables and the houses page as baked (data/web.json), sorts each tie into its kind and lays the
// graph out; this file only draws what it answers, in the pixel UI kit's classes
// (rust/site/PIXEL-UI.md), and sets no style but a drawing's own geometry.
//
// Every person on the web wears the sprite their card's plate draws, never a letter. A tie is drawn
// as a line whose pattern names its kind, so the legend reads without color. A tie behind a
// spoiler gate is drawn only once the reader has opened it (the shared gate, gate.js, when the site
// carries one; with none, a gated tie stays hidden).
//
// A page sets it with a wotr-tool block. Every option is a string, and a missing or bad one falls
// back to its default:
//
//   house    a house's name as the houses page writes it ("all": every house) (all)
//   beyond   "no" to keep to the house's own people (yes)

import { baked, open } from "./wotr_tools.js";

const SVG = "http://www.w3.org/2000/svg";
let mounts = 0;

// an element: its attributes (class, text, on<event>, the rest as written) and its children
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  return dress(el, attrs, kids);
}

function s(tag, attrs = {}, ...kids) {
  return dress(document.createElementNS(SVG, tag), attrs, kids);
}

function dress(el, attrs, kids) {
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.setAttribute("class", v);
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  el.append(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}

function sentence(t) {
  const x = String(t).trim();
  return x.charAt(0).toUpperCase() + x.slice(1) + (/[.!?"”]$/.test(x) ? "" : ".");
}

// a page or a file on the site, from this page: the site's links are relative to where the reader stands
function href(slug) {
  if (!slug) return null;
  const here = (document.body && document.body.getAttribute("data-slug")) || "index";
  return "../".repeat(here.split("/").length - 1) + slug;
}

// a picture the data names by its wiki path (Assets/Sprites/x.webp): the site serves files at
// their slug, which is lower case (assets/sprites/x.webp)
function art(path) {
  return path ? href(String(path).toLowerCase()) : null;
}

// the shared spoiler gate, when the site carries one: which keys the reader has opened
async function gateKeys(keys) {
  try {
    const gate = await import("./gate.js");
    if (gate.point) await gate.point();
    return { open: keys.filter((k) => gate.isOpen && gate.isOpen(k)), live: true };
  } catch {
    return { open: [], live: false };
  }
}

export async function mount(el, opts = {}) {
  const id = `web-${++mounts}`;
  const data = await baked("web");
  if (!data) {
    el.replaceChildren(h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "No web" }), " The cards' ties did not load, so there is nothing to draw."));
    return { unmount() {} };
  }
  const ask = await open("web", data);
  const factions = ask("factions").filter((f) => f.people > 0);
  const kinds = ask("kinds");
  const gateList = ask("gates");
  let gate = await gateKeys(gateList);

  const house = h("select", { class: "px-select", id: `${id}-house` },
    h("option", { value: "all", text: "Every house" }),
    factions.map((f) => h("option", { value: String(f.index), text: `${f.name} (${f.people})` })));
  const sigil = h("span", { class: "px-web-sigil", "aria-hidden": "true" });
  const beyondIn = h("input", { type: "checkbox", id: `${id}-beyond`, checked: true });
  const beyond = h("label", { class: "px-toggle", for: beyondIn.id }, beyondIn, "Ties beyond the house");
  const namesIn = h("input", { type: "checkbox", id: `${id}-names` });
  const names = h("label", { class: "px-toggle", for: namesIn.id }, namesIn, "Every name");
  const on = new Set(kinds.map((k) => k.kind));
  const chips = h("div", { class: "px-web-kinds", role: "group", "aria-label": "Kinds of tie" },
    kinds.map((k) => h("button", { class: "px-btn px-web-kind", type: "button", "aria-pressed": "true", "data-kind": k.kind },
      s("svg", { class: "px-web-swatch", viewBox: "0 0 32 8", width: 32, height: 8, "aria-hidden": "true" }, s("line", { class: `px-tie is-${k.kind}`, x1: 0, y1: 4, x2: 32, y2: 4 })),
      `${k.label}`)));
  const zoomIn = h("button", { class: "px-btn", type: "button", "aria-label": "Zoom in", text: "+" });
  const zoomOut = h("button", { class: "px-btn", type: "button", "aria-label": "Zoom out", text: "−" });
  const zoomReset = h("button", { class: "px-btn", type: "button", text: "Whole web" });
  const svg = s("svg", { class: "px-web-graph", role: "group", "aria-label": "The relationship web" });
  const stage = h("div", { class: "px-web-stage px-inset" }, svg);
  const count = h("p", { class: "px-note", "aria-live": "polite" });
  const panel = h("div", { class: "px-web-person", "aria-live": "polite" });
  panel.hidden = true;
  const shut = h("p", { class: "px-note" });
  shut.hidden = true;

  el.replaceChildren(h("div", { class: "px-stack" },
    h("div", { class: "px-row" },
      h("label", { class: "px-field px-web-house", for: house.id }, h("span", { class: "px-label", text: "House" }), h("span", { class: "px-web-pick" }, sigil, house)),
      h("div", { class: "px-stack px-web-toggles" }, beyond, names)),
    chips,
    h("div", { class: "px-row" }, zoomIn, zoomOut, zoomReset),
    stage, count, shut, panel));

  // the frame the engine lays the web out in: the stage's own width, so a pixel is a pixel
  let graph = null;
  let view = null; // [x, y, w, h]
  let selected = null;

  function size() {
    const w = Math.max(300, Math.round(stage.clientWidth - 8));
    const narrow = w < 560;
    return { w, h: Math.round(narrow ? Math.max(460, w * 1.35) : Math.max(480, w * 0.66)), sprite: narrow ? 32 : 40 };
  }

  function setView(v) {
    view = v;
    svg.setAttribute("viewBox", v.map((n) => n.toFixed(1)).join(" "));
    // the names keep 12px on screen whatever the zoom, and the sprites grow with it
    const k = v[2] / svg.clientWidth || 1;
    svg.style.setProperty("--px-web-k", k.toFixed(4));
    for (const t of svg.querySelectorAll("text")) t.setAttribute("font-size", (12 * k).toFixed(2));
    // a long name near the frame's edge slides back inside it, and one under the frame's foot sits
    // above its person instead, so no name is cut off by the edge of the view
    for (const t of svg.querySelectorAll(".px-web-node text")) {
      const x0 = Number(t.dataset.x), y0 = Number(t.dataset.y);
      t.setAttribute("x", x0); t.setAttribute("y", y0);
      try {
        const b = t.getBBox();
        const lo = v[0] + 3 * k, hi = v[0] + v[2] - 3 * k;
        const dx = b.x < lo ? lo - b.x : b.x + b.width > hi ? Math.max(lo - b.x, hi - (b.x + b.width)) : 0;
        if (dx) t.setAttribute("x", x0 + dx);
        if (b.y + b.height > v[1] + v[3] - k) t.setAttribute("y", Number(t.dataset.top));
      } catch { /* not laid out yet */ }
    }
    for (const t of svg.querySelectorAll(".px-web-label-bg")) {
      const tx = t.nextSibling;
      if (tx && tx.getBBox) {
        try {
          const b = tx.getBBox();
          t.setAttribute("x", b.x - 2 * k); t.setAttribute("y", b.y - 1 * k);
          t.setAttribute("width", b.width + 4 * k); t.setAttribute("height", b.height + 2 * k);
        } catch { /* not laid out yet */ }
      }
    }
    labels();
  }

  function zoom(f, cx, cy) {
    if (!graph) return;
    const [x, y, w, hh] = view;
    const nw = Math.min(graph.width, Math.max(graph.width / 6, w / f));
    const nh = nw * (hh / w);
    const px = cx ?? x + w / 2, py = cy ?? y + hh / 2;
    let nx = px - (px - x) * (nw / w), ny = py - (py - y) * (nh / hh);
    nx = Math.max(0, Math.min(graph.width - nw, nx));
    ny = Math.max(0, Math.min(graph.height - nh, ny));
    setView([nx, ny, nw, nh]);
  }

  // which names show: all when asked, or when the web is small or close enough to read; always the
  // chosen person and everyone tied to them
  function labels() {
    if (!graph) return;
    const close = view && graph.width / view[2] >= 2;
    const all = namesIn.checked || graph.nodes.length <= 14 || close;
    const near = new Set();
    if (selected) {
      near.add(selected);
      for (const e of graph.edges) {
        if (e.a === selected) near.add(e.b);
        if (e.b === selected) near.add(e.a);
      }
    }
    for (const g of svg.querySelectorAll(".px-web-node")) {
      const show = all || near.has(g.dataset.id);
      g.classList.toggle("is-named", show);
      g.classList.toggle("is-near", near.has(g.dataset.id) && g.dataset.id !== selected);
      g.classList.toggle("is-chosen", g.dataset.id === selected);
    }
    for (const l of svg.querySelectorAll(".px-tie")) {
      l.classList.toggle("is-near", !!selected && (l.dataset.a === selected || l.dataset.b === selected));
    }
    svg.classList.toggle("has-chosen", !!selected);
  }

  function draw() {
    const fx = house.value;
    const f = factions.find((x) => String(x.index) === fx);
    sigil.replaceChildren(f && f.sigil ? h("img", { src: art(f.sigil), alt: "", width: 24, height: 24, class: "px-web-emblem" }) : null);
    sigil.hidden = !(f && f.sigil);
    beyond.hidden = fx === "all";
    const { w, h: hh, sprite } = size();
    try {
      graph = ask("graph", { faction: fx, kinds: [...on], beyond: beyondIn.checked, open: gate.open, width: w, height: hh });
    } catch (e) {
      count.textContent = sentence(e.message);
      return;
    }
    const pos = new Map(graph.nodes.map((n) => [n.id, n]));
    const ties = s("g", { class: "px-web-ties" }, graph.edges.map((e) => {
      const a = pos.get(e.a), b = pos.get(e.b);
      const said = e.said.map((x) => `${x.by}: ${x.words}`).join(" / ");
      return s("line", { class: `px-tie is-${e.kind}`, x1: a.x, y1: a.y, x2: b.x, y2: b.y, "data-a": e.a, "data-b": e.b }, s("title", { text: `${a.name} and ${b.name}. ${said}` }));
    }));
    const half = sprite / 2;
    const people = s("g", { class: "px-web-people" }, graph.nodes.map((n) => {
      const g = s("g", { class: `px-web-node${n.beyond ? " is-beyond" : ""}`, "data-id": n.id, tabindex: 0, role: "button", "aria-label": `${n.name}${n.faction ? `, ${n.faction}` : ""}` },
        s("rect", { class: "px-web-plate", x: n.x - half - 2, y: n.y - half - 2, width: sprite + 4, height: sprite + 4 }),
        s("image", { href: art(n.art), x: n.x - half, y: n.y - half, width: sprite, height: sprite, preserveAspectRatio: "xMidYMid meet" }),
        s("rect", { class: "px-web-label-bg" }),
        s("text", { x: n.x, y: n.y + half + 14, "data-x": n.x, "data-y": n.y + half + 14, "data-top": n.y - half - 8, "text-anchor": "middle", text: n.name }));
      g.addEventListener("click", () => choose(n.id));
      g.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          choose(n.id);
        }
      });
      return g;
    }));
    svg.replaceChildren(ties, people);
    svg.setAttribute("width", w);
    svg.setAttribute("height", hh);
    const shown = graph.nodes.length;
    count.textContent = shown
      ? `${shown} ${shown === 1 ? "person" : "people"} and ${graph.edges.length} ${graph.edges.length === 1 ? "tie" : "ties"} drawn. Choose a person to read their ties in their card's own words.`
      : "No one here has a tie of the kinds chosen.";
    shut.hidden = !graph.hidden;
    shut.textContent = graph.hidden
      ? `${graph.hidden} ${graph.hidden === 1 ? "tie stays" : "ties stay"} behind a spoiler gate${gate.live ? " the reader has not opened" : ""}.`
      : "";
    if (selected && !pos.has(selected)) selected = null;
    setView([0, 0, graph.width, graph.height]);
    if (selected) person(selected);
    else fill(null);
  }

  function fill(node) {
    panel.replaceChildren(...(node ? [node] : []));
    panel.hidden = !node;
  }

  function choose(pid) {
    selected = selected === pid ? null : pid;
    labels();
    if (selected) person(selected);
    else fill(null);
  }

  function person(pid) {
    let r;
    try {
      r = ask("person", { id: pid, open: gate.open });
    } catch (e) {
      fill(h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "Not found" }), ` ${sentence(e.message)}`));
      return;
    }
    const p = r.person;
    const label = Object.fromEntries(kinds.map((k) => [k.kind, k.label]));
    const rows = r.ties.map((t) => h("li", { class: "px-web-tie" },
      t.art ? h("img", { class: "px-sprite", src: art(t.art), alt: "", width: 32, height: 32, loading: "lazy" }) : h("span", { class: "px-web-nosprite", "aria-hidden": "true" }),
      h("div", { class: "px-stack px-web-tie-words" },
        h("div", { class: "px-row" },
          t.page ? h("a", { href: href(t.page), class: "internal", text: t.name }) : h("span", { class: "px-web-named", text: t.name }),
          h("span", { class: `px-tag px-web-tag is-${t.kind}`, text: label[t.kind] || t.kind })),
        h("p", { class: "px-web-said" }, sentence(t.words), t.theirs ? null : h("span", { class: "px-web-by", text: ` ${t.said_by}'s card` })))));
    fill(h("div", { class: "px-panel px-stack" },
      h("div", { class: "px-row px-web-who" },
        p.art ? h("img", { class: "px-sprite is-big", src: art(p.art), alt: "", width: 64, height: 64 }) : null,
        h("div", { class: "px-stack" },
          h("a", { href: href(p.page), class: "internal px-web-name", text: p.name }),
          p.faction ? h("span", { class: "px-label", text: p.faction }) : null,
          p.concept ? h("p", { class: "px-web-concept", text: p.concept }) : null)),
      rows.length ? h("ul", { class: "px-web-ties-list" }, rows) : h("p", { class: "px-note", text: "No tie on file that the web may show." }),
      r.hidden ? h("p", { class: "px-note", text: `${r.hidden} more behind a spoiler gate.` }) : null,
      h("div", { class: "px-row" }, h("button", { class: "px-btn", type: "button", text: "Close", onclick: () => choose(pid) }))));
  }

  // drag to move about the web once it is zoomed in
  let drag = null;
  const down = (ev) => {
    if (!graph || ev.button !== 0 || ev.target.closest(".px-web-node")) return;
    drag = { x: ev.clientX, y: ev.clientY, v: view.slice() };
    svg.setPointerCapture(ev.pointerId);
  };
  const move = (ev) => {
    if (!drag) return;
    const k = view[2] / svg.clientWidth;
    const nx = Math.max(0, Math.min(graph.width - view[2], drag.v[0] - (ev.clientX - drag.x) * k));
    const ny = Math.max(0, Math.min(graph.height - view[3], drag.v[1] - (ev.clientY - drag.y) * k));
    setView([nx, ny, view[2], view[3]]);
  };
  const up = () => { drag = null; };
  svg.addEventListener("pointerdown", down);
  svg.addEventListener("pointermove", move);
  svg.addEventListener("pointerup", up);
  svg.addEventListener("pointercancel", up);

  const onKind = (ev) => {
    const b = ev.target.closest(".px-web-kind");
    if (!b) return;
    const k = b.dataset.kind;
    if (on.has(k) && on.size > 1) on.delete(k);
    else on.add(k);
    for (const c of chips.querySelectorAll(".px-web-kind")) c.setAttribute("aria-pressed", on.has(c.dataset.kind) ? "true" : "false");
    draw();
  };
  chips.addEventListener("click", onKind);
  house.addEventListener("change", () => { selected = null; draw(); });
  beyondIn.addEventListener("change", draw);
  namesIn.addEventListener("change", labels);
  zoomIn.addEventListener("click", () => zoom(1.5));
  zoomOut.addEventListener("click", () => zoom(1 / 1.5));
  zoomReset.addEventListener("click", () => graph && setView([0, 0, graph.width, graph.height]));
  const onGate = async () => {
    gate = await gateKeys(gateList);
    draw();
  };
  window.addEventListener("wotr-gate", onGate);
  let lastW = 0;
  const ro = new ResizeObserver(() => {
    const w = stage.clientWidth;
    if (Math.abs(w - lastW) > 24) {
      lastW = w;
      draw();
    }
  });

  // the opening state: the house a page set, or every house
  const want = String(opts.house ?? "").trim().toLowerCase();
  const match = factions.find((f) => f.name.toLowerCase() === want);
  if (match) house.value = String(match.index);
  if (String(opts.beyond ?? "").trim().toLowerCase() === "no") beyondIn.checked = false;
  lastW = stage.clientWidth;
  draw();
  ro.observe(stage);

  return {
    unmount() {
      ro.disconnect();
      window.removeEventListener("wotr-gate", onGate);
      chips.removeEventListener("click", onKind);
    },
  };
}
