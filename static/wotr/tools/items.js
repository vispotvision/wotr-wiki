// Items: what a kill yields, and a part drawn from everything the beasts of the world yield, with
// what it is made of, what it does, what it fetches at the door and how it keeps. The engine
// (wotr_tools.js) reads the Catalogue of Lines' parts tables as baked (data/items.json) and draws;
// this file only draws what it answers, in the pixel UI kit's classes (rust/site/PIXEL-UI.md), and
// sets no style.
//
// A page sets it with a wotr-tool block. Every option is a string, and a missing or bad one falls
// back to its default:
//
//   monster   a catalogued beast: open on its kill, with no tab strip (a monster page's block)
//   ceiling   the highest Grade a draw reaches, E to EX (EX)
//   use       Arms, Healing, Wards, Alchemy, Drafts, Magitech or Trade (any)

import { baked, open, seed } from "./wotr_tools.js";

const GRADES = ["E", "D", "C", "B", "A", "S", "SS", "X", "EX"];

let mounts = 0;

// an element: its attributes (class, text, on<event>, the rest as written) and its children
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

// what comes and goes sits in a plain box, hidden when empty (a kit class with a display of its own
// would outlast the hidden attribute, so a list of several goes in a stack inside the box)
function fill(el, ...kids) {
  const list = kids.flat(Infinity).filter(Boolean);
  el.replaceChildren(...(el.dataset.stack !== undefined && list.length ? [h("div", { class: "px-stack" }, list)] : list));
  el.hidden = el.childNodes.length === 0;
  return el;
}

