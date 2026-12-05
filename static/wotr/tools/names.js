// Names by culture: a name in the sound of a chosen culture, built from that culture's element bank
// by the rule its page gives. The engine (wotr_tools.js) reads the banks as baked (data/names.json)
// and throws the names; this file only draws what it answers, in the pixel UI kit's classes
// (rust/site/PIXEL-UI.md), and sets no style.
//
// A page sets it with a wotr-tool block. Every option is a string, and a missing or bad one falls
// back to its default:
//
//   culture   moto, yukari, mahuo, elven or beastkin (moto)

import { baked, open, seed } from "./wotr_tools.js";

const COUNT = 6;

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

export async function mount(el, opts = {}) {
  const id = `names-${++mounts}`;
  const data = await baked("names");
  if (!data) {
    el.replaceChildren(h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "No banks" }), " The naming banks did not load, so there is nothing to build a name from."));
    return { unmount() {} };
  }
  const ask = await open("names", data);
  const cultures = ask("cultures");

  const culture = h("select", { class: "px-select", id: `${id}-culture` }, cultures.map((c) => h("option", { value: c.id, text: c.name })));
  const slots = h("div", { class: "px-row" });
  const nameBtn = h("button", { class: "px-btn is-primary is-big", type: "button", text: "Name them" });
  const warn = h("div");
  const how = h("div");
  const result = h("div", { "data-stack": true, "aria-live": "polite" });
  let selects = [];

  el.replaceChildren(h("div", { class: "px-stack" },
    h("div", { class: "px-row" }, h("label", { class: "px-field", for: culture.id }, h("span", { class: "px-label", text: "Culture" }), culture)),
    slots,
    h("div", { class: "px-row" }, nameBtn),
    warn, result, how));

  const current = () => cultures.find((c) => c.id === culture.value) || cultures[0];

  function drawSlots() {
    const c = current();
    selects = c.slots.map((s, i) => h("select", { class: "px-select", id: `${id}-slot-${i}` },
      s.optional ? h("option", { value: "none", text: "Leave out" }) : null,
      h("option", { value: "any", text: "Any" }),
      s.pool.map((e) => h("option", { value: e.text, text: `${e.text} · ${e.meaning}` }))));
    slots.replaceChildren(...c.slots.map((s, i) => h("label", { class: "px-field", for: selects[i].id }, h("span", { class: "px-label", text: s.label }), selects[i])));
    fill(how, h("p", { class: "px-note" },
      h("span", { class: "px-label", text: `How a ${c.name} name is built` }), ` ${sentence(c.how)} `,
      h("a", { href: href(c.page), class: "internal", text: "Read the bank" })));
    fill(result);
  }

  // which parts the records attest and which the bank coined
  // (an element the page leaves unmarked is called what the page calls it, or nothing)
  function said(parts) {
    const c = current();
    const on = parts.filter((p) => p.attested).map((p) => p.text);
    const off = c.unmarked ? parts.filter((p) => !p.attested).map((p) => p.text) : [];
    return [on.length ? `Attested: ${on.join(", ")}` : "", off.length ? sentence(`${c.unmarked}: ${off.join(", ")}`).replace(/\.$/, "") : ""].filter(Boolean).join(" · ") || null;
  }

  function drawNames(r) {
    fill(result, r.names.map((n) => h("div", { class: "px-card" },
      h("div", { class: "px-card-name", text: n.name }),
      h("div", { class: "px-card-line", text: n.parts.map((p) => `${p.text} (${p.meaning})`).join(" + ") }),
      said(n.parts) ? h("div", { class: "px-card-line", text: said(n.parts) }) : null)));
  }

  function name() {
    const fix = {};
    selects.forEach((s, i) => (fix[i] = s.value));
    try {
      drawNames(ask("name", { culture: culture.value, seed: seed(), count: COUNT, fix }));
      fill(warn);
    } catch (e) {
      fill(warn, h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "No name" }), ` ${sentence(e.message)}`));
    }
  }

  culture.addEventListener("change", drawSlots);
  nameBtn.addEventListener("click", name);

  const want = String(opts.culture ?? "").trim().toLowerCase();
  const match = cultures.find((c) => c.id === want || c.name.toLowerCase() === want);
  if (match) culture.value = match.id;
  drawSlots();

  return {
    unmount() {
      culture.removeEventListener("change", drawSlots);
      nameBtn.removeEventListener("click", name);
    },
  };
}
