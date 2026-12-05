// The charts' own behavior (rust/site/src/graphs.rs draws them, and charts.rs a page's mermaid).
// diagrams.js wakes every .wotr-fx figure, answers its parts in the readout, and calls
// mount(fig, api) here for each chart (data-fx="chart-..."), with api.light(id), api.read(id) and
// api.clear(). This adds what a chart has beyond an explainer: its entrance in held frames when it
// first comes on screen (a road's, its stations lit one by one), the filter that lights one group
// or color and recounts each cell, tabs over a chart's views, and arrows that walk only the parts
// a reader can reach (a grid's by its rows and columns, a branching chart's by its plaques).
// mount(document) starts every chart on the page; each mount hands back unmount().

const STILL = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

export function mount(root, api) {
  if (root && root.matches && root.matches(".wotr-fx[data-fx^='chart-']")) return one(root, api);
  const scope = root && root.querySelectorAll ? root : document;
  const hands = Array.prototype.map.call(scope.querySelectorAll(".wotr-fx[data-fx^='chart-']"), (f) => one(f, api));
  return { unmount() { hands.splice(0).forEach((h) => h.unmount()); } };
}

function one(fig, api) {
  if (fig.__gx) return fig.__gx;
  const off = [];
  function on(target, type, fn) {
    target.addEventListener(type, fn);
    off.push(() => target.removeEventListener(type, fn));
  }
  const ctl = fig.querySelector(".gx-ctl");
  const draw = fig.querySelector(".fx-draw");
  const reread = () => {
    const lit = fig.querySelector(".fx-part.is-lit[data-id]");
    if (api && lit) api.read(lit.getAttribute("data-id"));
  };

  // ------------------------------------------------------------------ the keys
  // the parts a reader can reach: none in a hidden view, no cell the filter has emptied, and no
  // road between plaques (a road answers the pointer, and lights with the plaques it joins)
  const every = () => Array.prototype.filter.call(fig.querySelectorAll(".fx-draw .fx-part[data-id]"), (p) => p.closest(".wotr-fx") === fig);
  const live = () => every().filter((p) => !p.closest("[hidden]") && !p.classList.contains("is-empty") && !p.classList.contains("gx-tie"));
  // the one part Tab lands on stays one the reader can reach
  const rove = () => {
    const all = every();
    const reach = live();
    const now = all.find((p) => p.getAttribute("tabindex") === "0");
    const to = now && reach.indexOf(now) >= 0 ? now : reach[0];
    all.forEach((p) => p.setAttribute("tabindex", p === to ? "0" : "-1"));
  };
  // the arrows walk what can be reached: in a grid, up and down keep to the column and left and
  // right to the row, and fall to the nearest line over when that line ends; elsewhere they walk
  // the parts in order. Enter, Space and Escape stay with diagrams.js, which hears what is left.
  const grid = fig.classList.contains("gx-grid");
  const WALK = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  if (draw) {
    on(draw, "keydown", (e) => {
      const p = e.target && e.target.closest ? e.target.closest(".fx-part[data-id]") : null;
      if (!p || !draw.contains(p) || !(e.key in WALK || e.key === "Home" || e.key === "End")) return;
      e.preventDefault();
      e.stopPropagation();
      const reach = live();
      let to = null;
      if (e.key === "Home") to = reach[0];
      else if (e.key === "End") to = reach[reach.length - 1];
      else if (grid) {
        const [dx, dy] = WALK[e.key];
        const at = (q) => [+q.getAttribute("data-col"), +q.getAttribute("data-row")];
        const [c, r] = at(p);
        let best = Infinity;
        reach.forEach((q) => {
          const [qc, qr] = at(q);
          const ahead = dx ? (qc - c) * dx : (qr - r) * dy;
          const aside = dx ? Math.abs(qr - r) : Math.abs(qc - c);
          if (ahead <= 0) return;
          const cost = aside * 100 + ahead;
          if (cost < best) { best = cost; to = q; }
        });
      } else {
        const [dx, dy] = WALK[e.key];
        const i = reach.indexOf(p);
        to = reach[Math.max(0, Math.min(reach.length - 1, i + (dx || dy)))];
      }
      if (to && to !== p) to.focus();
    });
  }
  rove();

  // ------------------------------------------------------------------ the entrance
  // a chart below the fold waits, and steps in the first time it is seen; one already on screen
  // stays as it is, and under reduced motion nothing moves
  let seen = null;
  const box = fig.getBoundingClientRect();
  const showing = box.top < (window.innerHeight || 0) && box.bottom > 0;
  const road = fig.matches(".gx-road, .gx-era");
  if (!road && !STILL.matches && !showing && typeof IntersectionObserver === "function") {
    fig.classList.add("gx-wait");
    seen = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      fig.classList.remove("gx-wait");
      fig.classList.add("gx-go");
      seen.disconnect();
      seen = null;
    }, { threshold: 0.25 });
    seen.observe(fig);
  }

  // a road or an era lights its stations one by one the first time it is seen, in about four
  // seconds whatever its length: the station reached wears its light, the ones ahead wait dim. It
  // plays once, never under reduced motion, and ends the moment the reader taps or keys into it.
  const stations = road ? Array.prototype.filter.call(fig.querySelectorAll("ol.wotr-road > li.fx-part"), (p) => p.closest(".wotr-fx") === fig) : [];
  let pass = null;
  let beat = 0;
  const paint = (at) => stations.forEach((s, i) => {
    s.classList.toggle("is-now", i === at);
    s.classList.toggle("is-ahead", at >= 0 && i > at);
  });
  const halt = () => {
    if (beat) clearTimeout(beat);
    beat = 0;
    if (pass) pass.disconnect();
    pass = null;
    paint(-1);
  };
  if (stations.length > 1 && !STILL.matches && typeof IntersectionObserver === "function") {
    const gap = Math.round(Math.max(200, Math.min(1100, 4000 / stations.length)));
    let k = 0;
    const step = () => {
      if (k >= stations.length) {
        halt();
        return;
      }
      paint(k);
      k += 1;
      beat = setTimeout(step, gap);
    };
    // seen: its top has come a third of the way up the screen
    pass = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting) || beat) return;
      pass.disconnect();
      step();
    }, { rootMargin: "0px 0px -33% 0px" });
    pass.observe(fig);
    on(fig, "pointerdown", halt);
    on(fig, "focusin", halt);
  }

  // ------------------------------------------------------------------ the filter and the recount
  const pick = ctl && ctl.querySelector("select.gx-filter");
  if (pick) {
    const unit = fig.getAttribute("data-unit") || "row";
    const units = fig.getAttribute("data-units") || "rows";
    const cells = Array.prototype.slice.call(fig.querySelectorAll(".gx-cell"));
    const recount = () => {
      const v = pick.value;
      const kind = v.charAt(0);
      const want = v.slice(1);
      fig.classList.toggle("is-filtered", !!v);
      cells.forEach((cell) => {
        const lit = [];
        cell.querySelectorAll(".gx-dot").forEach((d) => {
          const yes = !v || (kind === "g" ? d.getAttribute("data-g") === want : d.getAttribute("data-c") === want);
          d.classList.toggle("is-off", !yes);
          if (yes) lit.push(d);
        });
        const n = lit.length;
        const value = n + " " + (n === 1 ? unit : units);
        const say = n ? lit.map((d) => (d.getAttribute("data-q") ? d.getAttribute("data-n") + ": " + d.getAttribute("data-q") : d.getAttribute("data-n"))).join(" · ") + "." : "";
        const name = cell.getAttribute("data-name") || "";
        cell.setAttribute("data-value", value);
        if (say) cell.setAttribute("data-say", say);
        else cell.removeAttribute("data-say");
        cell.setAttribute("aria-label", [name, value, say].filter(Boolean).join(". "));
        const t = cell.querySelector("title");
        if (t) t.textContent = name + ": " + value + ". " + say;
        cell.classList.toggle("is-empty", n === 0);
      });
      rove();
      reread();
    };
    on(pick, "change", recount);
    if (pick.value) recount();
  }

  // ------------------------------------------------------------------ views as tabs
  const views = Array.prototype.slice.call(fig.querySelectorAll(".gx-view"));
  let tabs = null;
  if (ctl && views.length > 1) {
    tabs = el("div", "px-tabs gx-tabs");
    tabs.setAttribute("role", "tablist");
    const buttons = views.map((v, i) => {
      const b = el("button", "px-tab", v.getAttribute("data-name"));
      b.type = "button";
      b.setAttribute("role", "tab");
      on(b, "click", () => choose(i, false));
      tabs.append(b);
      return b;
    });
    const choose = (i, focus) => {
      views.forEach((v, k) => {
        v.hidden = k !== i;
        v.setAttribute("role", "tabpanel");
        const head = v.querySelector(".gx-vh");
        if (head) head.hidden = true;
      });
      buttons.forEach((b, k) => {
        b.setAttribute("aria-selected", k === i ? "true" : "false");
        b.tabIndex = k === i ? 0 : -1;
      });
      if (focus) buttons[i].focus();
      rove();
      if (api) api.clear();
      // the chosen view steps in again, when the reader has motion
      if (!STILL.matches && fig.classList.contains("gx-go")) {
        fig.classList.remove("gx-go");
        void fig.offsetWidth;
        fig.classList.add("gx-go");
      }
    };
    on(tabs, "keydown", (e) => {
      const i = buttons.indexOf(document.activeElement);
      if (i < 0) return;
      const to = e.key === "ArrowRight" ? (i + 1) % buttons.length : e.key === "ArrowLeft" ? (i - 1 + buttons.length) % buttons.length : e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1 : -1;
      if (to < 0) return;
      e.preventDefault();
      choose(to, true);
    });
    ctl.append(tabs);
    choose(0, false);
  }
  if (ctl && ctl.children.length) ctl.hidden = false;

  const hand = {
    unmount() {
      off.splice(0).forEach((f) => f());
      if (seen) seen.disconnect();
      seen = null;
      halt();
      if (tabs) tabs.remove();
      views.forEach((v) => { v.hidden = false; v.removeAttribute("role"); const h = v.querySelector(".gx-vh"); if (h) h.hidden = false; });
      if (ctl) ctl.hidden = true;
      fig.classList.remove("gx-wait", "gx-go", "is-filtered");
      fig.__gx = null;
    },
  };
  fig.__gx = hand;
  return hand;
}