function sentence(s) {
  const t = String(s).trim();
  return t.charAt(0).toUpperCase() + t.slice(1) + (/[.!?"]$/.test(t) ? "" : ".");
}

// a page on the site, from this page: the site's links are relative to where the reader stands
function href(slug) {
  const here = (document.body && document.body.getAttribute("data-slug")) || "index";
  return "../".repeat(here.split("/").length - 1) + slug;
}

const pct = (c) => (c * 100 < 1 ? "under 1 in 100" : `${Math.round(c * 100)} in 100`);

function line(label, words) {
  return words ? h("p", {}, h("span", { class: "px-label", text: label }), ` ${sentence(words)}`) : null;
}

// one part: the card, and its particulars in a well beneath
function partCard(p, withBeast) {
  return h("div", { class: "px-stack" },
    h("div", { class: "px-card" },
      h("div", { class: "px-card-head", text: withBeast ? `${p.monster} · ${p.part}` : p.part }),
      h("div", { class: "px-card-name", text: p.material }),
      h("div", { class: "px-card-line", text: [p.grade ? `Grade ${p.grade}` : null, p.rarity].filter(Boolean).join(" · ") }),
      p.chance !== undefined ? h("div", { class: "px-card-line", text: `Its chance in this draw: ${pct(p.chance)}` }) : null),
    h("div", { class: "px-inset" },
      line("What it does", p.what),
      line("Goes to", p.goes_to),
      line("Price at the door", p.price),
      line("Keeping", p.keeping)));
}

export async function mount(el, opts = {}) {
  const id = `items-${++mounts}`;
  const data = await baked("items");
  if (!data) {
    el.replaceChildren(h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "No tables" }), " The parts tables did not load, so there is nothing to draw."));
    return { unmount() {} };
  }
  const ask = await open("items", data);
  const beasts = ask("beasts");
  const uses = ask("uses");
  const want = String(opts.monster ?? "").trim().toLowerCase();
  const only = beasts.find((b) => b.monster.toLowerCase() === want);

  // the draw
  const ceiling = h("select", { class: "px-select", id: `${id}-ceiling` },
    GRADES.map((g, i) => h("option", { value: g, text: i === GRADES.length - 1 ? "Any Grade" : `Grade ${g} or below` })));
  const use = h("select", { class: "px-select", id: `${id}-use` }, h("option", { value: "any", text: "Any use" }), uses.map((u) => h("option", { value: u, text: u })));
  const count = h("select", { class: "px-select", id: `${id}-count` }, [1, 2, 3, 4, 5, 6].map((n) => h("option", { value: n, text: n })));
  const drawBtn = h("button", { class: "px-btn is-primary is-big", type: "button", text: "Draw" });
  const drawOut = h("div", { "data-stack": true, "aria-live": "polite" });
  const drawWarn = h("div");
  const counted = data.rarities.filter((r) => r.weight > 0).map((r) => `${r.rarity} ${r.weight.toLocaleString("en-US")}`).join(", ");
  const never = data.rarities.filter((r) => r.weight === 0).map((r) => r.rarity).join(" and ");
  const how = h("p", { class: "px-note" },
    `A part comes up as often as places of its rarity stand in the Inner World by the halls' count (${counted}).${never ? ` ${never} parts are never drawn; each shows in its beast's kill.` : ""}`);
  const drawPanel = h("div", { class: "px-stack" },
    h("div", { class: "px-row" },
      h("label", { class: "px-field", for: ceiling.id }, h("span", { class: "px-label", text: "Nothing above" }), ceiling),
      h("label", { class: "px-field", for: use.id }, h("span", { class: "px-label", text: "Goes to" }), use),
      h("label", { class: "px-field", for: count.id }, h("span", { class: "px-label", text: "How many" }), count)),
    h("div", { class: "px-row" }, drawBtn),
    drawWarn, drawOut, how);

  // the kill
  const beast = h("select", { class: "px-select", id: `${id}-beast` }, beasts.map((b) => h("option", { value: b.monster, text: `${b.monster} · ${b.grade ? `Grade ${b.grade}` : "no Grade"}` })));
  const killOut = h("div", { "data-stack": true, "aria-live": "polite" });
  const killPanel = h("div", { class: "px-stack" },
    only ? null : h("div", { class: "px-row" }, h("label", { class: "px-field", for: beast.id }, h("span", { class: "px-label", text: "Beast" }), beast)),
    killOut);

  function drawKill() {
    try {
      const k = ask("kill", { monster: beast.value });
      fill(killOut,
        h("p", { class: "px-note" }, h("span", { class: "px-label", text: `What the ${k.monster} yields` }), ` ${k.parts.length} part${k.parts.length === 1 ? "" : "s"}, from the `, h("a", { href: href(k.page), class: "internal", text: "Catalogue of Lines" }), "."),
        k.parts.map((p) => partCard(p, false)));
    } catch (e) {
      fill(killOut, h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "No kill" }), ` ${sentence(e.message)}`));
    }
  }

  function draw() {
    try {
      const r = ask("draw", { seed: seed(), ceiling: ceiling.value, use: use.value, count: Number(count.value) });
      fill(drawOut, r.drawn.map((p) => partCard(p, true)));
      fill(drawWarn);
    } catch (e) {
      fill(drawOut);
      fill(drawWarn, h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "Nothing to draw" }), ` ${sentence(e.message)}`));
    }
  }

  // two views, a draw and a kill, as tabs; a monster page's block is its kill alone
  const views = [["draw", "Draw", drawPanel], ["kill", "From a kill", killPanel]];
  const tabs = {};
  let tablist = null;
  const panels = {};
  if (only) {
    beast.value = only.monster;
    el.replaceChildren(killPanel);
  } else {
    tablist = h("div", { class: "px-tabs", role: "tablist", "aria-label": "Items" });
    for (const [key, name, body] of views) {
      const pid = `${id}-${key}`;
      panels[key] = h("div", { class: "px-tabpanel", role: "tabpanel", id: pid, "aria-labelledby": `${pid}-tab` }, body);
      tabs[key] = h("button", { class: "px-tab", type: "button", role: "tab", id: `${pid}-tab`, "aria-controls": pid, text: name, onclick: () => show(key) });
      tablist.append(tabs[key]);
    }
    el.replaceChildren(h("div", { class: "px-stack" }, tablist, panels.draw, panels.kill));
  }

  function show(key) {
    for (const [k] of views) {
      if (!tabs[k]) continue;
      tabs[k].setAttribute("aria-selected", String(k === key));
      tabs[k].setAttribute("tabindex", k === key ? "0" : "-1");
      panels[k].hidden = k !== key;
    }
  }
  const onKey = (e) => {
    const order = views.map((v) => v[0]);
    const at = order.findIndex((k) => tabs[k].getAttribute("aria-selected") === "true");
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: order.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const k = order[(to + order.length) % order.length];
    show(k);
    tabs[k].focus();
  };
  if (tablist) tablist.addEventListener("keydown", onKey);

  beast.addEventListener("change", drawKill);
  drawBtn.addEventListener("click", draw);

  const g = String(opts.ceiling ?? "").trim().toUpperCase();
  ceiling.value = GRADES.includes(g) ? g : "EX";
  const u = uses.find((x) => x.toLowerCase() === String(opts.use ?? "").trim().toLowerCase());
  use.value = u || "any";
  fill(drawOut);
  fill(drawWarn);
  drawKill();
  if (!only) show("draw");

  return {
    unmount() {
      if (tablist) tablist.removeEventListener("keydown", onKey);
      beast.removeEventListener("change", drawKill);
      drawBtn.removeEventListener("click", draw);
    },
  };
}
