// The encounter roller: who or what is met in one of the lands, rolled on that land's own table.
// The engine (wotr_tools.js) reads the lands' beasts tables, the Catalogue of Lines and the Danger
// Ladder as baked (data/encounters.json) and throws the roll; this file only draws what it answers,
// in the pixel UI kit's classes (rust/site/PIXEL-UI.md), and sets no style but a meter's width.
//
// A page sets it with a wotr-tool block. Every option is a string, and a missing or bad one falls
// back to its default:
//
//   land      a land's name, or the last part of its page's address ("all": every land) (all)
//   ceiling   the highest Grade let in, E to EX (EX)
//   code      open on the roll a code holds

import { baked, open, seed } from "./wotr_tools.js";

const GRADES = ["E", "D", "C", "B", "A", "S", "SS", "X", "EX"];

let mounts = 0;

// The card's big figure is the Grade and its name the beast: a beast's name is too long for the
// figure's face at a phone's width.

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
  if (!slug) return null;
  const here = (document.body && document.body.getAttribute("data-slug")) || "index";
  return "../".repeat(here.split("/").length - 1) + slug;
}

const pct = (c) => {
  const p = c * 100;
  return p === 0 ? "never" : p < 1 ? "under 1 in 100" : `${Math.round(p)} in 100`;
};

