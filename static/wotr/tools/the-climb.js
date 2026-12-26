// The Climb: where a Level stands, the Stage it is tall enough to hold, and what the next step asks.
// The engine (wotr_tools.js) reads every figure from the Level Table and the Stage Table as baked
// (data/climb.json) and holds their words; this file only draws what it answers, in the pixel UI
// kit's classes (rust/site/PIXEL-UI.md), and sets no style but a meter's width.
//
// Level, experience banked and Stage are three ways into one answer: change one and the other two
// follow. A Stage jumps to its door, the first Level that can hold it.
//
// A page sets it with a wotr-tool block. Every option is a string, and a missing or bad one falls
// back to its default:
//
//   level   1 to 500, or past it (1)
//   exp     experience banked, in place of a Level
//   stage   1 to 16, or I to XVI: open at that Stage's door, in place of a Level

import { baked, open } from "./wotr_tools.js";

const NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI"];
const TOP = 500;
const STAGE_ROWS = [
  ["ceiling", "Stat ceiling"],
  ["mastery", "Mastery ceiling"],
  ["lenses", "Lenses"],
  ["threshold", "Threshold points"],
  ["crystal", "Crystal look"],
  ["like", "What it is like"],
  ["how_many", "How many"],
  ["threaten", "What one can threaten"],
];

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

const n = (x) => Number(x).toLocaleString("en-US");
const stageName = (s) => (s && s.name ? `Stage ${s.numeral} — ${s.name}` : s ? `Stage ${s.numeral}` : "");

