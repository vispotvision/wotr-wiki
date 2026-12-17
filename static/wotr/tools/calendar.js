// The calendar: a date of the Holy Count, its weekday, how a clerk writes and seals it, its year of
// the age, the feasts on it and the next ones after it, and, from a day the reader names, its
// Wellspring in the sixty-count. The engine (wotr_tools.js) reads the Holy Year, the Feasts at a
// Glance, the Holy Count and the Wellspring register as baked (data/calendar.json) and reckons; this
// file only draws what it answers, in the pixel UI kit's classes (rust/site/PIXEL-UI.md), and sets
// no style.
//
// A page sets it with a wotr-tool block. Every option is a string, and a missing or bad one falls
// back to its default:
//
//   year      a year of the count, from 1 (the year the archive dates its week by)
//   month     January to December, or 1 to 12 (January)
//   day       a day of that month (1)

import { baked, open } from "./wotr_tools.js";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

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

const link = (slug, text) => h("a", { href: href(slug), class: "internal", text });
const days = (n) => (n === 1 ? "tomorrow" : `in ${n.toLocaleString("en-US")} days`);

export async function mount(el, opts = {}) {
  const id = `calendar-${++mounts}`;
  const data = await baked("calendar");
  if (!data) {
    el.replaceChildren(h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "No tables" }), " The year's tables did not load, so there is nothing to reckon by."));
    return { unmount() {} };
  }
  const ask = await open("calendar", data);
  const yr = ask("year");
  const every = yr.munahi_every;
  const monthLen = (y, m) => (m === 2 && every > 0 && y % every === 0 ? 29 : yr.months[m - 1].days);

  const year = h("input", { class: "px-input", id: `${id}-year`, inputmode: "numeric", autocomplete: "off", spellcheck: "false" });
  const month = h("select", { class: "px-select", id: `${id}-month` }, MONTHS.map((m, i) => h("option", { value: i + 1, text: m })));
  const day = h("select", { class: "px-select", id: `${id}-day` });
  const by = h("input", { class: "px-input", id: `${id}-by`, inputmode: "numeric", autocomplete: "off", spellcheck: "false", value: "7" });
  const onBtn = h("button", { class: "px-btn", type: "button", text: "Count on" });
  const backBtn = h("button", { class: "px-btn", type: "button", text: "Count back" });
  const warn = h("div");
  const result = h("div", { "data-stack": true, "aria-live": "polite" });

  // the sixty-count, from a day the reader names
  let known = null;
  const pick = h("select", { class: "px-select", id: `${id}-sixty` },
    h("option", { value: "", text: "Not set" }), yr.sixty.map((w) => h("option", { value: w.name, text: `${w.name}, ${w.folk}` })));
  const clearBtn = h("button", { class: "px-btn", type: "button", text: "Clear" });
  const sixtyOut = h("div", { "data-stack": true, "aria-live": "polite" });
  const sixty = yr.sixty.length
    ? h("div", { class: "px-inset" }, h("div", { class: "px-stack" },
      h("div", { class: "px-label", text: "The sixty-count" }),
      h("p", {}, "One Wellspring a day, in the register's order, never resetting, Munahi included. The pages fix no day of it, so name the Wellspring of a day you know and the count runs from there."),
      h("div", { class: "px-row" },
        h("label", { class: "px-field", for: pick.id }, h("span", { class: "px-label", text: "This day is" }), pick),
        clearBtn),
      sixtyOut))
    : null;

  const movable = yr.feasts.filter((f) => f.falls === "movable");
  const a = yr.anchor;
  const how = h("p", { class: "px-note" },
    a ? `The week is set by the days the archive dates, ${a.agree} of them agreeing, from ${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][a.weekday]}, ${MONTHS[a.month - 1]} ${a.day}, ${a.year}. ` : "No page dates a weekday, so no day has one here. ",
    `Two readings are this tool's own: Munahi falls in every year the count divides by ${{ 4: "four" }[every] || every || "four"}, and the week runs on through it. The count begins at Year 1, the Making. `,
    link(yr.pages.year, "The Holy Year"), ", ", link(yr.pages.feasts, "The Feasts at a Glance"), ", ", link(yr.pages.count, "The Holy Count"), " and ",
    link(yr.pages.sky, "The Sky, the Hour and the Year"), ".");

  el.replaceChildren(h("div", { class: "px-stack" },
    h("div", { class: "px-row" },
      h("label", { class: "px-field", for: year.id }, h("span", { class: "px-label", text: "Year" }), year),
      h("label", { class: "px-field", for: month.id }, h("span", { class: "px-label", text: "Month" }), month),
      h("label", { class: "px-field", for: day.id }, h("span", { class: "px-label", text: "Day" }), day)),
    h("div", { class: "px-row" },
      h("label", { class: "px-field", for: by.id }, h("span", { class: "px-label", text: "Days" }), by),
      onBtn, backBtn),
    warn, result, sixty,
    h("details", { class: "px-inset" },
      h("summary", { class: "px-label", text: `On no set date: ${movable.length}` }),
      h("div", { class: "px-stack" }, movable.map((f) => h("div", { class: "px-field" }, h("span", { class: "px-label", text: f.name }), h("span", { text: sentence(f.date) }))))),
    h("details", { class: "px-inset" },
      h("summary", { class: "px-label", text: `Who opens the year: ${yr.openers.length}` }),
      h("div", { class: "px-stack" }, yr.openers.map((o) => h("div", { class: "px-field" }, h("span", { class: "px-label", text: o.who }), h("span", { text: `${sentence(o.opens)} Counting from ${o.from.charAt(0).toLowerCase()}${o.from.slice(1)}.` }))))),
    how));

  function drawDays() {
    const keep = Number(day.value) || 1;
    const y = Number(year.value);
    const n = Number.isInteger(y) && y >= 1 ? monthLen(y, Number(month.value)) : 31;
    day.replaceChildren(...Array.from({ length: n }, (_, i) => h("option", { value: i + 1, text: i + 1 })));
    day.value = String(Math.min(keep, n));
  }

  function feastBox(f) {
    return h("div", { class: "px-inset" },
      h("div", { class: "px-label", text: f.about ? `${f.name}, about this day` : f.name }),
      line("Kept by", f.faith),
      line("What it marks", f.marks),
      line("Rites", f.rites),
      line("What it costs or forbids", f.costs));
  }

  function reckon() {
    const input = { year: year.value.trim(), month: Number(month.value), day: Number(day.value) };
    if (known) input.known = known;
    let r;
    try {
      r = ask("date", input);
    } catch (e) {
      fill(result);
      fill(sixtyOut);
      fill(warn, h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "No such day" }), ` ${sentence(e.message)}`));
      return;
    }
    fill(warn);
    clearBtn.disabled = !known;
    const marks = [
      r.quarter ? sentence(`${r.quarter.name}, ${r.quarter.label}; quarterage falls due`) : null,
      r.munahi_year ? "A Munahi year: February has twenty-nine days." : null,
    ].filter(Boolean);
    const card = h("div", { class: "px-card" },
      h("div", { class: "px-card-head", text: r.weekday || "No weekday" }),
      h("div", { class: "px-card-value", text: `${r.month_name} ${r.day}, ${r.written}` }),
      h("div", { class: "px-card-name", text: [r.seal !== r.written ? `On a seal, ${r.seal}` : null, r.age].filter(Boolean).join(" · ") || `Year ${r.written}` }),
      marks.map((m) => h("div", { class: "px-card-line", text: m })));
    const feasts = r.feasts.map(feastBox);
    const next = r.next.length
      ? h("details", { class: "px-inset", open: true },
        h("summary", { class: "px-label", text: "The next feasts" }),
        h("div", { class: "px-stack" }, r.next.map((n) => h("div", { class: "px-field" },
          h("span", { class: "px-label", text: n.name }),
          h("span", { text: `${n.about ? "About " : ""}${n.on}, ${days(n.in)}. ${sentence(n.marks)}` })))))
      : null;
    fill(result, card, feasts, next);
    const w = r.wellspring;
    fill(sixtyOut, w
      ? [h("div", { class: "px-card" },
        h("div", { class: "px-card-head", text: "The sixty-count" }),
        h("div", { class: "px-card-value", text: `A ${w.name} day` }),
        h("div", { class: "px-card-name", text: `${w.folk} · ${w.kind}` }),
        w.marked ? h("div", { class: "px-card-line", text: `Marked: ${w.marked}.` }) : null),
      h("p", { class: "px-note" }, `Counted from ${w.from}, a ${w.known} day. `, link(yr.pages.register, "The register"), ".")]
      : null);
  }

  function setDate(y, m, d) {
    year.value = String(y);
    month.value = String(m);
    drawDays();
    day.value = String(d);
    reckon();
  }

  function shift(sign) {
    const n = Number(by.value.trim());
    try {
      if (!Number.isInteger(n) || n < 0) throw new Error("Give a whole count of days");
      const r = ask("shift", { year: year.value.trim(), month: Number(month.value), day: Number(day.value), days: sign * n });
      setDate(r.year, r.month, r.day);
    } catch (e) {
      fill(warn, h("p", { class: "px-warn" }, h("span", { class: "px-label", text: "Cannot count there" }), ` ${sentence(e.message)}`));
    }
  }

  const onYear = () => {
    drawDays();
    reckon();
  };
  const onPick = () => {
    known = pick.value ? { year: year.value.trim(), month: Number(month.value), day: Number(day.value), wellspring: pick.value } : null;
    reckon();
  };
  const onClear = () => {
    known = null;
    pick.value = "";
    reckon();
  };
  const onOn = () => shift(1);
  const onBack = () => shift(-1);
  year.addEventListener("input", onYear);
  month.addEventListener("change", onYear);
  day.addEventListener("change", reckon);
  pick.addEventListener("change", onPick);
  clearBtn.addEventListener("click", onClear);
  onBtn.addEventListener("click", onOn);
  backBtn.addEventListener("click", onBack);

  // the opening day: the page's, or the first of the year the archive dates its week by
  const y = Number.parseInt(String(opts.year ?? "").trim(), 10);
  const mWord = String(opts.month ?? "").trim().toLowerCase();
  const mi = MONTHS.findIndex((m) => m.toLowerCase() === mWord);
  const mn = mi >= 0 ? mi + 1 : Number.parseInt(mWord, 10);
  const d = Number.parseInt(String(opts.day ?? "").trim(), 10);
  const y0 = Number.isInteger(y) && y >= 1 ? y : a ? a.year : 1;
  const m0 = Number.isInteger(mn) && mn >= 1 && mn <= 12 ? mn : 1;
  setDate(y0, m0, Number.isInteger(d) && d >= 1 && d <= monthLen(y0, m0) ? d : 1);

  return {
    unmount() {
      year.removeEventListener("input", onYear);
      month.removeEventListener("change", onYear);
      day.removeEventListener("change", reckon);
      pick.removeEventListener("change", onPick);
      clearBtn.removeEventListener("click", onClear);
      onBtn.removeEventListener("click", onOn);
      backBtn.removeEventListener("click", onBack);
    },
  };
}
