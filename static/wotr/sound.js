// The codex's sound: music behind the pages, and a small gilt chime when a link, a button or a node
// is pressed, with two greater ones: a fanfare for Start Here and a find-chime for a page the reader
// has never opened (codex.js sends "wotr-discover"). The note button in the sidebar (finish.rs,
// .wotr-sound) opens the soundtrack: sound on or off, and what plays first: the main theme "Up the
// Spine of Atla'zon" (the default), any track, or one theme of a person or a place. When a track
// ends the music wanders on to another at random. The choice is kept. A browser lets sound start only after the reader's first press or key, so the music
// begins then. A blocking script in the head, kept across page changes (data-persist), so the music
// plays on while the reader moves between pages. Lucifero's theme is not here: his card is private.
(function () {
  "use strict";
  var me = document.currentScript;
  var BASE = me && me.src ? me.src.replace(/sound\.js(\?.*)?$/, "") : "static/wotr/";
  // [file, title, whose, shelf]
  var TRACKS = [
    ["up-the-spine-1", "Up the Spine of Atla'zon", "The main theme, first take", "main"],
    ["up-the-spine-2", "Up the Spine of Atla'zon", "The main theme, second take", "main"],
    ["up-the-spine-3", "Up the Spine of Atla'zon", "The main theme, third take", "main"],
    ["01-muken-moto", "The Tokenless Crown", "Muken Moto", "people"],
    ["02-sodoku-moto", "The Author of Fate", "Sodoku Moto", "people"],
    ["03-raizan-tenrai-moto", "The Morning You Die", "Raizan Tenrai Moto", "people"],
    ["04-shoki-kurenai-moto", "Fire With Your Name On It", "Sh\u014dki Kurenai Moto", "people"],
    ["05-vaashuuk-snorr-khal", "Everything Goes Thick", "Vaashuuk Snorr-Khal", "people"],
    ["06-lorn-stark", "The Line in the Snow", "Lorn Stark", "people"],
    ["07-godfrey-greymane", "The King's Wall", "Godfrey Greymane", "people"],
    ["08-hayato-amagiri", "Two Days and a Road", "Hayato Amagiri", "people"],
    ["09-naiser-yukari", "The Book of Weight", "Naiser Yukari", "people"],
    ["10-faisal", "The Bound Flame", "Faisal", "people"],
    ["11-kasane-byakuya", "Red at the King's Shoulder", "Kasane Byakuya", "people"],
    ["12-tetsugen-akagane", "The Fox's Heartbeat", "Tetsugen Akagane", "people"],
    ["14-dougou-zettari", "The Iron Bison", "Dougou Zettari", "people"],
    ["cozbi-mahuo", "The Host's Table", "Cozbi Mahuo", "people"],
    ["15-the-meridian", "The Waking World Marches", "The Meridian", "places"],
    ["16-elysar", "Noon Without End", "Elysar", "places"],
    ["17-somnaris", "Between Two Dusks", "Somnaris", "places"],
    ["18-morrowmere", "The Ferryman Rows On", "Morrowmere", "places"],
    ["19-sylvannon", "What Burns Comes Back", "Sylvannon", "places"],
    ["20-cindermark", "Where the First Dragon Woke", "Cindermark", "places"],
    ["21-gaiadeep", "The Iron Deep", "Gaiadeep", "places"],
    ["22-kilojigok", "Contracts in a Furnace Hand", "Kilojigok", "places"],
    ["23-the-root", "The Stone Miles", "The Root", "places"],
    ["24-where-the-realms-collide", "Where the Realms Collide", "The battle theme", "fights"],
    ["25-one-of-us-walks-home", "One of Us Walks Home", "The duel to the death", "fights"],
    ["26-the-soul-climbs", "The Soul Climbs", "Climbing a Stage", "fights"],
    ["north-1-go-north", "Go North Until the Ground Stops Wanting You", "The North's theme", "north"],
    ["north-2-the-ashen-crown", "The Ashen Crown", "Kharven-Seat and House Moto", "north"],
    ["north-3-green-and-rose-overhead", "Green and Rose Overhead", "The Aurora Reach of the Keld", "north"],
    ["north-4-past-the-last-tree", "Past the Last Tree", "The Polar Reach", "north"],
    ["north-5-the-north-marches", "The North Marches", "The North at war", "north"]
  ];
  var SHELVES = [["people", "The people"], ["places", "The places"], ["fights", "The fights"], ["north", "The North"]];
  var KEY_ON = "wotr-sound";
  var KEY_PICK = "wotr-sound-pick";
  var KEY_AT = "wotr-sound-at";
  var LOUD = 0.32;
  var mem = {};
  function get(k, s) {
    try { return (s ? sessionStorage : localStorage).getItem(k); } catch (e) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; }
  }
  function put(k, v, s) {
    try { (s ? sessionStorage : localStorage).setItem(k, v); } catch (e) { mem[k] = v; }
  }
  var on = get(KEY_ON) !== "off";

  // ---------------------------------------------------------------- the music
  // The pick says what plays first: "main" (a take of the main theme), "all" (any track) or one
  // track's file. When a track ends the music wanders on to another at random, every track once
  // before any comes round again.
  var pick = get(KEY_PICK) || "main";
  function at(file) {
    for (var i = 0; i < TRACKS.length; i++) if (TRACKS[i][0] === file) return i;
    return -1;
  }
  if (pick !== "main" && pick !== "all" && at(pick) < 0) pick = "main";
  function any(n) { return Math.floor(Math.random() * n); }
  function firstOf(p) {
    if (p === "main") return any(3);
    if (p === "all") return any(TRACKS.length);
    return at(p);
  }
  var heard = [];
  function wander() {
    if (heard.indexOf(now) < 0) heard.push(now);
    var left = [];
    for (var i = 0; i < TRACKS.length; i++) if (heard.indexOf(i) < 0) left.push(i);
    if (!left.length) {
      heard = [now];
      for (var j = 0; j < TRACKS.length; j++) if (j !== now) left.push(j);
    }
    return left[any(left.length)];
  }
  var audio = null;
  var now = firstOf(pick);
  var resumeAt = 0;
  var fade = null;
  (function () {
    // pick|track|seconds, kept for this tab so a page change picks up where the music was
    var was = (get(KEY_AT, true) || "").split("|");
    var i = at(was[1] || "");
    if (was[0] !== pick || i < 0) return;
    now = i;
    resumeAt = parseFloat(was[2]) || 0;
  })();

  function ramp(to, ms, then) {
    if (fade) clearInterval(fade);
    var from = audio.volume;
    var steps = Math.max(1, Math.round(ms / 50));
    var i = 0;
    fade = setInterval(function () {
      i++;
      audio.volume = Math.max(0, Math.min(1, from + (to - from) * (i / steps)));
      if (i >= steps) { clearInterval(fade); fade = null; if (then) then(); }
    }, 50);
  }
  function current() { return TRACKS[now]; }
  function load(i) {
    now = i;
    audio.src = BASE + "music/" + current()[0] + ".mp3";
    paint();
  }
  function remember() {
    if (audio && audio.src) put(KEY_AT, pick + "|" + current()[0] + "|" + Math.floor(audio.currentTime || 0), true);
  }
  function play() {
    if (!on) return;
    if (!audio) {
      audio = new Audio();
      audio.preload = "auto";
      audio.volume = 0;
      audio.addEventListener("ended", function () { load(wander()); audio.play().catch(function () {}); });
      load(now);
      if (resumeAt > 0) {
        var t = resumeAt;
        audio.addEventListener("loadedmetadata", function seek() {
          audio.removeEventListener("loadedmetadata", seek);
          if (t < (audio.duration || 0) - 2) audio.currentTime = t;
        });
      }
      setInterval(remember, 4000);
    }
    if (!audio.paused && !fade) return;
    audio.play().then(function () { ramp(LOUD, 2500); }).catch(function () {});
  }
  // a new pick: the old music fades out and the pick comes in from its start
  function choose(p) {
    if (!on) { on = true; put(KEY_ON, "on"); chime("on"); }
    pick = p;
    put(KEY_PICK, p);
    var i = firstOf(p);
    heard = [];
    if (audio) {
      var a = audio;
      var swap = function () { a.pause(); load(i); a.volume = 0; remember(); play(); };
      if (a.paused) swap(); else ramp(0, 400, swap);
      paint();
      return;
    }
    now = i;
    resumeAt = 0;
    play();
    paint();
  }
  function hush() {
    if (!audio || audio.paused) return;
    ramp(0, 600, function () { audio.pause(); remember(); });
  }
  addEventListener("pagehide", remember);

  // ---------------------------------------------------------------- the chimes, drawn here
  var ctx = null;
  function context() {
    if (ctx) return ctx;
    var A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    try { ctx = new A(); } catch (e) { ctx = null; }
    return ctx;
  }
  // D minor, as the theme: D, F, G, A, C, and the octaves above
  var HZ = { D4: 293.66, D5: 587.33, F5: 698.46, G5: 783.99, A5: 880.0, C6: 1046.5, D6: 1174.66, F6: 1396.91, G6: 1567.98, A6: 1760.0, D7: 2349.32 };
  // one struck bell: a fundamental, its bright partials, a fast strike and a long gold tail
  function bell(hz, when, gain, tail) {
    var c = ctx;
    var out = c.createGain();
    out.gain.setValueAtTime(0.0001, when);
    out.gain.exponentialRampToValueAtTime(gain, when + 0.006);
    out.gain.exponentialRampToValueAtTime(0.0001, when + tail);
    out.connect(c.destination);
    [[1, 1], [2.76, 0.32], [5.4, 0.12], [2.0, 0.18]].forEach(function (p) {
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(hz * p[0], when);
      g.gain.setValueAtTime(p[1], when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + tail / (p[0] > 2 ? 2.2 : 1));
      o.connect(g);
      g.connect(out);
      o.start(when);
      o.stop(when + tail + 0.05);
    });
  }
  var LINKS = ["D6", "F6", "G6", "A6"];
  var last = 0;
  var startedAt = -9;
  function chime(kind) {
    if (!on) return;
    var c = context();
    if (!c) return;
    if (c.state === "suspended") c.resume();
    var t = c.currentTime + 0.01;
    if (kind !== "start" && kind !== "found" && t - last < 0.06) return;
    last = t;
    if (kind === "link") {
      bell(HZ[LINKS[Math.floor(Math.random() * LINKS.length)]], t, 0.045, 0.9);
    } else if (kind === "on") {
      bell(HZ.D5, t, 0.04, 0.8);
      bell(HZ.A5, t + 0.09, 0.04, 0.9);
      bell(HZ.D6, t + 0.18, 0.045, 1.2);
    } else if (kind === "start") {
      // Start Here: a deep bell, the D minor climb, and the octave held at the top
      bell(HZ.D4, t, 0.05, 2.6);
      bell(HZ.D5, t + 0.02, 0.03, 1.6);
      ["F5", "A5", "D6", "F6"].forEach(function (n, i) { bell(HZ[n], t + 0.11 + i * 0.09, 0.034, 1.0); });
      bell(HZ.A6, t + 0.52, 0.03, 2.2);
      bell(HZ.D6, t + 0.52, 0.028, 2.4);
      bell(HZ.D7, t + 0.6, 0.012, 1.8);
      startedAt = t;
    } else if (kind === "found") {
      // a new page found: a turn up to the tonic and a glitter of high bells after it
      bell(HZ.G5, t, 0.032, 0.7);
      bell(HZ.A5, t + 0.1, 0.034, 0.8);
      bell(HZ.D6, t + 0.2, 0.04, 1.8);
      bell(HZ.A5, t + 0.2, 0.018, 1.6);
      ["A6", "D7", "F6", "A6"].forEach(function (n, i) { bell(HZ[n], t + 0.34 + i * 0.07, 0.011, 0.9); });
    } else {
      bell(HZ.G5, t, 0.05, 0.55);
      bell(HZ.D6, t + 0.02, 0.02, 0.5);
    }
  }

  // ---------------------------------------------------------------- the soundtrack panel
  var panel = null;
  var opener = null;
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function row(p, title, whose) {
    var b = el("button", "wotr-pick");
    b.type = "button";
    b.setAttribute("data-pick", p);
    b.appendChild(el("span", "wotr-pick-title", title));
    if (whose) b.appendChild(el("span", "wotr-pick-whose", whose));
    return b;
  }
  function build() {
    var d = el("div", "wotr-tracks");
    d.setAttribute("role", "dialog");
    d.setAttribute("aria-label", "The soundtrack");
    var top = el("div", "wotr-tracks-top");
    top.appendChild(el("span", "wotr-tracks-name", "The soundtrack"));
    var sw = el("button", "wotr-tracks-onoff");
    sw.type = "button";
    top.appendChild(sw);
    d.appendChild(top);
    d.appendChild(el("p", "wotr-tracks-now"));
    var list = el("div", "wotr-tracks-list");
    list.appendChild(row("main", "Up the Spine of Atla'zon", "The main theme first, then wherever the music wanders"));
    list.appendChild(row("all", "Every track", "At random, start to finish"));
    SHELVES.forEach(function (sh) {
      list.appendChild(el("h4", "wotr-tracks-shelf", sh[1]));
      TRACKS.forEach(function (t) { if (t[3] === sh[0]) list.appendChild(row(t[0], t[1], t[2])); });
    });
    d.appendChild(list);
    document.body.appendChild(d);
    return d;
  }
  function place() {
    if (!panel || !opener) return;
    var r = opener.getBoundingClientRect();
    if (!r.width) { close(false); return; }
    var w = Math.min(320, innerWidth - 16);
    panel.style.width = w + "px";
    var left = Math.max(8, Math.min(r.left, innerWidth - w - 8));
    panel.style.left = left + "px";
    var below = innerHeight - r.bottom - 12;
    var above = r.top - 12;
    if (below >= 280 || below >= above) {
      panel.style.top = (r.bottom + 6) + "px";
      panel.style.bottom = "";
      panel.style.maxHeight = Math.max(160, below) + "px";
    } else {
      panel.style.top = "";
      panel.style.bottom = (innerHeight - r.top + 6) + "px";
      panel.style.maxHeight = Math.max(160, above) + "px";
    }
  }
  function open(btn) {
    if (!panel || !document.body.contains(panel)) panel = build();
    opener = btn;
    btn.setAttribute("aria-expanded", "true");
    panel.hidden = false;
    paint();
    place();
    var lit = panel.querySelector(".wotr-pick[aria-pressed='true']") || panel.querySelector(".wotr-tracks-onoff");
    if (lit) { lit.focus({ preventScroll: true }); if (lit.scrollIntoView) lit.scrollIntoView({ block: "nearest" }); }
  }
  function close(back) {
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    if (opener) { opener.setAttribute("aria-expanded", "false"); if (back) opener.focus(); }
  }
  addEventListener("resize", place);
  addEventListener("keydown", function (ev) { if (ev.key === "Escape" && panel && !panel.hidden) close(true); });

  function paint() {
    document.querySelectorAll(".wotr-sound").forEach(function (b) {
      b.setAttribute("aria-pressed", String(on));
      b.setAttribute("aria-haspopup", "dialog");
      if (!b.hasAttribute("aria-expanded")) b.setAttribute("aria-expanded", "false");
      b.setAttribute("title", "The soundtrack (" + (on ? "on" : "off") + ")");
    });
    if (!panel) return;
    var sw = panel.querySelector(".wotr-tracks-onoff");
    sw.setAttribute("aria-pressed", String(on));
    sw.textContent = on ? "Sound on" : "Sound off";
    panel.querySelectorAll(".wotr-pick").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-pick") === pick));
      if (audio && on && b.getAttribute("data-pick") === current()[0]) b.setAttribute("data-now", ""); else b.removeAttribute("data-now");
    });
    var now = panel.querySelector(".wotr-tracks-now");
    var t = audio ? current() : null;
    now.textContent = !on ? "Music and chimes are off." : t ? "Playing: " + t[1] + " \u2014 " + t[2] : "Plays from your first press.";
  }
  function first() {
    removeEventListener("pointerdown", first, true);
    removeEventListener("keydown", first, true);
    play();
  }
  addEventListener("pointerdown", first, true);
  addEventListener("keydown", first, true);

  document.addEventListener("click", function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    var b = t.closest(".wotr-sound");
    if (b) {
      if (panel && !panel.hidden && opener === b) close(false); else open(b);
      chime("press");
      return;
    }
    if (t.closest(".wotr-tracks-onoff")) {
      on = !on;
      put(KEY_ON, on ? "on" : "off");
      paint();
      if (on) { chime("on"); play(); } else hush();
      return;
    }
    var p = t.closest(".wotr-pick");
    if (p) { chime("press"); choose(p.getAttribute("data-pick")); return; }
    if (panel && !panel.hidden && !t.closest(".wotr-tracks")) close(false);
    var a = t.closest("a[href]");
    if (a) {
      var home = !a.host || a.host === location.host;
      chime(home && /(^|\/)start-here(\.html)?\/?([?#]|$)/.test(a.getAttribute("href") || "") ? "start" : "link");
      return;
    }
    if (t.closest("button, summary, [role='button'], [role='tab'], .node, .fx-part, input[type='checkbox'], select, label")) chime("press");
  }, true);

  document.addEventListener("nav", function () { close(false); paint(); });
  // a page never opened before (codex.js): the find-chime, unless the Start Here fanfare is still ringing
  document.addEventListener("wotr-discover", function () {
    var c = ctx;
    if (!on || !c || c.state !== "running") return;
    if (c.currentTime - startedAt < 1.8) return;
    setTimeout(function () { chime("found"); }, 180);
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", paint);
  else paint();
})();
