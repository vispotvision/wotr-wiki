// The coin converter: a sum in one coin of the four quarters, in copper, on the western ladder and in
// every other coin the Coin of the Meridian quotes against the mark. The engine
// (wotr_tools.js) reads the page's ladder and table as baked (data/coins.json) and reckons; this
// file only draws what it answers, in the pixel UI kit's classes (rust/site/PIXEL-UI.md), and sets no
// style.
//
// A page sets it with a wotr-tool block. Every option is a string, and a missing or bad one falls
// back to its default:
//
//   from      a coin's name as the page writes it, such as The salt bar (The gold mark)
//   amount    how many of it (1)

import { baked, open } from "./wotr_tools.js";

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

// a figure as a reader says it: whole numbers with commas, the rest to two places
function fmt(n) {
  if (n > 0 && n < 0.01) return "less than a hundredth";
  const r = Math.round(n * 100) / 100;
  return r.toLocaleString("en-US", { maximumFractionDigits: 2 });
}
const same = (a, b) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a));
const span = (lo, hi) => (same(lo, hi) ? fmt(lo) : `${fmt(lo)} to ${fmt(hi)}`);

export async function mount(el, opts = {}) {
  const id = `coins-${++mounts}`;
  const data = await baked("coins");
  if (!data) {
    el.replaceChildren(h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "No table" }), " The coin table did not load, so there is nothing to reckon by."));
    return { unmount() {} };
  }
  const ask = await open("coins", data);
  const { coins, ladder } = ask("coins");
  const from = coins.filter((c) => c.rates.length === 1);
  const unquoted = coins.filter((c) => c.rates.length === 0);

  const amount = h("input", { class: "px-input", id: `${id}-amount`, inputmode: "decimal", autocomplete: "off", spellcheck: "false", value: "1" });
  const coin = h("select", { class: "px-select", id: `${id}-coin` }, from.map((c) => h("option", { value: c.name, text: c.name })));
  const warn = h("div");
  const result = h("div", { "data-stack": true, "aria-live": "polite" });
  const list = h("div", { class: "px-stack" });
  const summary = h("summary", { class: "px-label" });

  el.replaceChildren(h("div", { class: "px-stack" },
    h("div", { class: "px-row" },
      h("label", { class: "px-field", for: amount.id }, h("span", { class: "px-label", text: "How many" }), amount),
      h("label", { class: "px-field", for: coin.id }, h("span", { class: "px-label", text: "Of" }), coin)),
    warn, result,
    h("details", { class: "px-inset" },
      h("summary", { class: "px-label", text: `Not quoted against the mark: ${unquoted.length}` }),
      h("div", { class: "px-stack" }, unquoted.map((c) => h("div", { class: "px-field" },
        h("span", { class: "px-label", text: c.name }), h("span", { text: sentence(c.worth) }))))),
    h("p", { class: "px-note" },
      `The rates are the page's own, read against its ladder: 1 gold mark is ${fmt(ladder.gold / ladder.silver)} silver marks and ${fmt(ladder.gold)} copper, and 1 silver mark is ${fmt(ladder.silver)} copper. What a worth says after its first clause, like the salt bar in a hard winter or the Kharven mark in siege years, is shown and not reckoned. `,
      h("a", { href: href(data.page), class: "internal", text: "The Coin of the Meridian" }), ".")));
  const details = h("details", { class: "px-inset" }, summary, list);

  function reckon() {
    const c = from.find((x) => x.name === coin.value);
    let r;
    try {
      r = ask("convert", { amount: amount.value.trim(), from: coin.value });
    } catch (e) {
      fill(result);
      fill(warn, h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "Nothing to reckon" }), ` ${sentence(e.message)}`));
      return;
    }
    fill(warn);
    const copper = `${r.low ? "As little as " : ""}${span(r.copper.lo, r.copper.hi)} copper`;
    const m = r.marks;
    const card = h("div", { class: "px-card" },
      h("div", { class: "px-card-head", text: `${fmt(r.amount)} × ${r.from}` }),
      h("div", { class: "px-card-value", text: copper }),
      m ? h("div", { class: "px-card-name", text: `${fmt(m.gold)} gold · ${fmt(m.silver)} silver · ${fmt(m.copper)} copper` }) : null,
      h("div", { class: "px-card-line", text: `Worth: ${sentence(c.worth)}` }));
    const others = r.into.filter((x) => x.name !== r.from);
    summary.textContent = `In the other coins: ${others.length}`;
    list.replaceChildren(...others.map((x) => h("div", { class: "px-field" },
      h("span", { class: "px-label", text: x.words ? `${x.name}, ${x.words}` : x.name }),
      h("span", { text: `${x.low ? "As many as " : ""}${span(x.lo, x.hi)}` }))));
    details.open = true;
    fill(result, card, details);
  }

  amount.addEventListener("input", reckon);
  coin.addEventListener("change", reckon);

  const want = String(opts.from ?? "").trim().toLowerCase();
  const match = from.find((c) => c.name.toLowerCase() === want);
  coin.value = (match || from.find((c) => c.name === "The gold mark") || from[0]).name;
  if (opts.amount !== undefined && String(opts.amount).trim()) amount.value = String(opts.amount).trim();
  reckon();

  return {
    unmount() {
      amount.removeEventListener("input", reckon);
      coin.removeEventListener("change", reckon);
    },
  };
}
