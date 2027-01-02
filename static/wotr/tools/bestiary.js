// The bestiary browser: every creature of the public Bestiary as a pixel card, filtered by realm,
// threat and habitat. The engine (wotr_tools.js, rust/tools/src/bestiary.rs) reads each creature's
// register box and line as baked (data/bestiary.json) and does the filtering; this file only draws
// what it answers, in the pixel UI kit's classes (rust/site/PIXEL-UI.md), and sets no style.
//
// Each card wears the sprite its page draws; a creature with none yet is shown undrawn, never with
// a stand-in. A creature behind a spoiler gate shows once the reader has opened it (the shared gate,
// gate.js, when the site carries one; with none, a gated creature stays hidden).
//
// A page sets it with a wotr-tool block. Every option is a string, and a missing or bad one falls
// back to its default:
//
//   realm     a realm's name ("all": every realm) (all)
//   grade     a Grade, E to EX (all)
//   habitat   a habitat's name (all)

import { baked, open } from "./wotr_tools.js";

let mounts = 0;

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

function sentence(t) {
  const x = String(t).trim();
  return x.charAt(0).toUpperCase() + x.slice(1) + (/[.!?"”]$/.test(x) ? "" : ".");
}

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

async function gateKeys(keys) {
  try {
    const gate = await import("./gate.js");
    if (gate.point) await gate.point();
    return keys.filter((k) => gate.isOpen && gate.isOpen(k));
  } catch {
    return [];
  }
}

// the first sentence of a cell, for a card's short line
function first(t, max = 140) {
  const x = String(t || "").trim();
  const i = x.search(/[.;](\s|$)/);
  const one = i > 0 ? x.slice(0, i) : x;
  return one.length > max ? `${one.slice(0, max - 1).replace(/\s+\S*$/, "")}…` : one;
}

export async function mount(el, opts = {}) {
  const id = `bestiary-${++mounts}`;
  const data = await baked("bestiary");
  if (!data) {
    el.replaceChildren(h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "No bestiary" }), " The Bestiary's pages did not load, so there is nothing to browse."));
    return { unmount() {} };
  }
  const ask = await open("bestiary", data);
  const keys = [...new Set(data.creatures.map((c) => c.gate).filter(Boolean))];
  let openKeys = await gateKeys(keys);
  const facets = ask("facets", { open: openKeys });

  const sel = (name, label, all, items) => {
    const el2 = h("select", { class: "px-select", id: `${id}-${name}` },
      h("option", { value: "all", text: all }),
      items.filter((i) => i.count > 0).map((i) => h("option", { value: i.value, text: `${i.text} (${i.count})` })));
    return [el2, h("label", { class: "px-field", for: el2.id }, h("span", { class: "px-label", text: label }), el2)];
  };
  const [realm, realmF] = sel("realm", "Realm", "Every realm", facets.realms.map((r) => ({ value: r.name, text: r.name, count: r.count })));
  const [grade, gradeF] = sel("grade", "Threat", "Every Grade", facets.grades.map((g) => ({
    value: g.grade,
    text: g.grade === "unrated" ? "No plain Grade" : `Grade ${g.grade}${g.banes.length ? `, ${g.banes.slice(0, 2).join(" or ")}` : ""}`,
    count: g.count,
  })));
  const [habitat, habitatF] = sel("habitat", "Habitat", "Every habitat", facets.habitats.map((x) => ({ value: x.name, text: x.name, count: x.count })));
  const [kind, kindF] = sel("kind", "Family", "Every family", facets.kinds.map((x) => ({ value: x.name, text: x.name, count: x.count })));
  const clear = h("button", { class: "px-btn", type: "button", text: "Clear" });
  const count = h("p", { class: "px-note", "aria-live": "polite" });
  const grid = h("ul", { class: "px-grid px-beasts" });

  el.replaceChildren(h("div", { class: "px-stack" },
    h("div", { class: "px-row px-beast-filters" }, realmF, gradeF, habitatF, kindF, clear),
    count, grid));

  function card(c) {
    const page = href(c.page);
    const where = c.realms.join(", ");
    return h("li", { class: "px-beast" },
      h("a", { class: "px-card px-beast-card", href: page },
        h("div", { class: "px-card-head", text: c.kind }),
        c.art
          ? h("img", { class: "px-sprite is-big", src: art(c.art), alt: "", width: 64, height: 64, loading: "lazy", decoding: "async" })
          : h("span", { class: "px-beast-undrawn", text: "Not yet drawn" }),
        h("div", { class: "px-card-name", text: c.name }),
        h("div", { class: "px-row px-beast-tags" },
          h("span", { class: "px-tag", text: c.grade ? `Grade ${c.grade}` : "No plain Grade" }),
          c.bane ? h("span", { class: "px-tag", text: c.bane }) : null),
        h("div", { class: "px-card-line", text: where }),
        h("div", { class: "px-card-line px-beast-habitat", text: c.habitats.join(" · ") }),
        c.weakness ? h("div", { class: "px-card-note", text: `Weak to: ${first(c.weakness, 90)}` }) : null));
  }

  function draw() {
    let r;
    try {
      r = ask("filter", { realm: realm.value, grade: grade.value, habitat: habitat.value, kind: kind.value, open: openKeys });
    } catch (e) {
      count.textContent = sentence(e.message);
      grid.replaceChildren();
      return;
    }
    const n = r.creatures.length;
    count.textContent = (n ? `${n} ${n === 1 ? "creature" : "creatures"}, strongest Grade first.` : "No creature answers all of these.")
      + (r.hidden ? ` ${r.hidden} more behind a spoiler gate.` : "");
    grid.replaceChildren(...r.creatures.map(card));
  }

  const reset = () => {
    realm.value = grade.value = habitat.value = kind.value = "all";
    draw();
  };
  for (const s of [realm, grade, habitat, kind]) s.addEventListener("change", draw);
  clear.addEventListener("click", reset);
  const onGate = async () => {
    openKeys = await gateKeys(keys);
    draw();
  };
  window.addEventListener("wotr-gate", onGate);

  const pick = (s, v) => {
    const want = String(v ?? "").trim().toLowerCase();
    const o = [...s.options].find((x) => x.value.toLowerCase() === want);
    if (o) s.value = o.value;
  };
  pick(realm, opts.realm);
  pick(grade, opts.grade);
  pick(habitat, opts.habitat);
  draw();

  return {
    unmount() {
      window.removeEventListener("wotr-gate", onGate);
      clear.removeEventListener("click", reset);
    },
  };
}
