// The explainers and charts (.wotr-fx). rust/site/src/fx.rs draws the explainers and graphs.rs the
// charts, in one markup: a figure whose parts ([data-id][data-name], with data-value, data-say and
// data-ties) answer a hover, a focus or a tap in the readout under it (.fx-read), and whose steps
// ([data-step], data-steps and data-play on the figure) play in held frames while it is on screen.
// "loop" plays with a step bar; "once" plays through once on first sight; "none" holds still.
// Nothing plays under reduced motion: every step shows, and the step buttons still step.
// A chart (data-fx="chart-...") also wakes graphs.js, whose mount(fig, api) may light and read
// parts through the api below. codex.js calls mount(document) on each page and unmount() as the
// reader leaves it; both are safe to call twice.

const FRAME = 1100;
const STILL = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
const PART = "[data-id][data-name]";
let figs = [];
let seen = null;
let charts = null;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function onVisibility() {
  figs.forEach((f) => f.__fx && f.__fx.wake());
}

export function mount(root) {
  const scope = root && root.querySelectorAll ? root : document;
  if (!seen && typeof IntersectionObserver === "function") {
    seen = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        const h = e.target.__fx;
        if (h) h.sight(e.isIntersecting && e.intersectionRatio >= 0.3);
      });
    }, { threshold: [0, 0.3, 0.6] });
    document.addEventListener("visibilitychange", onVisibility);
  }
  scope.querySelectorAll(".wotr-fx").forEach((fig) => {
    if (fig.__fx || fig.closest(".popover")) return;
    try {
      fig.__fx = wake(fig);
      figs.push(fig);
      if (seen) seen.observe(fig);
      else fig.__fx.sight(true);
    } catch (e) {
      if (window.console) console.error(e);
    }
  });
}

export function unmount() {
  figs.splice(0).forEach((fig) => {
    const h = fig.__fx;
    fig.__fx = null;
    if (h) h.stop();
  });
  if (seen) {
    seen.disconnect();
    seen = null;
    document.removeEventListener("visibilitychange", onVisibility);
  }
}

