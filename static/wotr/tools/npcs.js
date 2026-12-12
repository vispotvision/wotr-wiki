// NPCs: a walk-on person, drawn from a culture of the four quarters and a trade on the Works and
// Days register, named in their people's way where a bank holds one. The engine (wotr_tools.js)
// reads the Cultures Catalogue, the trades and the name banks as baked (data/npcs.json) and draws;
// this file only draws what it answers, in the pixel UI kit's classes (rust/site/PIXEL-UI.md), and
// sets no style.
//
// A page sets it with a wotr-tool block. Every option is a string, and a missing or bad one falls
// back to its default:
//
//   world     The Inner World, The New World or The Outer World (any)
//   culture   a culture's name as the Catalogue writes it (any of the world's)
//   family    a trade family as the Works and Days heads it, such as The ground trades (any)

import { baked, open, seed } from "./wotr_tools.js";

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

function line(label, words) {
  return words ? h("p", {}, h("span", { class: "px-label", text: label }), ` ${sentence(words)}`) : null;
}

// how the draw came to it, leaving out what the reader picked
const odds = (ch) => [ch.culture < 1 ? `their culture one of ${Math.round(1 / ch.culture)}` : null, ch.trade < 1 ? `their trade one of ${Math.round(1 / ch.trade)}` : null].filter(Boolean).join(" · ");

export async function mount(el, opts = {}) {
  const id = `npcs-${++mounts}`;
  const data = await baked("npcs");
  if (!data) {
    el.replaceChildren(h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "No tables" }), " The cultures and trades did not load, so there is nobody to draw."));
    return { unmount() {} };
  }
  const ask = await open("npcs", data);
  const worlds = ask("worlds");
  const families = ask("families");

  const world = h("select", { class: "px-select", id: `${id}-world` },
    h("option", { value: "any", text: "Any world" }), worlds.map((w) => h("option", { value: w.world, text: w.world })));
  const culture = h("select", { class: "px-select", id: `${id}-culture` });
  const family = h("select", { class: "px-select", id: `${id}-family` },
    h("option", { value: "any", text: "Any trade" }), families.map((f) => h("option", { value: f, text: f })));
  const makeBtn = h("button", { class: "px-btn is-primary is-big", type: "button", text: "Make one" });
  const warn = h("div");
  const result = h("div", { "data-stack": true, "aria-live": "polite" });
  const how = h("p", { class: "px-note" },
    "The pages count nobody by culture or by trade, so each culture of the world chosen and each trade of the family chosen comes up as often as any other. The field employs most of the four quarters: keep the draw to the ground trades for the likeliest walk-on. The Nine are not drawn; the trades register is the four quarters' own. ",
    h("a", { href: href(data.page), class: "internal", text: "The Cultures Catalogue" }), " and ",
    h("a", { href: href(data.trades_page), class: "internal", text: "The Works and Days" }), ".");

  el.replaceChildren(h("div", { class: "px-stack" },
    h("div", { class: "px-row" },
      h("label", { class: "px-field", for: world.id }, h("span", { class: "px-label", text: "World" }), world),
      h("label", { class: "px-field", for: culture.id }, h("span", { class: "px-label", text: "Culture" }), culture),
      h("label", { class: "px-field", for: family.id }, h("span", { class: "px-label", text: "Trade" }), family)),
    h("div", { class: "px-row" }, makeBtn),
    warn, result, how));

  function drawCultures() {
    const keep = culture.value;
    const ws = world.value === "any" ? worlds : worlds.filter((w) => w.world === world.value);
    culture.replaceChildren(h("option", { value: "any", text: "Any culture" }),
      ...ws.flatMap((w) => w.cultures.map((c) => h("option", { value: c.name, text: c.name }))));
    if ([...culture.options].some((o) => o.value === keep)) culture.value = keep;
  }

  function draw(r) {
    const c = r.culture;
    const t = r.trade;
    const n = r.name;
    const card = h("div", { class: "px-card is-new" },
      h("div", { class: "px-card-head", text: c.name }),
      h("div", { class: "px-card-name", text: n ? n.name : t.name }),
      n ? h("div", { class: "px-card-line", text: `${t.name} · ${t.family}` }) : h("div", { class: "px-card-line", text: t.family }),
      n ? h("div", { class: "px-card-line", text: n.parts.map((p) => `${p.text} (${p.meaning})`).join(" + ") }) : null,
      odds(r.chance) ? h("div", { class: "px-card-line", text: sentence(odds(r.chance)).replace(/\.$/, "") }) : null);
    const trade = h("div", { class: "px-inset" },
      h("div", { class: "px-label", text: `${t.name}, from the Works and Days` }),
      line("The work", t.work),
      line("What it costs", t.cost),
      line("What it pays", t.pays));
    const people = h("div", { class: "px-inset" },
      h("div", { class: "px-label", text: `${c.name}, from the Cultures Catalogue` }),
      line("Where they live", c.where),
      line("Of the peoples", c.peoples),
      line("What they fight for", c.fights),
      line("How they are named", c.tongue),
      line("Dress and food", c.dress),
      line("Law and family", c.law),
      line("Faith", c.faith));
    const bank = n ? h("p", { class: "px-note" },
      h("span", { class: "px-label", text: "The name" }), " Built by their people's own rule, from their element bank. ",
      h("a", { href: href(n.page), class: "internal", text: "Read the bank" })) : null;
    fill(result, card, bank, trade, people);
  }

  function make() {
    try {
      draw(ask("npc", { seed: seed(), world: world.value, culture: culture.value, family: family.value }));
      fill(warn);
    } catch (e) {
      fill(result);
      fill(warn, h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "Nobody to draw" }), ` ${sentence(e.message)}`));
    }
  }

  const onWorld = () => {
    drawCultures();
    fill(result);
  };
  const onChange = () => fill(result);
  world.addEventListener("change", onWorld);
  culture.addEventListener("change", onChange);
  family.addEventListener("change", onChange);
  makeBtn.addEventListener("click", make);

  // the opening state: the world, culture and trade a page set, with nobody drawn yet
  const low = (v) => String(v ?? "").trim().toLowerCase();
  const w = worlds.find((x) => low(x.world) === low(opts.world) || low(x.world.replace(/^The /, "")) === low(opts.world));
  const home = worlds.find((x) => x.cultures.some((c) => low(c.name) === low(opts.culture)));
  world.value = (home || w || { world: "any" }).world;
  drawCultures();
  const cm = home && home.cultures.find((c) => low(c.name) === low(opts.culture));
  if (cm) culture.value = cm.name;
  const f = families.find((x) => low(x) === low(opts.family));
  family.value = f || "any";
  fill(result);
  fill(warn);

  return {
    unmount() {
      world.removeEventListener("change", onWorld);
      culture.removeEventListener("change", onChange);
      family.removeEventListener("change", onChange);
      makeBtn.removeEventListener("click", make);
    },
  };
}