function sentence(s) {
  const t = String(s).trim();
  return t.charAt(0).toUpperCase() + t.slice(1) + (/[.!?"]$/.test(t) ? "" : ".");
}

// a whole number from an option or a field ("1,200" reads), or null
function whole(s) {
  const t = String(s ?? "").trim().replace(/,/g, "");
  return /^\d{1,12}$/.test(t) ? parseInt(t, 10) : null;
}

function stageOf(s) {
  const t = String(s ?? "").trim().toUpperCase().replace(/^STAGE\s+/, "");
  const i = NUMERALS.indexOf(t);
  if (i >= 0) return i + 1;
  const v = whole(t);
  return v >= 1 && v <= 16 ? v : null;
}

function meter(label, done, span) {
  const pct = span > 0 ? Math.max(0, Math.min(100, Math.round((done * 100) / span))) : 0;
  return h("div", { class: "px-bar", role: "meter", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": pct }, h("i", { style: `width:${pct}%` }));
}

export async function mount(el, opts = {}) {
  const id = `climb-${++mounts}`;
  const data = await baked("climb");
  if (!data) {
    el.replaceChildren(h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "No tables" }), " The Level Table and the Stage Table did not load, so the Climb has nothing to read."));
    return { unmount() {} };
  }
  const ask = await open("climb", data);

  const level = h("input", { class: "px-input", type: "number", min: 1, step: 1, inputmode: "numeric", id: `${id}-level` });
  const exp = h("input", { class: "px-input", type: "number", min: 0, step: 1, inputmode: "numeric", id: `${id}-exp` });
  const stage = h("select", { class: "px-select", id: `${id}-stage` },
    NUMERALS.map((r, i) => h("option", { value: i + 1, text: data.stages && data.stages[i] && data.stages[i].name ? `${r} ${data.stages[i].name}` : r })));
  const warn = h("div");
  const ladder = h("ul", { class: "px-chips", "aria-label": "The sixteen Stages, those this Level can hold lit" });
  const card = h("div", { class: "px-card", "aria-live": "polite" });
  const person = h("div");
  const strain = h("div");
  const steps = h("div", { "data-stack": true });
  const row = h("div", { class: "px-inset" });
  const notes = h("div", { "data-stack": true });

  el.replaceChildren(h("div", { class: "px-stack" },
    h("div", { class: "px-row" },
      h("label", { class: "px-field", for: level.id }, h("span", { class: "px-label", text: "Level" }), level),
      h("label", { class: "px-field", for: exp.id }, h("span", { class: "px-label", text: "Experience banked" }), exp),
      h("label", { class: "px-field", for: stage.id }, h("span", { class: "px-label", text: "Stage held" }), stage)),
    warn, ladder, card, person, strain, steps, row, notes));

  function bad(input, words) {
    for (const f of [level, exp]) f.removeAttribute("aria-invalid");
    if (input) input.setAttribute("aria-invalid", "true");
    fill(warn, words ? h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "Not a step on the Climb" }), ` ${sentence(words)}`) : null);
  }

  function draw(a, from) {
    bad(null, null);
    const past = a.level === null || a.level === undefined;
    const s = a.stage || {};
    if (from !== "level") level.value = past ? "" : a.level;
    if (from !== "exp") exp.value = past ? (a.banked ?? "") : (a.banked ?? a.exp);
    if (from !== "stage") stage.value = a.held;
    level.placeholder = past ? "past 500" : "";

    ladder.replaceChildren(...NUMERALS.map((r, i) => h("li", {
      class: `px-chip${i + 1 <= a.held ? " is-hi" : " is-off"}`,
      title: data.stages && data.stages[i] ? stageName(data.stages[i]) : r,
      text: r,
    })));

    const lines = past
      ? [`Experience: ${a.past.exp}`, `Stat points: ${a.past.points}`, `Fighting-skill cap ${a.past.skill} of 90`]
      : [
        `${n(a.exp)} experience banked on arriving${a.into ? `, and ${n(a.into)} into the Level` : ""}`,
        `${a.points} stat points this Level, at most ${a.cap} into one Sub-Stat`,
        `Fighting-skill cap ${a.skill} of 90`,
      ];
    card.replaceChildren(
      h("div", { class: "px-card-head", text: "The highest Stage held" }),
      h("div", { class: "px-card-value", text: past ? "Past 500" : `Level ${a.level}` }),
      h("div", { class: "px-card-name", text: `${stageName(s)} · ${past ? a.past.rank : a.rank}` }),
      ...lines.map((t) => h("div", { class: "px-card-line", text: t })));

    const who = past ? a.past.person : a.person;
    fill(person, who ? h("p", { class: "px-note" }, h("span", { class: "px-label", text: a.person_from ? `A person here, as at Level ${a.person_from}` : "A person here" }), ` ${sentence(who)}`) : null);
    fill(strain, !past && a.strain ? h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "Residual Strain if no Catalyst" }), ` ${sentence(a.strain)}`) : null);

    const parts = [];
    if (!past && a.next) {
      parts.push(h("div", { class: "px-field" },
        h("span", { class: "px-label", text: "The next Level" }),
        h("span", { text: `Level ${a.next.level} at ${n(a.next.exp)}: ${n(a.next.more)} more` }),
        a.step ? meter(`Into Level ${a.level}`, a.into || 0, a.step) : null));
    } else if (!past && a.top) {
      parts.push(h("div", { class: "px-field" }, h("span", { class: "px-label", text: "The next Level" }), h("span", { text: `Level 501 at ${n(a.exp + (a.step || 0))}, where the table stops numbering` })));
    }
    if (!past && a.door) {
      const d = a.door;
      parts.push(h("div", { class: "px-field" },
        h("span", { class: "px-label", text: "The next door" }),
        h("span", { text: `${stageName(d.stage)} can be held from Level ${d.level}: ${d.levels} Level${d.levels === 1 ? "" : "s"} and ${n(d.more)} experience on` }),
        meter(`Toward ${stageName(d.stage)}`, d.done, d.span)));
    }
    fill(steps, parts);

    fill(row, s.name ? [
      h("div", { class: "px-label", text: `${stageName(s)}, from the Stage Table` }),
      ...STAGE_ROWS.filter(([k]) => s[k]).map(([k, label]) => h("p", {}, h("span", { class: "px-label", text: label }), ` ${s[k]}`)),
    ] : null);
    fill(notes, (a.notes || []).map((t) => h("p", { class: "px-note", text: sentence(t) })));
  }

  function run(op, input, from, field) {
    try {
      draw(ask(op, input), from);
    } catch (e) {
      bad(field, e.message);
    }
  }

  const onLevel = () => {
    const v = whole(level.value);
    if (v === null) return bad(level, "a Level is a whole number, 1 to 500, or past it");
    run("level", { level: v }, "level", level);
  };
  const onExp = () => {
    const v = whole(exp.value);
    if (v === null) return bad(exp, "experience banked is a whole number, 0 or more");
    run("exp", { exp: v }, "exp", exp);
  };
  const onStage = () => {
    try {
      const a = ask("stage", { stage: parseInt(stage.value, 10) });
      draw(a.at, "stage");
      stage.value = String(a.stage.n);
    } catch (e) {
      bad(null, e.message);
    }
  };
  level.addEventListener("change", onLevel);
  exp.addEventListener("change", onExp);
  stage.addEventListener("change", onStage);

  // the opening answer: a Stage's door, banked experience, or a Level
  const st = stageOf(opts.stage);
  const ex = whole(opts.exp);
  if (st) {
    stage.value = String(st);
    onStage();
  } else if (ex !== null) {
    exp.value = ex;
    onExp();
  } else {
    level.value = Math.max(1, whole(opts.level) ?? 1);
    onLevel();
  }

  return {
    unmount() {
      level.removeEventListener("change", onLevel);
      exp.removeEventListener("change", onExp);
      stage.removeEventListener("change", onStage);
    },
  };
}