function wake(fig) {
  if (fig.classList.contains("article-plate")) return wakePlate(fig);
  const draw = fig.querySelector(".fx-draw") || fig;
  const read = fig.querySelector(".fx-read");
  const parts = Array.prototype.filter.call(draw.querySelectorAll(PART), (p) => p.closest(".wotr-fx") === fig);
  const byId = {};
  parts.forEach((p) => { byId[p.getAttribute("data-id")] = p; });
  const links = {};
  fig.querySelectorAll(".fx-links a[data-for]").forEach((a) => { links[a.getAttribute("data-for")] = a; });
  const staged = Array.prototype.slice.call(draw.querySelectorAll("[data-step]"));
  const steps = Math.max(0, parseInt(fig.getAttribute("data-steps"), 10) || 0);
  const mode = steps ? fig.getAttribute("data-play") || "loop" : "none";
  const off = [];
  function on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    off.push(() => target.removeEventListener(type, fn, opts));
  }

  // ------------------------------------------------------------------ the readout and the light
  let chosen = null;  // the part a tap, a click or Enter chose; it holds until chosen again or Escape
  let pointed = null; // the part under the pointer or the focus
  function show(p, quiet) {
    if (!read) return;
    read.setAttribute("aria-live", quiet ? "off" : "polite");
    read.textContent = "";
    if (!p) {
      read.hidden = true;
      return;
    }
    read.append(el("b", "fx-name", p.getAttribute("data-name")));
    const v = p.getAttribute("data-value");
    if (v) read.append(el("span", "fx-value", v));
    const say = p.getAttribute("data-say");
    if (say) read.append(el("span", "fx-say", say));
    const a = links[p.getAttribute("data-id")];
    if (a) {
      const go = a.cloneNode(true);
      go.removeAttribute("data-for");
      go.className = "fx-go";
      read.append(go);
    }
    read.hidden = false;
  }
  function light(p) {
    fig.querySelectorAll(".is-lit").forEach((x) => x.classList.remove("is-lit"));
    fig.classList.toggle("has-lit", !!p);
    if (!p) return;
    p.classList.add("is-lit");
    (p.getAttribute("data-ties") || "").split(/\s+/).forEach((id) => {
      if (id && byId[id]) byId[id].classList.add("is-lit");
    });
  }
  // a chosen part that is one of the steps takes the step marker and the count with it, so the
  // marker never stays on the step the play had reached (reported 2026-12-05)
  function follow(p) {
    const k = p && steps ? +p.getAttribute("data-step") : 0;
    if (k > 0 && k <= steps && k !== at) setAt(k);
  }
  function settle() {
    const p = chosen || pointed;
    light(p);
    if (p) show(p, false);
    else if (at) show(lead(at), true);
    else show(null);
  }

  // ------------------------------------------------------------------ the steps
  let at = 0; // the step shown; 0 is the whole picture
  let timer = 0;
  let inView = false;
  let held = false;   // a pointer or the focus is on the figure
  let stopped = false; // the reader pressed pause, or a "once" figure has played
  const bar = mode === "loop" ? controls() : null;
  function lead(k) {
    return staged.find((p) => +p.getAttribute("data-step") === k && p.matches(PART)) || null;
  }
  function setAt(k) {
    at = k;
    fig.setAttribute("data-at", String(k));
    staged.forEach((p) => {
      const s = +p.getAttribute("data-step");
      p.classList.toggle("is-now", k > 0 && s === k);
      p.classList.toggle("is-ahead", k > 0 && s > k);
    });
    if (bar) bar.count.textContent = k ? k + " / " + steps : "All " + steps;
    if (bar && bar.scrub) bar.scrub.value = String(k);
    if (!chosen && !pointed) show(k ? lead(k) : null, true);
  }
  function auto() {
    return mode !== "none" && !STILL.matches && !stopped && !held && !chosen && inView && !document.hidden;
  }
  function tick() {
    timer = 0;
    if (!auto()) return;
    let next = at + 1;
    if (next > steps) {
      if (mode === "once") {
        stopped = true;
        setAt(0);
        return;
      }
      next = 0;
    }
    setAt(next);
    timer = setTimeout(tick, next === 0 ? FRAME * 2 : FRAME);
  }
  function wake() {
    if (auto()) {
      if (!timer) timer = setTimeout(tick, at ? FRAME : FRAME / 2);
    } else if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
    if (bar) {
      // under reduced motion nothing plays by itself, so the bar keeps only its step buttons
      bar.play.hidden = STILL.matches;
      bar.play.textContent = stopped ? "Play" : "Pause";
      bar.play.setAttribute("aria-label", stopped ? "Play the steps" : "Pause the steps");
    }
  }
  function controls() {
    const box = el("div", "fx-ctl");
    const prev = el("button", "px-btn fx-step", "Back");
    const play = el("button", "px-btn fx-play", "Pause");
    const count = el("span", "fx-count", "");
    const next = el("button", "px-btn fx-step", "Next");
    [prev, play, next].forEach((b) => { b.type = "button"; });
    prev.setAttribute("aria-label", "Back a step");
    next.setAttribute("aria-label", "Forward a step");
    count.setAttribute("aria-live", "off");
    box.append(prev, play, count, next);
    const step = (d) => () => {
      stopped = true;
      setAt((at + d + steps + 1) % (steps + 1));
      if (at) show(lead(at), false);
      wake();
    };
    on(prev, "click", step(-1));
    on(next, "click", step(1));
    on(play, "click", () => {
      stopped = !stopped;
      wake();
    });
    // a scale or a timeline (data-scrub) also takes a slider: drag along the steps, 0 the whole picture
    let scrub = null;
    if (fig.hasAttribute("data-scrub")) {
      scrub = el("input", "fx-scrub");
      scrub.type = "range";
      scrub.min = "0";
      scrub.max = String(steps);
      scrub.step = "1";
      scrub.value = "0";
      scrub.setAttribute("aria-label", "Slide along the steps");
      on(scrub, "input", () => {
        stopped = true;
        setAt(Math.max(0, Math.min(steps, parseInt(scrub.value, 10) || 0)));
        if (at) show(lead(at), false);
        wake();
      });
      box.append(scrub);
    }
    if (read && read.parentNode === fig) fig.insertBefore(box, read);
    else fig.append(box);
    return { box, play, count, scrub };
  }

  // ------------------------------------------------------------------ the reader's hands
  const part = (t) => (t && t.closest ? t.closest(PART) : null);
  const mine = (p) => p && p.closest(".wotr-fx") === fig && draw.contains(p);
  parts.forEach((p, i) => p.setAttribute("tabindex", i === 0 ? "0" : "-1"));
  on(draw, "pointerover", (e) => {
    const p = part(e.target);
    if (!mine(p) || p === pointed) return;
    pointed = p;
    settle();
  });
  on(fig, "pointerenter", () => { held = true; wake(); });
  on(fig, "pointerleave", () => {
    pointed = null;
    held = fig.contains(document.activeElement);
    settle();
    wake();
  });
  on(draw, "click", (e) => {
    const p = part(e.target);
    if (e.target.closest && e.target.closest("a")) return;
    chosen = mine(p) && chosen !== p ? p : null;
    if (chosen) chosen.focus({ preventScroll: true });
    follow(chosen);
    settle();
  });
  on(fig, "focusin", (e) => {
    held = true;
    const p = part(e.target);
    if (mine(p)) {
      parts.forEach((x) => x.setAttribute("tabindex", x === p ? "0" : "-1"));
      pointed = p;
      settle();
    }
    wake();
  });
  on(fig, "focusout", (e) => {
    if (fig.contains(e.relatedTarget)) return;
    held = false;
    pointed = null;
    settle();
    wake();
  });
  on(fig, "keydown", (e) => {
    const p = part(e.target);
    if (!mine(p)) return;
    const i = parts.indexOf(p);
    let to = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") to = Math.min(parts.length - 1, i + 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") to = Math.max(0, i - 1);
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = parts.length - 1;
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      chosen = chosen === p ? null : p;
      follow(chosen);
      settle();
      return;
    } else if (e.key === "Escape") {
      chosen = null;
      pointed = null;
      settle();
      return;
    }
    if (to >= 0) {
      e.preventDefault();
      parts[to].focus();
    }
  });
  const motion = () => {
    if (STILL.matches) setAt(0);
    wake();
  };
  if (STILL.addEventListener) {
    STILL.addEventListener("change", motion);
    off.push(() => STILL.removeEventListener("change", motion));
  }

  // ------------------------------------------------------------------ a chart's own behavior
  let chart = null;
  if ((fig.getAttribute("data-fx") || "").indexOf("chart-") === 0) {
    const api = {
      light: (id) => light(byId[id] || null),
      read: (id) => show(byId[id] || null, false),
      clear: () => { light(null); show(null); },
    };
    charts = charts || import("./graphs.js");
    charts.then((m) => {
      if (fig.__fx !== handle || typeof m.mount !== "function") return;
      const h = m.mount(fig, api);
      if (h && typeof h.unmount === "function") chart = h;
    }).catch((e) => { if (window.console) console.error(e); });
  }

  setAt(0);
  fig.classList.add("is-awake");
  const handle = {
    sight(v) {
      inView = v;
      wake();
    },
    wake,
    stop() {
      if (timer) clearTimeout(timer);
      timer = 0;
      off.splice(0).forEach((f) => f());
      if (chart) {
        try { chart.unmount(); } catch (e) { if (window.console) console.error(e); }
        chart = null;
      }
      if (bar && bar.box.parentNode) bar.box.remove();
      fig.classList.remove("is-awake", "has-lit");
    },
  };
  return handle;
}