function meter(label, chance) {
  const w = Math.max(0, Math.min(100, Math.round(chance * 100)));
  return h("div", { class: "px-bar", role: "meter", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": w }, h("i", { style: `width:${w}%` }));
}

export async function mount(el, opts = {}) {
  const id = `encounter-${++mounts}`;
  const data = await baked("encounters");
  if (!data) {
    el.replaceChildren(h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "No tables" }), " The lands' beasts tables did not load, so there is nothing to roll on."));
    return { unmount() {} };
  }
  const ask = await open("encounters", data);
  const lands = ask("lands");

  const land = h("select", { class: "px-select", id: `${id}-land` },
    h("option", { value: "all", text: "Anywhere in the Inner World" }),
    lands.map((l) => h("option", { value: l.name, text: l.name })));
  const ceiling = h("select", { class: "px-select", id: `${id}-ceiling` },
    GRADES.map((g, i) => h("option", { value: g, text: i === GRADES.length - 1 ? "Any Grade" : `Grade ${g} or below` })));
  const rollBtn = h("button", { class: "px-btn is-primary is-big", type: "button", text: "Roll" });
  const codeIn = h("input", { class: "px-input", id: `${id}-code`, spellcheck: "false", autocomplete: "off", placeholder: "a roll code" });
  const readBtn = h("button", { class: "px-btn", type: "button", text: "Read" });
  const warn = h("div");
  const result = h("div", { "data-stack": true, "aria-live": "polite" });
  const list = h("div", { class: "px-stack" });
  const summary = h("summary", { class: "px-label" });
  const how = h("p", { class: "px-note" });

  el.replaceChildren(h("div", { class: "px-stack" },
    h("div", { class: "px-row" },
      h("label", { class: "px-field", for: land.id }, h("span", { class: "px-label", text: "Land" }), land),
      h("label", { class: "px-field", for: ceiling.id }, h("span", { class: "px-label", text: "Nothing above" }), ceiling)),
    h("div", { class: "px-row" }, rollBtn),
    warn, result,
    h("details", { class: "px-inset" }, summary, list, how),
    h("div", { class: "px-row" },
      h("label", { class: "px-field", for: codeIn.id }, h("span", { class: "px-label", text: "Read a roll code" }), codeIn),
      readBtn)));

  function bad(words) {
    fill(warn, words ? h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "Nothing to roll" }), ` ${sentence(words)}`) : null);
  }

  const grades = ask("grades");
  const weights = grades.filter((g) => g.weight > 0 && g.grade !== "E").map((g) => `${g.grade} ${g.weight.toLocaleString("en-US")}`).join(", ");
  how.textContent = `A beast comes up as often as places of its Grade stand in the Inner World by the halls' count (${weights}). E is counted as D. A Grade with none standing, and a beast with no Grade entered, is never rolled.`;

  function drawTable() {
    try {
      const t = ask("table", { land: land.value, ceiling: ceiling.value });
      summary.textContent = `${t.land || "Every land"}: ${t.rows.length} beasts, ${t.drawn} in reach`;
      list.replaceChildren(...t.rows.map((r) => h("div", { class: "px-field" },
        h("span", { class: "px-label", text: `${r.name}${land.value === "all" ? ` · ${r.land}` : ""}` }),
        h("span", { text: `${r.grade ? `Grade ${r.grade}` : r.grade_text} · ${pct(r.chance)}` }),
        r.chance > 0 ? meter(`${r.name}: chance`, r.chance) : null)));
      rollBtn.disabled = t.drawn === 0;
      bad(t.drawn === 0 ? `nothing on this table is Grade ${t.ceiling} or below` : null);
    } catch (e) {
      bad(e.message);
    }
  }

  function line(label, words) {
    return words ? h("p", {}, h("span", { class: "px-label", text: label }), ` ${sentence(words)}`) : null;
  }

  function draw(r) {
    const m = r.met;
    const page = href(m.page || (m.line && m.line.page));
    const card = h("div", { class: "px-card is-new" },
      h("div", { class: "px-card-head", text: `Met in ${m.land}` }),
      h("div", { class: "px-card-value", text: m.grade ? `Grade ${m.grade}` : "No Grade" }),
      h("div", { class: "px-card-name", text: [m.name, m.line && m.line.rare].filter(Boolean).join(" · ") }),
      h("div", { class: "px-card-line", text: sentence(m.where) }),
      m.what ? h("div", { class: "px-card-line", text: sentence(m.what) }) : null,
      h("div", { class: "px-card-line", text: `Its chance on this table: ${pct(m.chance)}` }));
    const facts = m.line ? h("div", { class: "px-inset" },
      h("div", { class: "px-label", text: `${m.line.name}, from the Catalogue of Lines` }),
      line("Stage and Level", m.line.stage),
      line("Threatens", m.line.threatens),
      line("How rare", m.line.rare),
      line("The bill as posted", m.line.bill)) : null;
    const read = page ? h("p", { class: "px-note" }, h("span", { class: "px-label", text: "Read on" }), " ", h("a", { href: page, class: "internal", text: m.line && !m.page ? m.line.name : m.name })) : null;
    const code = r.code ? h("div", { class: "px-row" },
      h("div", { class: "px-field" }, h("span", { class: "px-label", text: "Roll code" }), h("span", { text: r.code }))) : null;
    fill(result, card, facts, read, code);
  }

  function roll() {
    try {
      draw(ask("roll", { land: land.value, ceiling: ceiling.value, seed: seed() }));
      bad(null);
    } catch (e) {
      bad(e.message);
    }
  }

  function readCode() {
    try {
      const r = ask("code", { code: codeIn.value.trim() });
      land.value = r.land || "all";
      ceiling.value = r.ceiling;
      drawTable();
      draw(r);
      bad(null);
    } catch (e) {
      fill(warn, h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "Not a roll code" }), ` ${sentence(e.message)}`));
    }
  }

  const onChange = () => {
    drawTable();
    fill(result);
  };
  land.addEventListener("change", onChange);
  ceiling.addEventListener("change", onChange);
  rollBtn.addEventListener("click", roll);
  readBtn.addEventListener("click", readCode);

  // the opening state: a code's roll, or the land and ceiling a page set, with nothing rolled yet
  const want = String(opts.land ?? "").trim();
  const match = lands.find((l) => l.name.toLowerCase() === want.toLowerCase() || l.page === want || l.page.split("/").pop() === want);
  if (match) land.value = match.name;
  const g = String(opts.ceiling ?? "").trim().toUpperCase();
  ceiling.value = GRADES.includes(g) ? g : "EX";
  drawTable();
  fill(result);
  if (opts.code) {
    codeIn.value = String(opts.code);
    readCode();
  }

  return {
    unmount() {
      land.removeEventListener("change", onChange);
      ceiling.removeEventListener("change", onChange);
      rollBtn.removeEventListener("click", roll);
      readBtn.removeEventListener("click", readCode);
    },
  };
}
