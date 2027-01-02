// Travel time: how many days a road, a route or a stretch of miles takes, by the way one goes. The
// engine (wotr_tools.js) reads the Roads and Routes catalogue's miles and the Vessels and Ways
// catalogue's miles a day as baked (data/travel.json) and reckons; this file only draws what it
// answers, in the pixel UI kit's classes (rust/site/PIXEL-UI.md), and sets no style.
//
// A page sets it with a wotr-tool block. Every option is a string, and a missing or bad one falls
// back to its default:
//
//   road      a road or route as the catalogue names it, such as The salt road (the first with miles)
//   way       a vessel or way as the catalogue names it, such as River barge (the first the road suits)
//   miles     miles of one's own, in place of a road

import { baked, open } from "./wotr_tools.js";

const OWN = "";
const SECTIONS = ["On land", "On water", "In the air", "Under the earth"];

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

const fmt = (n) => (Math.round(n * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
const span = (lo, hi) => (lo === hi ? fmt(lo) : `${fmt(lo)} to ${fmt(hi)}`);

// days as a reader says them: whole days, and under a day when the trip is shorter
function daysWords(lo, hi) {
  const a = lo < 1 ? null : Math.round(lo);
  const b = hi < 1 ? null : Math.round(hi);
  if (b === null) return "Under a day";
  if (a === null) return `Under a day to ${b} day${b === 1 ? "" : "s"}`;
  if (a === b) return `About ${a} day${a === 1 ? "" : "s"}`;
  return `${a} to ${b} days`;
}

export async function mount(el, opts = {}) {
  const id = `travel-${++mounts}`;
  const data = await baked("travel");
  if (!data) {
    el.replaceChildren(h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "No tables" }), " The roads and vessels did not load, so there is nothing to reckon by."));
    return { unmount() {} };
  }
  const ask = await open("travel", data);
  const all = ask("ways");
  const roads = all.roads.filter((r) => r.lo !== null && r.lo !== undefined);
  const unroaded = all.roads.filter((r) => r.lo === null || r.lo === undefined);
  const ways = all.ways.filter((w) => w.paces.length);
  const unpaced = all.ways.filter((w) => !w.paces.length);

  const road = h("select", { class: "px-select", id: `${id}-road` },
    h("option", { value: OWN, text: "Miles of my own" }),
    [["road", "Great roads"], ["route", "Long routes"]].map(([k, label]) => h("optgroup", { label }, roads.filter((r) => r.kind === k).map((r) => h("option", { value: r.name, text: r.name })))));
  const miles = h("input", { class: "px-input", id: `${id}-miles`, inputmode: "decimal", autocomplete: "off", spellcheck: "false", value: "100" });
  const way = h("select", { class: "px-select", id: `${id}-way` });
  const pace = h("select", { class: "px-select", id: `${id}-pace` });
  const paceBox = h("div");
  const warn = h("div");
  const result = h("div", { "data-stack": true, "aria-live": "polite" });

  el.replaceChildren(h("div", { class: "px-stack" },
    h("div", { class: "px-row" },
      h("label", { class: "px-field", for: road.id }, h("span", { class: "px-label", text: "Road or route" }), road),
      h("label", { class: "px-field", for: miles.id }, h("span", { class: "px-label", text: "Miles" }), miles)),
    h("div", { class: "px-row" },
      h("label", { class: "px-field", for: way.id }, h("span", { class: "px-label", text: "Going by" }), way),
      paceBox),
    warn, result,
    h("details", { class: "px-inset" },
      h("summary", { class: "px-label", text: `Roads with no miles: ${unroaded.length}` }),
      h("div", { class: "px-stack" }, unroaded.map((r) => h("div", { class: "px-field" }, h("span", { class: "px-label", text: r.name }), h("span", { text: `${sentence(r.distance)} ${sentence(r.time)}` }))))),
    h("details", { class: "px-inset" },
      h("summary", { class: "px-label", text: `Ways with no miles a day: ${unpaced.length}` }),
      h("div", { class: "px-stack" }, unpaced.map((w) => h("div", { class: "px-field" }, h("span", { class: "px-label", text: w.name }), h("span", { text: sentence(w.speed) }))))),
    h("p", { class: "px-note" },
      "The days are the road book's miles over the vessel roll's miles a day, and nothing more: no rest days, weather, tolls or waiting at a ford. Where the road book gives its own time, its time stands, and the sum is a check on it. A way the rolls give only in miles an hour has no day here, since no page says how many hours it goes. ",
      h("a", { href: href(all.page), class: "internal", text: "The Roads and Routes" }), " and ",
      h("a", { href: href(all.vessels_page), class: "internal", text: "Vessels and Ways" }), ".")));

  const theRoad = () => roads.find((r) => r.name === road.value) || null;

  function drawWays() {
    const keep = way.value;
    const r = theRoad();
    const fits = r ? ways.filter((w) => r.sections.includes(w.section)) : ways;
    const list = fits.length ? fits : ways;
    way.replaceChildren(...SECTIONS.map((s) => list.filter((w) => w.section === s)).filter((g) => g.length)
      .map((g) => h("optgroup", { label: g[0].section }, g.map((w) => h("option", { value: w.name, text: w.name })))));
    if (list.some((w) => w.name === keep)) way.value = keep;
    miles.disabled = !!r;
    if (r) miles.value = r.lo === r.hi ? String(r.lo) : `${r.lo} to ${r.hi}`;
  }

  function drawPaces() {
    const w = ways.find((x) => x.name === way.value);
    pace.replaceChildren(...(w ? w.paces : []).map((p, i) => h("option", { value: i, text: p.words })));
    fill(paceBox, w && w.paces.length > 1 ? h("label", { class: "px-field", for: pace.id }, h("span", { class: "px-label", text: "Pace" }), pace) : null);
  }

  function reckon() {
    const r = theRoad();
    let a;
    try {
      a = ask("route", { way: way.value, pace: Number(pace.value) || 0, road: r ? r.name : null, miles: r ? null : miles.value.trim() });
    } catch (e) {
      fill(result);
      fill(warn, h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "Nothing to reckon" }), ` ${sentence(e.message)}`));
      return;
    }
    fill(warn);
    const w = ways.find((x) => x.name === a.way);
    const card = h("div", { class: "px-card" },
      h("div", { class: "px-card-head", text: r ? `${r.name} · ${a.way}` : a.way }),
      h("div", { class: "px-card-value", text: daysWords(a.days.lo, a.days.hi) }),
      h("div", { class: "px-card-name", text: `${span(a.miles.lo, a.miles.hi)} miles at ${a.pace.words}` }),
      r ? h("div", { class: "px-card-line", text: `The road book: ${sentence(r.time)}` }) : null,
      a.suits ? null : h("div", { class: "px-card-line", text: `${a.way} does not go by this road's way: ${r.medium}.` }));
    const roadBox = r ? h("div", { class: "px-inset" },
      h("div", { class: "px-label", text: `${r.name}, from the Roads and Routes` }),
      r.kind === "route" ? line("From", `${r.from} to ${r.to}`) : line("From and to", r.from),
      line("Medium", r.medium),
      line("Distance", r.distance)) : null;
    const wayBox = h("div", { class: "px-inset" },
      h("div", { class: "px-label", text: `${w.name}, from Vessels and Ways` }),
      line("Speed", w.speed),
      line("Carries", w.capacity),
      line("Range", w.range),
      line("Cost", w.cost),
      line("Hazard and counter", w.hazard));
    fill(result, card, roadBox, wayBox);
  }

  const onRoad = () => {
    drawWays();
    drawPaces();
    reckon();
  };
  const onWay = () => {
    drawPaces();
    reckon();
  };
  road.addEventListener("change", onRoad);
  miles.addEventListener("input", reckon);
  way.addEventListener("change", onWay);
  pace.addEventListener("change", reckon);

  // the opening state: the road, way or miles a page set
  const low = (v) => String(v ?? "").trim().toLowerCase();
  const r0 = roads.find((r) => low(r.name) === low(opts.road));
  const own = opts.miles !== undefined && String(opts.miles).trim() && !r0;
  road.value = own ? OWN : (r0 || roads[0] || { name: OWN }).name;
  if (own) miles.value = String(opts.miles).trim();
  drawWays();
  const w0 = [...way.options].find((o) => low(o.value) === low(opts.way));
  if (w0) way.value = w0.value;
  drawPaces();
  reckon();

  return {
    unmount() {
      road.removeEventListener("change", onRoad);
      miles.removeEventListener("input", reckon);
      way.removeEventListener("change", onWay);
      pace.removeEventListener("change", reckon);
    },
  };
}
