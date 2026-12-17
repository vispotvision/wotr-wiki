// The dice of the Hidden Roll, for a player who throws them in their own hands: the dice roller,
// the contest odds and the Edge builder, three views of one engine. The engine (wotr_tools.js)
// holds every rule, every figure and the rules' own words; this file only draws what it answers,
// in the pixel UI kit's classes (rust/site/PIXEL-UI.md), and sets no style but a meter's width.
//
// Every Edge is built from its parts, as the engine reads them: the stat on the hidden scale, the
// racial modifier, a skill's Level, the read, the ground and the traits that apply. A contest's
// sides carry their parts because a tie can turn on them: the read counts for the side that alone
// holds it, and the ground for the side whose ground is higher. A test, or either side of a
// contest, may take the average and count 11 in place of its dice.
//
// A page sets it with a wotr-tool block; dice-roller.js, contest-odds.js and edge-builder.js set
// one view alone. Every option is a string, and a missing or bad one falls back to its default:
//
//   view      roller, odds or edge: the view it opens on (roller)
//   tabs      off: that view alone, with no tab strip
//   mode      test or contest: the roller's kind of roll (test)
//   stat      a test's stat on the hidden scale, −3 to +33 in threes (+0)
//   target    a test's number: 11, 15, 19, 23 or 27 (15)
//   average   on: the test takes the average (off)
//   a-stat, a-stage, a-average, b-stat, b-stage, b-average
//             a contest's two sides; a Stage is 1 to 16, or I to XVI (+0, I, off)

import { baked, open, seed } from "./wotr_tools.js";

const NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI"];
const VIEWS = [
  { id: "roller", tab: "Roller" },
  { id: "odds", tab: "Odds" },
  { id: "edge", tab: "Edge" },
];
const SIDES = ["a", "b"];
const SIDE = { a: "Side A", b: "Side B" };
const MINUS = "−";
const LOG_MAX = 12;
const TUMBLE_MS = 420;
const FRAME_MS = 70;
// a part's short name on a side's fields, and its name in an Edge's sum
const SHORT = { step: "Stat", racial: "Racial", skill: "Skill Level", read: "The read", ground: "Ground", traits: "Traits" };
const SUM = { step: "stat", racial: "racial", skill: "skill", read: "read", ground: "ground", traits: "traits" };
// what the engine settles of a contest's tie-break, said plainly
const HOLDS = { neither: "neither side", a: "Side A alone", b: "Side B alone", both: "both sides" };
const FAVORS = { even: "even", a: "favors Side A", b: "favors Side B" };
const TIED = {
  read: "A tie, gone to the read",
  spend: "A tie, gone to what is left to spend",
  ground: "A tie, gone to the ground",
  stage: "A tie, gone to the side a Stage above",
  edge: "A tie, gone to the higher Edge",
};

let mounts = 0;

// ------------------------------------------------------------------------------------- helpers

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

// what comes and goes sits in a plain box: the kit's classes set their own display, which the
// hidden attribute cannot override, and an empty box hidden leaves no gap in a stack
const box = (...kids) => fill(h("div"), ...kids);

function fill(el, ...kids) {
  el.replaceChildren(...kids.flat(Infinity).filter(Boolean));
  el.hidden = el.childNodes.length === 0;
  return el;
}

// figures as the page prints them: a true minus sign, and a plus sign where a part adds
const num = (n) => (n < 0 ? MINUS + -n : String(n));
const signed = (n) => (n > 0 ? `+${n}` : num(n));
// a step of the hidden scale, as the rule writes it: +0 at the bottom of the woken steps
const scale = (n) => (n === 0 ? "+0" : signed(n));

// a share of the ways as a percentage, exact to the hundredth, its trailing zeros dropped
const pct = (ways, outOf) => `${Math.round((ways * 10000) / outOf) / 100}%`;

// the engine's words as a sentence
function sentence(s) {
  const t = String(s).trim();
  return t.charAt(0).toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? "" : ".");
}

// a whole number from an option or a field, or the fallback
function whole(s, fallback) {
  const t = String(s ?? "").trim().replace(MINUS, "-");
  return /^[+-]?\d{1,6}$/.test(t) ? parseInt(t, 10) : fallback;
}

// a Stage from an option: 1 to 16, or a numeral
function stageOf(s, fallback) {
  const t = String(s ?? "").trim().toUpperCase().replace(/^STAGE\s+/, "");
  const i = NUMERALS.indexOf(t);
  if (i >= 0) return i + 1;
  const n = whole(t, fallback);
  return n >= 1 && n <= NUMERALS.length ? n : fallback;
}

// a number field's value: an empty field is 0, anything but a whole number is null
function fieldValue(input) {
  const t = input.value.trim();
  if (t === "") return input.validity && input.validity.badInput ? null : 0;
  return whole(t, null);
}

// a list of trait figures from a field, "+2, +2, −1": an empty field is none, and anything but
// whole numbers is null
function traitsOf(text) {
  const list = String(text ?? "").split(/[\s,;]+/).filter(Boolean).map((b) => whole(b, null));
  return list.some((n) => n === null) ? null : list;
}
const traitsText = (list) => list.map(signed).join(", ");

const isOff = (s) => /^(off|no|false|0|none|hide)$/i.test(String(s ?? "").trim());
const isOn = (s) => /^(on|yes|true|1)$/i.test(String(s ?? "").trim());

// ---------------------------------------------------------------------------------------- mount