// Only the columns plate is a grid. Never move sideways across a row boundary.
function plateStep(key, at, count, columns) {
  if (at < 0 || at >= count) return -1;
  const stride = columns || 1;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key === "ArrowUp") return at >= stride ? at - stride : at;
  if (key === "ArrowDown") return at + stride < count ? at + stride : at;
  if (key === "ArrowLeft") return columns && at % columns === 0 ? at : Math.max(0, at - 1);
  if (key === "ArrowRight") return columns && (at + 1) % columns === 0 ? at : Math.min(count - 1, at + 1);
  return -1;
}

// A key may contain a source or an extra qualification. Fold only a plain duplicate.
function repeatedAnswer(note, say) {
  return !!say?.trim() && !!note && !note.hidden && !note.childElementCount &&
    note.textContent.trim() === say.trim();
}

function plateAnswers(messages, selected, which) {
  const held = selected && selected !== which ? "Held · " + messages.get(selected) : "";
  return [messages.get(which), held];
}

// Leave the printed key intact unless the drawing and the text agree.
function wakePlate(fig) {
  const svg = fig.querySelector(".fx-draw .fx-svg");
  const read = fig.querySelector(".fx-read");
  const sub = fig.querySelector(".fx-sub");
  const parts = Array.from(fig.querySelectorAll(".fx-draw .fx-part[data-id]"));
  const byId = new Map(parts.map(p => [p.dataset.id, p]));
  const labels = Array.from(fig.querySelectorAll(".plate-key .plate-label, .plate-key button[data-pick]"));
  const names = labels.map(l => l.dataset.pick || l.closest("section")?.dataset.piece);
  const road = p => p.dataset.road || p.dataset.id;
  const columns = fig.classList.contains("routes-plate") ? names.length : 0;
  if (!svg || !read || !sub || !names.length || parts.length !== byId.size ||
      labels.some(l => !l.closest("section")) ||
      names.some(n => !n || !byId.has(n)) || new Set(names).size !== names.length ||
      parts.some((p, i) => !p.dataset.name || (columns && road(p) !== names[i % columns]))) {
    return { wake(){}, sight(){}, stop(){} };
  }

  const controller = new AbortController();
  const on = (type, fn) => fig.addEventListener(type, fn, { signal: controller.signal });
  const keys = labels.map((label, i) => {
    const b = el("button", "", label.textContent.trim());
    b.type = "button";
    b.dataset.pick = names[i];
    label.replaceWith(b);
    return b;
  });
  const help = el("p", "plate-help", (columns ?
    "In the diagram, left and right change roads. Up and down follow a road. " : "Use the arrow keys to move between parts. ") +
    "Enter or Space holds a choice. Escape clears it.");
  const description = svg.getAttribute("aria-describedby");
  help.id = (fig.id || svg.getAttribute("aria-labelledby")) + "-keys";
  svg.setAttribute("aria-describedby", [description, help.id].filter(Boolean).join(" "));

  // Measure every answer in the same grid cell, including after a font change.
  const reader = el("div", "plate-reading");
  read.before(reader);
  reader.append(read);
  const messages = new Map([["", sub.textContent]]);
  const oldLabels = parts.map(p => p.getAttribute("aria-label"));
  for (const p of parts) {
    const {id, name, value, say} = p.dataset;
    const lane = byId.get(p.dataset.road)?.dataset.name;
    messages.set(id, [lane, name, say].filter(Boolean).join(" · "));
    p.setAttribute("aria-label", [lane, name, value].filter(Boolean).join(" · "));
    p.setAttribute("role", "button");
  }
  for (const text of messages.values()) {
    const space = el("span", "plate-measure", text);
    space.setAttribute("aria-hidden", "true");
    reader.append(space);
  }
  sub.hidden = true;
  read.textContent = sub.textContent;
  read.hidden = false;
  read.setAttribute("aria-atomic", "true");
  reader.after(help);
  const folded = [];
  for (const k of keys) {
    const note = k.closest("section").querySelector(".plate-more");
    if (repeatedAnswer(note, byId.get(k.dataset.pick).dataset.say)) {
      note.hidden = true;
      folded.push(note);
    }
  }
  // A second preview must not erase the held answer or move the controls under the pointer.
  const heldNote = el("p", "plate-held");
  heldNote.hidden = true;
  fig.append(heldNote);

  const id = p => p.dataset.pick || p.dataset.id;
  const target = n => {
    const p = n?.closest?.(".fx-part[data-id], button[data-pick]");
    return parts.includes(p) || keys.includes(p) ? p : null;
  };
  let selected = "", hover = "", focused = "";
  function rove(p) {
    for (const x of parts) x.setAttribute("tabindex", x === p ? "0" : "-1");
  }
  function show(which) {
    const current = byId.get(which);
    const held = byId.get(selected);
    fig.classList.toggle("has-lit", !!current);
    for (const p of parts) {
      p.classList.toggle("is-lit", !!current && road(p) === road(current));
      p.classList.toggle("is-current", p === current);
      p.setAttribute("aria-pressed", String(p === held));
    }
    for (const k of keys) {
      const active = !!current && id(k) === road(current);
      k.classList.toggle("is-lit", active);
      k.closest("section").classList.toggle("is-lit", active);
      k.setAttribute("aria-pressed", String(!!held && id(k) === road(held)));
    }
    const [answer, kept] = plateAnswers(messages, selected, which);
    if (read.textContent !== answer) read.textContent = answer;
    heldNote.hidden = !kept;
    heldNote.textContent = kept;
    fig.dataset.active = which;
    if (fig.dataset.selected !== selected) fig.dataset.selected = selected;
  }
  function restore(which) {
    hover = focused = "";
    selected = byId.has(which) ? which : "";
    rove(byId.get(selected) || parts[0]);
    show(selected);
  }
  function choose(p) {
    const held = byId.get(selected);
    const release = id(p) === selected || (held && p.dataset.pick === road(held));
    hover = focused = "";
    selected = release ? "" : id(p);
    rove(byId.get(id(p)));
    show(selected);
  }
  on("click", e => {
    const p = target(e.target);
    if (!p || e.defaultPrevented || e.target.closest("a")) return;
    if (document.activeElement !== p) p.focus({preventScroll:true});
    choose(p);
  });
  on("pointerover", e => {
    const p = target(e.target);
    if (e.pointerType === "touch" || !p || p === target(e.relatedTarget)) return;
    hover = id(p);
    show(hover);
  });
  function leave(e) {
    if (!hover || e.pointerType === "touch") return;
    if (e.type === "pointerout" && target(e.relatedTarget) === target(e.target)) return;
    hover = "";
    show(focused || selected);
  }
  on("pointerout", leave);
  on("pointercancel", leave);
  on("pointerleave", leave);
  on("focusin", e => {
    const p = target(e.target);
    if (!p) return;
    if (!p.dataset.pick) rove(p);
    hover = "";
    focused = id(p);
    show(focused);
  });
  on("focusout", e => {
    if (!target(e.target) || !focused || target(e.relatedTarget)) return;
    focused = "";
    show(hover || selected);
  });
  on("keydown", e => {
    const p = target(e.target);
    if (!p || e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === "Escape") {
      e.preventDefault();
      hover = focused = selected = "";
      show("");
      return;
    }
    if (e.key === " " || e.key === "Enter") {
      // Native buttons already click on activation.
      if (!p.dataset.pick || e.repeat) e.preventDefault();
      if (!p.dataset.pick && !e.repeat) choose(p);
      return;
    }
    const row = p.dataset.pick ? keys : parts;
    const to = plateStep(e.key, row.indexOf(p), row.length, row === parts ? columns : 0);
    if (to < 0) return;
    e.preventDefault();
    if (row[to] !== p) row[to].focus();
  });

  fig.classList.add("plate-ready");
  restore("");
  return {restore, selection:() => selected, wake(){}, sight(){}, stop(){
    controller.abort();
    restore("");
    keys.forEach((k, i) => k.replaceWith(labels[i]));
    parts.forEach((p, i) => {
      for (const a of ["tabindex", "role", "aria-pressed"]) p.removeAttribute(a);
      if (oldLabels[i] == null) p.removeAttribute("aria-label");
      else p.setAttribute("aria-label", oldLabels[i]);
    });
    if (description == null) svg.removeAttribute("aria-describedby");
    else svg.setAttribute("aria-describedby", description);
    help.remove();
    heldNote.remove();
    folded.forEach(note => { note.hidden = false; });
    read.hidden = true;
    read.textContent = "";
    read.removeAttribute("aria-atomic");
    reader.before(read);
    reader.remove();
    sub.hidden = false;
    delete fig.dataset.active;
    delete fig.dataset.selected;
    fig.classList.remove("plate-ready", "has-lit");
  }};
}
