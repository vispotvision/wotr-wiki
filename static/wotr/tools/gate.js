// The spoiler gate (R99Z-C40, C-960): one mechanism for every page and tool on the site. A fact
// from a written book or arc sits behind a veil tagged with that book or arc; the reader says how
// far they have read, and every veil up to that point lifts. The marks, in reading order, are baked
// from the reading order page (data/gate.json, rust/tools/src/gate.rs); the reader's point is kept
// in this browser alone (localStorage "wotr-gate"), and nothing leaves it.
//
// Fail closed: a gate whose mark is unknown, or a reader who has named no point, stays veiled.
//
//   await point()        the reader's point, a mark's key, or null; loads the marks once
//   isOpen(key)          true when the key is null (ungated) or the reader's point has reached it
//   label(key)           the mark's name for a key ("Arc Two"), the key itself when unknown
//   veil(el, key)        hides el behind a reveal button when its gate is closed; returns the veil
//   picker(container)    draws the "How far have you read?" control into container
//   veilPage(root)       veils every gate callout (> [!gate] Arc Two) under root
//   marks()              the marks, once point() has loaded them
//
// When the reader moves their point, window gets a "wotr-gate" event whose detail is the new point.
// This file is no tool: no page names it, and it draws only with the pixel UI kit's classes.

import { baked } from "./wotr_tools.js";

const KEY = "wotr-gate";
let loaded = null;
let list = [];

function stored() {
  try {
    return localStorage.getItem(KEY) || null;
  } catch {
    return null;
  }
}

/** A mark's key from its name: lower case, every run of other characters one hyphen. */
export function key(name) {
  return String(name || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
}

async function load() {
  if (!loaded) {
    loaded = baked("gate").then((d) => {
      list = (d && Array.isArray(d.marks) ? d.marks : []).filter((m) => m && m.key);
      return list;
    });
  }
  return loaded;
}

/** The marks in reading order, once point() or ready() has loaded them. */
export function marks() {
  return list;
}

/** Loads the marks; resolves to them. */
export function ready() {
  return load();
}

/** The reader's point, a known mark's key, or null. */
export async function point() {
  await load();
  const p = stored();
  return p && list.some((m) => m.key === p) ? p : null;
}

function pointNow() {
  const p = stored();
  return p && list.some((m) => m.key === p) ? p : null;
}

/** True when nothing gates it, or the reader's point has reached its mark. */
export function isOpen(gate) {
  if (gate === null || gate === undefined || gate === "") return true;
  const at = list.findIndex((m) => m.key === gate);
  const p = pointNow();
  if (at < 0 || p === null) return false;
  return list.findIndex((m) => m.key === p) >= at;
}

/** The mark's name, or the key itself when the reading order does not know it. */
export function label(gate) {
  const m = list.find((x) => x.key === gate);
  return m ? m.label : gate;
}

/** Moves the reader's point (null for "nothing yet") and tells every page script. */
export function setPoint(p) {
  try {
    if (p) localStorage.setItem(KEY, p);
    else localStorage.removeItem(KEY);
  } catch {
    // a browser that keeps nothing: the point lasts this page only
  }
  window.dispatchEvent(new CustomEvent("wotr-gate", { detail: p || null }));
}

/**
 * Hides el behind a reveal button while its gate is closed. The button names the mark in words; a
 * click lifts this one veil for this visit, and the reader's point moving past the mark lifts it
 * for good. Returns the veil element, or null when the gate is open.
 */
export function veil(el, gate) {
  if (!el || isOpen(gate)) return null;
  const box = document.createElement("div");
  box.className = "px-veil";
  const words = document.createElement("span");
  words.className = "px-veil-words";
  words.textContent = `Behind ${label(gate)}.`;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "px-btn";
  btn.textContent = "Show it";
  const lift = () => {
    el.hidden = false;
    box.remove();
    window.removeEventListener("wotr-gate", moved);
  };
  const moved = () => {
    if (isOpen(gate)) lift();
  };
  btn.addEventListener("click", lift);
  window.addEventListener("wotr-gate", moved);
  box.append(words, btn);
  el.hidden = true;
  el.before(box);
  return box;
}

/** Veils every gate callout under root: a callout of type gate whose title names its mark. */
export async function veilPage(root = document) {
  await load();
  root.querySelectorAll('.callout[data-callout="gate"]').forEach((c) => {
    if (c.dataset.gated) return;
    c.dataset.gated = "1";
    const t = c.querySelector(".callout-title");
    const g = key(t ? t.textContent : "");
    veil(c, g || "unknown");
  });
}

/**
 * Draws the reader's point control into container: a select of every mark, "Nothing yet" first.
 * With no marks on the site it says so in a note, and every gated thing stays veiled.
 */
export async function picker(container) {
  await load();
  const field = document.createElement("label");
  field.className = "px-field";
  const name = document.createElement("span");
  name.className = "px-label";
  name.textContent = "How far have you read?";
  const sel = document.createElement("select");
  sel.className = "px-select";
  const none = document.createElement("option");
  none.value = "";
  none.textContent = "Nothing yet";
  sel.append(none);
  for (const m of list) {
    const o = document.createElement("option");
    o.value = m.key;
    o.textContent = m.covers ? `Through ${m.label} (${m.covers})` : `Through ${m.label}`;
    sel.append(o);
  }
  sel.value = pointNow() || "";
  sel.disabled = list.length === 0;
  sel.addEventListener("change", () => setPoint(sel.value || null));
  const sync = (e) => {
    sel.value = (e && e.detail) || "";
  };
  window.addEventListener("wotr-gate", sync);
  field.append(name, sel);
  container.append(field);
  if (list.length === 0) {
    const n = document.createElement("p");
    n.className = "px-note";
    n.textContent = "No book or arc is marked yet, so whatever a book or arc gates stays veiled.";
    container.append(n);
  }
  return { el: field, unmount: () => window.removeEventListener("wotr-gate", sync) };
}