export async function mount(el, opts) {
  opts = opts && typeof opts === "object" ? opts : {};
  const [dice, tools, stages] = await Promise.all([open("dice"), open("tools"), baked("dice")]);
  const words = dice("words");
  const titles = new Map(tools("list").filter((t) => t.module === "dice").map((t) => [t.view, t.title]));
  const id = `wotr-dice-${++mounts}`;
  let fields = 0;
  const fid = (key) => `${id}-${key}-${++fields}`;

  const named = new Map(((stages && stages.stages) || []).map((s) => [s.n, s]));
  const stageLabel = (n) => (named.has(n) ? `${NUMERALS[n - 1]} · ${named.get(n).name}` : `Stage ${NUMERALS[n - 1]}`);
  const targets = words.targets.map((t) => t.number);
  const gapLine = (gap) => ({ one: words.gap.one, two: words.gap.two, three_plus: words.gap.three })[gap] || "";
  const P = Object.fromEntries(words.edge_parts.map((p) => [p.key, p]));

  // the values a part takes, as the engine takes them, each with the Edge it gives alone
  const takes = (key, from, to) => {
    const out = [];
    for (let v = from; v <= to; v++) {
      try {
        out.push([v, dice("edge", { [key]: v }).edge.total]);
      } catch {
        // not a value this part takes
      }
    }
    return out;
  };
  const steps = takes("step", -5, 20);
  const grounds = takes("ground", -10, 10);
  // a stat from an option, by the Edge it gives on the hidden scale
  const statOf = (s, fallback) => {
    const v = whole(s, null);
    const hit = steps.find(([, e]) => e === v);
    return hit ? hit[0] : fallback;
  };
  const blank = (step = 0) => ({ step, racial: 0, skill: 0, read: false, ground: 0, traits: [] });
  const copy = (p) => ({ ...p, traits: [...p.traits] });

  // ------------------------------------------------------------------------------ the state
  // the parts objects are filled in place, never swapped, since the fields hold them
  const tabs = !isOff(opts.tabs);
  const target = whole(opts.target, 15);
  const sideOf = (s) => ({ parts: blank(statOf(opts[`${s}-stat`], 0)), stage: stageOf(opts[`${s}-stage`], 1), average: isOn(opts[`${s}-average`]) });
  const state = {
    view: VIEWS.some((v) => v.id === opts.view) ? opts.view : "roller",
    mode: opts.mode === "contest" ? "contest" : "test",
    test: { parts: blank(statOf(opts.stat, 0)), target: targets.includes(target) ? target : targets[0], average: isOn(opts.average) },
    contest: { a: sideOf("a"), b: sideOf("b"), vow: false, spend: "even" },
    parts: blank(),
  };
  const sideNow = (s) => ({ parts: copy(state.contest[s].parts), stage: state.contest[s].stage, average: state.contest[s].average });
  const setupNow = () => ({ a: sideNow("a"), b: sideNow("b"), vow: state.contest.vow, spend: state.contest.spend });

  // ------------------------------------------------------------------- timers and the voice
  const timers = new Set();
  let gone = false;
  const later = (fn, ms) => {
    const t = setTimeout(() => {
      timers.delete(t);
      if (!gone) fn();
    }, ms);
    timers.add(t);
    return t;
  };
  const cancel = (t) => {
    if (t) {
      clearTimeout(t);
      timers.delete(t);
    }
  };
  const still = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const live = h("p", { class: "px-sr", "aria-live": "polite" });
  let voice = null;
  const say = (text, wait = 60) => {
    cancel(voice);
    voice = later(() => {
      live.textContent = "";
      voice = later(() => (live.textContent = text), 40);
    }, wait);
  };

  // ------------------------------------------------------------------------------- the fields
  // a labeled whole-number field, typed as text so a narrow side keeps its fields on a line and a
  // minus sign types anywhere; size is how many figures it shows; check says what is wrong with a
  // value, or null
  function numberField(label, value, onValue, { size = 4, inputmode = null, hint = null, check }) {
    const key = fid("n");
    const input = h("input", { class: "px-input", type: "text", inputmode, size, id: key, value, autocomplete: "off", autocapitalize: "off", spellcheck: "false", "aria-describedby": hint ? hint.id : null });
    const field = h("div", { class: "px-field" }, h("label", { class: "px-label", for: key, text: label }), input, hint);
    const read = () => {
      const n = fieldValue(input);
      const trouble = check(n);
      input.setAttribute("aria-invalid", trouble ? "true" : "false");
      return { n: trouble ? null : n, trouble };
    };
    input.addEventListener("input", () => onValue(read().n));
    const set = (v) => {
      if (document.activeElement === input) return;
      input.value = v;
      input.setAttribute("aria-invalid", "false");
    };
    return { field, input, read, set };
  }

  // a labeled list of trait figures, as the engine takes them
  function traitsField(label, list, onValue, hint) {
    const key = fid("t");
    const input = h("input", { class: "px-input", type: "text", size: 10, id: key, value: traitsText(list), placeholder: "+2, +2", autocomplete: "off", autocapitalize: "off", spellcheck: "false", "aria-describedby": hint ? hint.id : null });
    const field = h("div", { class: "px-field" }, h("label", { class: "px-label", for: key, text: label }), input, hint);
    const read = () => {
      const got = traitsOf(input.value);
      let trouble = got === null ? "Each trait is a whole number, such as +2." : null;
      if (!trouble) {
        try {
          dice("edge", { traits: got });
        } catch (e) {
          trouble = sentence(e.message);
        }
      }
      input.setAttribute("aria-invalid", trouble ? "true" : "false");
      return { n: trouble ? null : got, trouble };
    };
    input.addEventListener("input", () => onValue(read().n));
    const set = (v) => {
      if (document.activeElement === input) return;
      input.value = traitsText(v);
      input.setAttribute("aria-invalid", "false");
    };
    return { field, input, read, set };
  }

  function selectField(label, options, value, onValue, hint = null) {
    const key = fid("s");
    const sel = h("select", { class: "px-select", id: key, "aria-describedby": hint ? hint.id : null }, options.map(([v, text]) => h("option", { value: v, text })));
    sel.value = String(value);
    sel.addEventListener("change", () => onValue(sel.value));
    const field = h("div", { class: "px-field" }, h("label", { class: "px-label", for: key, text: label }), sel, hint);
    return { field, sel, set: (v) => (sel.value = String(v)) };
  }

  function toggle(label, on, onValue, hint = null) {
    const input = h("input", { type: "checkbox", "aria-describedby": hint ? hint.id : null });
    input.checked = !!on;
    input.addEventListener("change", () => onValue(input.checked));
    const field = h("div", { class: "px-field" }, h("label", { class: "px-toggle" }, input, label), hint);
    return { field, input, set: (v) => (input.checked = !!v) };
  }

  const heading = (view) => h("div", { class: "px-heading", role: "heading", "aria-level": "3", text: titles.get(view) || view });
  const tag = (text, key) => h("div", {}, h("span", { class: "px-tag", id: key, text }));
  const note = (label, ...text) => h("p", { class: "px-note" }, h("span", { class: "px-label", text: label }), " ", text.filter(Boolean).join(" "));
  const warning = (label, text) => h("p", { class: "px-warn" }, h("span", { class: "px-label", text: label }), " ", text);

  function warn(where, label, text, input) {
    fill(where, warning(label, text));
    say(`${label}. ${text}`);
    if (input) input.focus();
  }

  // an Edge's sum: the stat always, the rest where they add or take away
  const sumOf = (edge) => edge.parts.filter((x) => x.key === "step" || x.value !== 0).map((x) => `${SUM[x.key]} ${x.key === "step" ? scale(x.value) : signed(x.value)}`).join(" · ");
  // the boost cap, in the rule's words, where it takes something off
  const capNote = (edge) => (edge.capped > 0 ? note(`Boosts ${signed(edge.boosts)}, counted ${signed(edge.boosts - edge.capped)}`, words.cap.line, words.cap.past) : null);
  const averageNote = () => note("The average", words.average.line, words.average.no_fortune);

  // the parts of one Edge as fields: compact on a side of a roll, with short names, the rule's
  // words read to a screen reader and the Edge below; full in the Edge builder, with the rule's
  // names and words shown
  function partsFields(parts, changed, compact) {
    const name = (key) => (compact ? SHORT[key] : P[key].name);
    const hint = (key) => h("span", { class: compact ? "px-sr" : "px-card-note", id: fid("h"), text: P[key].adds });
    const partTrouble = (key) => (n) => {
      if (n === null) return "A whole number.";
      try {
        dice("edge", { [key]: n });
        return null;
      } catch (e) {
        return sentence(e.message);
      }
    };
    const line = h("div", { class: "px-card-line" });
    const cap = box();
    // the Edge these parts make, drawn below them when compact
    function look() {
      let r = null;
      try {
        r = dice("edge", copy(parts)).edge;
      } catch (e) {
        if (compact) {
          fill(line, h("span", { class: "px-label", text: "Edge" }), " ", sentence(e.message));
          fill(cap);
        }
        return null;
      }
      if (compact) {
        fill(line, h("span", { class: "px-label", text: "Edge" }), ` ${signed(r.total)} · ${sumOf(r)}`);
        fill(cap, capNote(r));
      }
      return r;
    }
    const on = (key) => (v) => {
      if (v !== null) parts[key] = v;
      look();
      changed();
    };
    const f = {
      step: selectField(name("step"), steps.map(([v, e]) => [v, scale(e)]), parts.step, (v) => on("step")(Number(v)), hint("step")),
      racial: numberField(name("racial"), parts.racial, on("racial"), { size: 4, hint: hint("racial"), check: partTrouble("racial") }),
      skill: numberField(name("skill"), parts.skill, on("skill"), { size: 3, inputmode: "numeric", hint: hint("skill"), check: partTrouble("skill") }),
      ground: selectField(name("ground"), grounds.map(([v]) => [v, signed(v)]), parts.ground, (v) => on("ground")(Number(v)), hint("ground")),
      traits: traitsField(name("traits"), parts.traits, on("traits"), hint("traits")),
      read: toggle(name("read"), parts.read, on("read"), hint("read")),
    };
    const trouble = () => {
      for (const key of ["racial", "skill", "traits"]) {
        const t = f[key].read().trouble;
        if (t) return { label: name(key), text: t, input: f[key].input };
      }
      return null;
    };
    const sync = () => {
      f.step.set(parts.step);
      f.racial.set(parts.racial);
      f.skill.set(parts.skill);
      f.ground.set(parts.ground);
      f.traits.set(parts.traits);
      f.read.set(parts.read);
      return look();
    };
    look();
    const el = compact
      ? h("div", { class: "px-stack" }, h("div", { class: "px-row" }, f.step.field, f.racial.field, f.skill.field, f.ground.field, f.traits.field, f.read.field), line, cap)
      // one field to a line, each as wide as the column, since each carries the rule's words
      : h("div", { class: "px-stack" }, f.step.field, f.racial.field, f.skill.field, f.ground.field, f.traits.field, f.read.field);
    return { el, look, sync, trouble };
  }

  // a contest's setup, shared by the roller and the odds: each side's parts, Stage and the
  // average; the lower side's vow; and what is left to spend, which a tie can turn on
  function contestFields(changed) {
    const c = state.contest;
    const sides = {};
    let look = () => null;
    const touched = () => {
      look();
      changed();
    };
    const groups = SIDES.map((s) => {
      const key = fid(`side-${s}`);
      const parts = partsFields(c[s].parts, touched, true);
      const stage = selectField("Stage", NUMERALS.map((_, i) => [i + 1, stageLabel(i + 1)]), c[s].stage, (v) => ((c[s].stage = Number(v)), touched()));
      const average = toggle("Take the average", c[s].average, (on) => ((c[s].average = on), touched()));
      sides[s] = { parts, stage, average };
      return h("div", { class: "px-inset" }, h("div", { class: "px-stack", role: "group", "aria-labelledby": key },
        tag(SIDE[s], key),
        h("div", { class: "px-row" }, stage.field, average.field),
        parts.el));
    });

    const vowBox = toggle("The lower side brings a vow or a breakthrough", c.vow, (on) => ((c.vow = on), touched()));
    const vow = box(vowBox.field);
    const gap = box();
    const avg = box();
    const spend = selectField("More left to spend", [["even", "Even"], ["a", "Side A"], ["b", "Side B"]], c.spend, (v) => ((c.spend = v), touched()));
    const settled = h("p", { class: "px-card-line" });
    const tieKey = fid("tie");
    const ties = h("div", { class: "px-inset" }, h("div", { class: "px-stack", role: "group", "aria-labelledby": tieKey },
      tag("If the totals tie", tieKey),
      h("div", { class: "px-row" }, spend.field),
      settled,
      h("p", { class: "px-card-note", text: `${words.tie.lead} ${words.tie.steps}` })));

    // the Stage gap as the engine reads it, in the rule's words, the vow only where it matters,
    // and the read and the ground as the engine settles them for a tie
    look = () => {
      let o;
      try {
        o = dice("contest_odds", setupNow());
      } catch {
        return null;
      }
      vow.hidden = o.gap !== "two";
      fill(gap, o.gap === "even" ? null : note("The Stage gap", words.gap.lead, gapLine(o.gap)));
      fill(avg, c.a.average || c.b.average ? averageNote() : null);
      settled.textContent = `The read: ${HOLDS[o.setup.read]} · The ground: ${FAVORS[o.setup.ground]}`;
      return o;
    };
    function sync() {
      for (const s of SIDES) {
        sides[s].parts.sync();
        sides[s].stage.set(c[s].stage);
        sides[s].average.set(c[s].average);
      }
      vowBox.set(c.vow);
      spend.set(c.spend);
      return look();
    }
    const trouble = () => {
      for (const s of SIDES) {
        const t = sides[s].parts.trouble();
        if (t) return { side: s, ...t };
      }
      return null;
    };
    look();
    return { el: h("div", { class: "px-stack" }, groups, vow, gap, avg, ties), sync, look: () => look(), trouble };
  }

  // ------------------------------------------------------------------------------ the results
  // the dice of one throw as the kit draws them: a fortune turned or broken lights them
  function diceOf(pair, fortune) {
    const lit = fortune === "turns" ? " is-hi" : fortune === "breaks" ? " is-lo" : "";
    return h("ul", { class: "px-chips", "aria-hidden": "true" }, pair.map((d) => h("li", { class: `px-chip px-die${lit}`, text: d })));
  }

  // what a side counted: its two dice, or the average
  const thrown = (r) => (r.dice ? `${r.dice[0]} + ${r.dice[1]}` : "11 (the average)");

  // a double 10 or a double 1, by name, in the rule's words; a side that took the average has none
  function fortunes(pairs, gapped) {
    return pairs.filter(([, f]) => f).map(([who, f]) => {
      const name = `${who ? `${SIDE[who]} · ` : ""}Fortune ${f === "turns" ? "turns" : "breaks"}`;
      return f === "turns"
        ? note(name, words.fortune.turns, gapped ? words.fortune.no_crossing : "", words.fortune.never)
        : h("p", { class: "px-warn" }, h("span", { class: "px-label", text: name }), " ", `${words.fortune.breaks} ${words.fortune.never}`);
    });
  }
  const fortuneSaid = (pairs) => pairs.filter(([, f]) => f).map(([who, f]) => `${who ? `${SIDE[who]}: ` : ""}fortune ${f}.`).join(" ");

  function codeRow(code) {
    const key = fid("code");
    const input = h("input", { class: "px-input", id: key, readonly: true, value: code, spellcheck: "false", autocomplete: "off" });
    const copyBtn = h("button", { class: "px-btn", type: "button", text: "Copy" });
    copyBtn.addEventListener("click", () => {
      const copied = () => {
        copyBtn.textContent = "Copied";
        say("Roll code copied.");
        later(() => (copyBtn.textContent = "Copy"), 1600);
      };
      const select = () => {
        input.focus();
        input.select();
        say("Roll code selected. Copy it from the field.");
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(copied, select);
      else select();
    });
    return h("div", { class: "px-row" }, h("div", { class: "px-field" }, h("label", { class: "px-label", for: key, text: "Roll code" }), input), copyBtn);
  }

  // a test, settled: its dice (none at the average), the stamped card, fortune by name, the roll
  // code. A total on the number meets the test, and the engine's `passed` says it clears.
  function testResult(roll, fresh) {
    const dice = roll.dice ? diceOf(roll.dice, roll.fortune) : null;
    const on = { true: "On the number: it clears", false: "On the number: it falls short" }[roll.passed] || "On the number";
    const name = roll.outcome === "beats" ? `Past it by ${roll.by}` : roll.outcome === "short" ? `Short by ${-roll.by}` : on;
    const lit = roll.passed === true ? " is-hi" : roll.passed === false ? " is-lo" : "";
    const card = h("div", { class: `px-card${lit}${fresh ? " is-new" : ""}` },
      h("div", { class: "px-card-head", text: `Against ${roll.target} · ${roll.task}` }),
      h("div", { class: "px-card-value", text: num(roll.total) }),
      h("div", { class: "px-card-name", text: name }),
      h("div", { class: "px-card-line", text: `${thrown(roll)} + Edge ${num(roll.edge)}` }),
      roll.outcome === "meets" ? h("p", { class: "px-card-note", text: words.meets }) : null);
    const pairs = roll.dice ? [[null, roll.fortune]] : [];
    const counted = roll.dice ? `Rolled ${roll.dice[0]} and ${roll.dice[1]}` : "Took the average, 11";
    return {
      dice: dice ? [dice] : [],
      early: dice ? [dice] : [],
      nodes: [dice, card, fortunes(pairs, false), codeRow(roll.code)],
      settle() {},
      said: `${counted}: ${num(roll.total)} against ${roll.target}. ${name}. ${fortuneSaid(pairs)}`.trim(),
      log: ["Test", `${num(roll.total)} against ${roll.target}`, name, roll.code],
    };
  }

  // a contest, settled: each side's dice and total, the band card, the gap and the tie in the
  // rule's words, fortune by name, the roll code; or, with no roll, what the Stage gap decides. A
  // tie no step breaks is thrown again (`again` throws it), or, with no dice in it, the keeper's.
  function contestResult(roll, fresh, again) {
    const setup = roll.setup;
    const stage = (s) => `Stage ${NUMERALS[setup[s].stage - 1]}`;
    const gapNote = (label) => note(label, words.gap.lead, gapLine(roll.gap));
    if (!roll.rolled) {
      const w = roll.winner;
      const card = h("div", { class: `px-card${fresh ? " is-new" : ""}` },
        h("div", { class: "px-card-head", text: "Stages apart" }),
        h("div", { class: "px-card-value", text: String(Math.abs(setup.a.stage - setup.b.stage)) }),
        h("div", { class: "px-card-name", text: `${SIDE[w]} wins` }),
        h("div", { class: "px-card-line", text: `${stage("a")} against ${stage("b")}` }));
      return {
        dice: [],
        early: [],
        nodes: [card, gapNote("No roll")],
        settle() {},
        said: `No roll: the Stage gap decides. ${SIDE[w]} wins.`,
        log: ["Contest", `${stage("a")} against ${stage("b")}`, `${SIDE[w]}, no roll`, ""],
      };
    }
    const sides = SIDES.map((s) => {
      const r = roll[s];
      const dice = r.dice ? diceOf(r.dice, r.fortune) : null;
      const value = h("div", { class: "px-card-value", text: " " });
      const line = h("div", { class: "px-card-line", text: " " });
      const card = h("div", { class: "px-card" }, h("div", { class: "px-card-head", text: `${SIDE[s]} · ${stage(s)}` }), dice, value, line);
      return { dice, card, settle: () => ((value.textContent = num(r.total)), (line.textContent = `${thrown(r)} + Edge ${num(r.edge)}`)) };
    });
    const row = h("div", { class: "px-row" }, sides.map((s) => s.card));
    const w = roll.winner;
    const band = words.bands.find((b) => b.name.toLowerCase() === roll.band);
    const [ta, tb] = [roll.a.total, roll.b.total];
    const [first, second] = w === "b" ? [tb, ta] : [ta, tb];
    const unbroken = !w;
    const head = unbroken ? "The totals tie" : roll.how === "totals" ? `${SIDE[w]} wins by` : roll.how === "gap" ? `${SIDE[w]} wins` : `${SIDE[w]} wins the tie`;
    const name = unbroken ? (roll.how === "keeper" ? "The keeper calls it" : "Throw again") : band.name;
    const card = h("div", { class: `px-card${roll.band === "decisive" ? " is-hi" : ""}${fresh ? " is-new" : ""}` },
      h("div", { class: "px-card-head", text: head }),
      h("div", { class: "px-card-value", text: String(Math.abs(roll.margin)) }),
      h("div", { class: "px-card-name", text: name }),
      h("div", { class: "px-card-line", text: `${num(first)} against ${num(second)}` }),
      h("p", { class: "px-card-note", text: band ? band.gets : words.tie.after }));
    const throwAgain = unbroken && roll.how === "again" && again ? h("div", { class: "px-row" }, h("button", { class: "px-btn is-primary", type: "button", text: "Throw again", onclick: again })) : null;
    const tie = TIED[roll.how];
    const tieNote = tie ? note(tie, ["read", "spend", "ground"].includes(roll.how) ? words.tie.lead : words.tie.after, words.tie.close) : null;
    const pairs = SIDES.filter((s) => roll[s].dice).map((s) => [s, roll[s].fortune]);
    const sideSaid = (s) => (roll[s].dice ? `${SIDE[s]} rolled ${roll[s].dice[0]} and ${roll[s].dice[1]} for ${num(roll[s].total)}.` : `${SIDE[s]} took the average for ${num(roll[s].total)}.`);
    const outcome = unbroken ? `The totals tie. ${name}.` : roll.how === "totals" ? `${head} ${Math.abs(roll.margin)}: ${band.name}.` : `${head}: ${band.name}.`;
    // the gap's words stand under a result when the gap decided it, or when a checked code brings a
    // contest the form above does not show; a fresh throw already has them in the form
    const gapped = roll.gap !== "even" && (roll.how === "gap" || !fresh);
    return {
      dice: sides.map((s) => s.dice).filter(Boolean),
      early: [row],
      nodes: [row, card, throwAgain, gapped ? gapNote(roll.how === "gap" ? "The Stage gap decides it" : "The Stage gap") : null, tieNote, fortunes(pairs, roll.gap !== "even"), codeRow(roll.code)],
      settle: () => sides.forEach((s) => s.settle()),
      said: `${sideSaid("a")} ${sideSaid("b")} ${outcome} ${fortuneSaid(pairs)}`.trim(),
      log: ["Contest", `${num(ta)} against ${num(tb)}`, unbroken ? name : `${SIDE[w]}, ${band.name}`, roll.code],
    };
  }

  // the dice tumble a moment, held frames only, then the result lands; under reduced motion, or
  // with no dice thrown, it lands at once
  let throwing = 0;
  function present(where, result, fresh, then) {
    const me = ++throwing;
    const land = () => {
      if (me !== throwing) return;
      result.settle();
      fill(where, result.nodes);
      say(result.said);
      if (then) then(result);
    };
    if (!fresh || still() || !result.dice.length) return land();
    const chips = result.dice.flatMap((ul) => [...ul.children]);
    const faces = chips.map((c) => [c, c.textContent, c.className]);
    for (const [c] of faces) c.className = "px-chip px-die is-rolling";
    fill(where, result.early);
    let t = 0;
    const frame = () => {
      if (me !== throwing) return;
      t += FRAME_MS;
      if (t >= TUMBLE_MS) {
        for (const [c, d, cls] of faces) {
          c.className = cls;
          c.textContent = d;
        }
        return land();
      }
      for (const [c] of faces) c.textContent = String(1 + Math.floor(Math.random() * 10));
      later(frame, FRAME_MS);
    };
    frame();
  }

  // ------------------------------------------------------------------------------- the views
  const panels = {};
  const tabEls = {};
  const views = tabs ? VIEWS : VIEWS.filter((v) => v.id === state.view);
  const tablist = tabs ? h("div", { class: "px-tabs", role: "tablist", "aria-label": "Dice" }) : null;
  for (const v of views) {
    const panelKey = `${id}-${v.id}`;
    panels[v.id] = tabs ? h("div", { class: "px-tabpanel", role: "tabpanel", id: panelKey, "aria-labelledby": `${panelKey}-tab` }) : h("div", { id: panelKey });
    if (tabs) {
      tabEls[v.id] = h("button", { class: "px-tab", type: "button", role: "tab", id: `${panelKey}-tab`, "aria-controls": panelKey, text: v.tab, onclick: () => show(v.id) });
      tablist.append(tabEls[v.id]);
    }
  }
  if (tablist) {
    tablist.addEventListener("keydown", (e) => {
      const i = VIEWS.findIndex((v) => v.id === state.view);
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: VIEWS.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const v = VIEWS[(to + VIEWS.length) % VIEWS.length].id;
      show(v);
      tabEls[v].focus();
    });
  }
  const sync = {};

  function show(view) {
    state.view = view;
    for (const v of views) {
      const on = v.id === view;
      panels[v.id].hidden = !on;
      if (tabs) {
        tabEls[v.id].setAttribute("aria-selected", String(on));
        tabEls[v.id].setAttribute("tabindex", on ? "0" : "-1");
      }
    }
    if (sync[view]) sync[view]();
  }

  // ----------------------------------------------------------------------- the dice roller
  let roller = null;
  if (panels.roller) {
    const t = state.test;
    const c = state.contest;
    const modeButtons = {};
    const modes = h("div", { class: "px-row", role: "group", "aria-label": "Kind of roll" }, ["test", "contest"].map((m) =>
      (modeButtons[m] = h("button", { class: "px-btn", type: "button", text: m === "test" ? "Test" : "Contest", onclick: () => setMode(m) }))));

    // the button says what it does: a throw rolls, and a side that throws nothing is settled
    const testRoll = h("button", { class: "px-btn is-primary is-big", type: "submit", text: "Roll" });
    const testAvg = box();
    const lookTest = () => {
      testRoll.textContent = t.average ? "Settle" : "Roll";
      fill(testAvg, t.average ? averageNote() : null);
    };
    const testParts = partsFields(t.parts, () => {}, true);
    const testTarget = selectField("Against", words.targets.map((x) => [x.number, `${x.number} · ${x.task}`]), t.target, (v) => (t.target = Number(v)));
    const testAverage = toggle("Take the average", t.average, (on) => ((t.average = on), lookTest()));
    const testForm = h("form", { class: "px-stack", novalidate: true },
      h("p", { text: words.test }),
      testParts.el,
      h("div", { class: "px-row" }, testTarget.field, testAverage.field, testRoll),
      h("p", { class: "px-card-note", text: words.meets }),
      testAvg);

    const contestRoll = h("button", { class: "px-btn is-primary is-big", type: "submit", text: "Roll" });
    const lookContest = () => (contestRoll.textContent = c.a.average && c.b.average ? "Settle" : "Roll");
    const setup = contestFields(lookContest);
    const contestForm = h("form", { class: "px-stack", novalidate: true }, h("p", { text: words.contest }), setup.el, h("div", { class: "px-row" }, contestRoll));
    const testBox = box(testForm);
    const contestBox = box(contestForm);

    const warnBox = box();
    const resultBox = box();

    const codeKey = fid("check");
    const codeInput = h("input", { class: "px-input", id: codeKey, autocomplete: "off", spellcheck: "false", autocapitalize: "characters" });
    const checkForm = h("form", { class: "px-row", novalidate: true },
      h("div", { class: "px-field" }, h("label", { class: "px-label", for: codeKey, text: "Check a roll code" }), codeInput),
      h("button", { class: "px-btn", type: "submit", text: "Check" }));

    const logKey = fid("log");
    const log = h("ol", { class: "px-log", "aria-labelledby": logKey });
    const logBox = box(h("div", { class: "px-stack" }, h("div", { class: "px-label", id: logKey, text: "Recent rolls" }), log));
    logBox.hidden = true;
    const remember = (parts) => {
      log.prepend(h("li", {}, parts.filter(Boolean).map((p) => h("span", { text: p }))));
      while (log.children.length > LOG_MAX) log.lastElementChild.remove();
      logBox.hidden = false;
    };

    function setMode(m) {
      state.mode = m;
      for (const k of ["test", "contest"]) modeButtons[k].setAttribute("aria-pressed", String(k === m));
      testBox.hidden = m !== "test";
      contestBox.hidden = m !== "contest";
      fill(warnBox);
    }

    function rollTest() {
      const bad = testParts.trouble();
      if (bad) return warn(warnBox, bad.label, bad.text, bad.input);
      fill(warnBox);
      let roll;
      try {
        const edge = dice("edge", copy(t.parts)).edge.total;
        roll = dice("test", t.average ? { edge, target: t.target, average: true } : { edge, target: t.target, seed: seed() });
      } catch (err) {
        return warn(warnBox, "Roll", sentence(err.message));
      }
      present(resultBox, testResult(roll, true), true, (r) => remember(r.log));
    }

    function rollContest() {
      const bad = setup.trouble();
      if (bad) return warn(warnBox, `${SIDE[bad.side]} · ${bad.label}`, bad.text, bad.input);
      fill(warnBox);
      let roll;
      try {
        roll = dice("contest", { setup: setupNow(), seed: seed() });
      } catch (err) {
        return warn(warnBox, "Roll", sentence(err.message));
      }
      present(resultBox, contestResult(roll, true, rollContest), true, (r) => remember(r.log));
    }

    testForm.addEventListener("submit", (e) => {
      e.preventDefault();
      rollTest();
    });
    contestForm.addEventListener("submit", (e) => {
      e.preventDefault();
      rollContest();
    });

    checkForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const code = codeInput.value.trim();
      // a refused code leaves no earlier result standing under it, as if it were that code's
      let checked;
      try {
        if (!code) throw new Error("Type or paste a roll code first.");
        checked = dice("check", { code });
      } catch (err) {
        codeInput.setAttribute("aria-invalid", code ? "true" : "false");
        fill(resultBox);
        return warn(warnBox, "Check", sentence(err.message), codeInput);
      }
      codeInput.setAttribute("aria-invalid", "false");
      fill(warnBox);
      const r = checked.kind === "test" ? testResult(checked.roll, false) : contestResult(checked.roll, false, null);
      r.nodes.unshift(note("Checked", "This code holds the roll below."));
      r.said = `Checked. ${r.said}`;
      present(resultBox, r, false);
    });

    panels.roller.append(h("div", { class: "px-stack" },
      heading("roller"), modes, testBox, contestBox, warnBox, resultBox,
      h("div", { class: "px-divider", role: "separator" }), checkForm, logBox));

    sync.roller = () => {
      testParts.sync();
      testTarget.set(t.target);
      testAverage.set(t.average);
      lookTest();
      setup.sync();
      lookContest();
      setMode(state.mode);
    };
    roller = { focusRoll: () => (state.mode === "test" ? testRoll : contestRoll).focus() };
  }

  // ------------------------------------------------------------------------ the contest odds
  if (panels.odds) {
    const out = box();
    const warnBox = box();
    let quiet = null;
    const setup = contestFields(() => draw(true));

    function side(o, s) {
      const so = o[s];
      const share = pct(so.win, o.out_of);
      const key = fid(`odds-${s}`);
      return h("div", { class: "px-stack" },
        h("div", { class: "px-row" }, h("span", { class: "px-label", id: key, text: `${SIDE[s]} wins` }), h("span", { class: "px-card-line", text: share })),
        meter((so.win * 100) / o.out_of, key, share),
        o.rolled ? h("ul", { class: "px-chips" }, words.bands.map((b) => h("li", { class: "px-chip", text: `${b.name} ${pct(so[b.name.toLowerCase()], o.out_of)}` }))) : null);
    }

    function draw(speak) {
      const bad = setup.trouble();
      if (bad) {
        fill(out);
        return fill(warnBox, warning(`${SIDE[bad.side]} · ${bad.label}`, bad.text));
      }
      fill(warnBox);
      let o;
      try {
        o = dice("contest_odds", setupNow());
      } catch (err) {
        fill(out);
        return fill(warnBox, warning("Odds", sentence(err.message)));
      }
      const notes = [];
      if (o.again) notes.push(note(`Thrown again ${pct(o.again, o.out_of)}`, words.tie.after));
      if (o.keeper) notes.push(note(`The keeper calls it ${pct(o.keeper, o.out_of)}`, words.tie.after));
      if (o.by_gap) notes.push(note(`The Stage gap decides ${pct(o.by_gap, o.out_of)}`, words.gap.two));
      if (o.a_throws || o.b_throws) notes.push(note("Double 10 and double 1", words.fortune.each, words.fortune.never));
      fill(out, h("div", { class: "px-stack", role: "group", "aria-label": "The odds" }, side(o, "a"), side(o, "b"), notes));
      if (speak) {
        cancel(quiet);
        const rest = [o.again ? `thrown again ${pct(o.again, o.out_of)}` : "", o.keeper ? `the keeper's ${pct(o.keeper, o.out_of)}` : ""].filter(Boolean);
        quiet = later(() => say(`${SIDE.a} wins ${pct(o.a.win, o.out_of)}, ${SIDE.b} ${pct(o.b.win, o.out_of)}${rest.length ? `, ${rest.join(", ")}` : ""}.`, 0), 700);
      }
    }

    panels.odds.append(h("div", { class: "px-stack" }, heading("odds"), h("p", { text: words.lead }), setup.el, warnBox, out));
    sync.odds = () => {
      setup.sync();
      draw(false);
    };
  }

  // a meter, its fill the one inline style a tool may set
  function meter(value, labelledby, text) {
    const v = Math.round(value * 100) / 100;
    return h("div", { class: "px-bar", role: "meter", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": v, "aria-valuetext": text, "aria-labelledby": labelledby }, h("i", { style: `width:${v}%` }));
  }

  // -------------------------------------------------------------------------- the Edge builder
  if (panels.edge) {
    const p = state.parts;
    const warnBox = box();
    const out = box();
    const built = partsFields(p, () => draw(), false);

    let total = 0;
    const usedBox = box();
    // the parts go over whole, so a side's read and ground count in a tie
    const use = (where) => {
      if (where === "test") {
        Object.assign(state.test.parts, copy(p));
        state.mode = "test";
        show("roller");
        if (roller) roller.focusRoll();
        return;
      }
      Object.assign(state.contest[where].parts, copy(p));
      const text = `${SIDE[where]} now has these parts, Edge ${signed(total)}, in Roller and in Odds.`;
      fill(usedBox, note("Set", text));
      say(text);
    };
    const useKey = fid("use");
    const uses = tabs
      ? h("div", { class: "px-stack" },
        h("div", { class: "px-divider", role: "separator" }),
        h("span", { class: "px-label", id: useKey, text: "Use this Edge" }),
        h("div", { class: "px-row", role: "group", "aria-labelledby": useKey },
          h("button", { class: "px-btn", type: "button", text: "In a test", onclick: () => use("test") }),
          h("button", { class: "px-btn", type: "button", text: "For Side A", onclick: () => use("a") }),
          h("button", { class: "px-btn", type: "button", text: "For Side B", onclick: () => use("b") })),
        usedBox)
      : null;

    function draw() {
      const bad = built.trouble();
      if (bad) {
        fill(out);
        return fill(warnBox, warning(bad.label, bad.text));
      }
      fill(warnBox);
      let r;
      try {
        r = dice("edge", copy(p));
      } catch (err) {
        fill(out);
        return fill(warnBox, warning("Edge", sentence(err.message)));
      }
      total = r.edge.total;
      fill(usedBox);
      const card = h("div", { class: "px-card" },
        h("div", { class: "px-card-head", text: "Edge" }),
        h("div", { class: "px-card-value", text: signed(total) }),
        h("div", { class: "px-card-line", text: sumOf(r.edge) }),
        h("p", { class: "px-card-note", text: words.edge }));
      // each bar fills with the throws that meet the test: past the number and on it
      const tests = r.tests.map((x) => {
        const key = fid("test");
        const clears = pct(x.clears, x.out_of);
        return h("div", { class: "px-stack" },
          h("div", { class: "px-row" }, h("span", { class: "px-label", id: key, text: `${x.target} · ${x.task}` })),
          meter((x.clears * 100) / x.out_of, key, `clears ${clears}`),
          // the throws on the number are among those that clear, so they sit inside its figure
          h("div", { class: "px-card-line", text: `Clears ${clears} (on the number ${pct(x.meets, x.out_of)}) · short ${pct(x.short, x.out_of)}` }));
      });
      fill(out, card, capNote(r.edge), h("div", { class: "px-stack", role: "group", "aria-label": "A test at each number" }, h("p", { text: words.test }), h("p", { class: "px-card-note", text: words.meets }), tests), uses);
      say(`Edge ${signed(total)}.`, 500);
    }

    panels.edge.append(h("div", { class: "px-stack" }, heading("edge"), built.el, warnBox, out));
    sync.edge = () => {
      built.sync();
      draw();
    };
  }

  el.replaceChildren(h("div", {}, tablist, views.map((v) => panels[v.id]), live));
  show(state.view);
  // a first view's words are not news: the voice starts quiet
  cancel(voice);
  live.textContent = "";

  return {
    unmount() {
      gone = true;
      for (const t of timers) clearTimeout(t);
      timers.clear();
    },
  };
}
