// Arrow buttons on every strip that scrolls sideways: the skill trees, the charts, wide tables and
// the pixel diagrams (any element with data-scroll joins them). Each strip is wrapped in a
// .wotr-scroll that carries data-left and data-right while there is more to see that way; a button
// shows only on a side with more, and a press scrolls about one visible width. The strip takes the
// focus, and the arrow keys, Home and End move it; a finger still swipes it. An ES module that
// codex.js wakes on each page: mount(document) starts it, unmount() lets it go.
const STRIPS = ".table-container, .tree-scroll, .chart-scroll, .wd-scroll, [data-scroll]";
let undo = [];

function still() {
  try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
}

function on(el, ev, fn, opt) {
  el.addEventListener(ev, fn, opt);
  undo.push(() => el.removeEventListener(ev, fn, opt));
}

function button(side) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "wotr-scroll-btn is-" + side;
  b.tabIndex = -1;
  b.setAttribute("aria-label", side === "left" ? "Scroll left" : "Scroll right");
  return b;
}

// the arrows sit at the middle of the part of the strip that is on screen, so a tall strip keeps
// them in reach
function place(w) {
  const r = w.getBoundingClientRect();
  const top = Math.max(r.top, 0);
  const bottom = Math.min(r.bottom, window.innerHeight);
  const mid = Math.min(Math.max((top + bottom) / 2 - r.top, 22), Math.max(r.height - 22, 22));
  w.style.setProperty("--scroll-y", Math.round(mid) + "px");
}

function state(w, s) {
  const room = s.scrollWidth - s.clientWidth;
  const left = s.scrollLeft > 2;
  const right = room - s.scrollLeft > 2;
  w.toggleAttribute("data-left", left);
  w.toggleAttribute("data-right", right);
  if (left || right) place(w);
}

function go(s, by) {
  s.scrollBy({ left: by, behavior: still() ? "auto" : "smooth" });
}

function wrap(s) {
  if (s.parentElement && s.parentElement.classList.contains("wotr-scroll")) return null;
  const w = document.createElement("div");
  w.className = "wotr-scroll";
  s.parentNode.insertBefore(w, s);
  w.appendChild(s);
  const l = button("left");
  const r = button("right");
  w.append(l, r);
  if (!s.hasAttribute("tabindex")) s.tabIndex = 0;
  on(l, "click", () => go(s, -Math.max(s.clientWidth * 0.85, 40)));
  on(r, "click", () => go(s, Math.max(s.clientWidth * 0.85, 40)));
  on(s, "scroll", () => state(w, s), { passive: true });
  on(s, "keydown", (e) => {
    if (e.target !== s || e.altKey || e.ctrlKey || e.metaKey) return;
    const step = Math.max(s.clientWidth / 3, 40);
    if (e.key === "ArrowRight") go(s, step);
    else if (e.key === "ArrowLeft") go(s, -step);
    else if (e.key === "Home") go(s, -s.scrollLeft);
    else if (e.key === "End") go(s, s.scrollWidth);
    else return;
    e.preventDefault();
  });
  return w;
}

export function mount(root) {
  unmount();
  const all = [];
  root.querySelectorAll(STRIPS).forEach((s) => {
    const w = wrap(s);
    if (w) all.push([w, s]);
  });
  if (!all.length) return;
  const update = () => all.forEach(([w, s]) => state(w, s));
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(update);
    all.forEach(([, s]) => {
      ro.observe(s);
      if (s.firstElementChild) ro.observe(s.firstElementChild);
    });
    undo.push(() => ro.disconnect());
  }
  on(window, "resize", update);
  // a tall strip keeps its arrows on screen as the page moves
  let frame = 0;
  on(window, "scroll", () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      all.forEach(([w]) => {
        if (w.hasAttribute("data-left") || w.hasAttribute("data-right")) place(w);
      });
    });
  }, { passive: true });
  update();
  // fonts and images settle after the first paint
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(update);
  on(window, "load", update);
}

export function unmount() {
  undo.forEach((f) => f());
  undo = [];
}
