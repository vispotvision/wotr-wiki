// The codex's sound effects: a short sound for each person when their page is opened, and small
// plucked and struck sounds when a link, a button or a node is pressed, with two greater ones: a
// flourish for Start Here and a chime for a page the reader has never opened (codex.js sends
// "wotr-discover"). All of it is made with ElevenLabs, from the sheets in ~/Projects/wotr-music.
// There is no music and no button. A browser lets sound start only after the reader's first press or key.
// A blocking script in the head, kept across page changes (data-persist).
(function () {
  "use strict";
  var me = document.currentScript;
  var BASE = me && me.src ? me.src.replace(/sound\.js(\?.*)?$/, "") : "static/wotr/";
  // the people whose cards open with a sound of their own (people/<card>.mp3)
  var CARDS = "characters/character-cards/";
  var PEOPLE = ["alison-brewster", "amabel-breakspear", "amelia-greymane", "bartram-ellwand", "bett-bodkin", "borin-ironheart", "cozbi-mahuo", "edric-ashmore", "edward-lambert", "faisal", "gerrit-marrick", "gill-huxter", "gimbzo", "godfrey-greymane-—-the-shieldwarden", "gyuro", "haldan-stainmore", "hayato-amagiri", "hiromi-mahuo", "hisae-thornwall", "hodge-toller", "hollis-draycott", "jasper-sealey", "kasane-byakuya", "ketil-brandsson", "kimizu-moto", "kit-quarrel", "kiyome-byakuya", "larkin-gedge", "lettice-rimer", "lorn-stark-—-the-sword", "léonard-lambert", "marion-thurlow", "mark-stark", "maud-corwen", "mizuyi-moto", "muken-moto", "naiser-yukari", "ned-chapman", "neil-pennyworth", "ninian-ditchling", "parkin-gedge", "raizan-tenrai-moto-·-the-doom-breaker", "rob-stark", "senna-yukari", "senri-yukari", "shkarr-vorruken", "shōki-kurenai-moto-·-the-sin-of-wrath", "sodoku-moto", "sonzai-moto", "tenma-moto", "tetsugen-akagane", "thibault-le-lambert", "thimble", "tizz-copperwick", "ulf-stark", "vaashuuk-snorr-khal-·-the-sin-of-sloth", "wolstan-kemp", "wystan-greymane", "yeom-seolhwa", "ylva-stark", "yukazuri-moto", "yusif-stark"];
  function slugHere() { return ((document.body && document.body.getAttribute("data-slug")) || "").toLowerCase().replace(/(^|\/)index$/, "$1"); }

  var ctx = null;
  function context() {
    if (ctx) return ctx;
    var A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    try { ctx = new A(); } catch (e) { ctx = null; }
    return ctx;
  }
  // fetched once, kept decoded; a sound that has not arrived yet is simply not heard
  var kept = {};
  function sound(name, gain) {
    var c = context();
    if (!c) return;
    if (c.state === "suspended") c.resume();
    function go(buf) {
      var n = c.createBufferSource();
      var g = c.createGain();
      n.buffer = buf;
      g.gain.value = gain;
      n.connect(g);
      g.connect(c.destination);
      n.start();
    }
    if (kept[name]) { if (kept[name] !== true) go(kept[name]); return; }
    kept[name] = true;
    fetch(BASE + name + ".mp3").then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); })
      .then(function (d) { return new Promise(function (ok, no) { c.decodeAudioData(d, ok, no); }); })
      .then(function (buf) { kept[name] = buf; go(buf); })
      .catch(function () { delete kept[name]; });
  }
  var last = 0;
  var startedAt = -9e9;
  function chime(kind) {
    var t = Date.now();
    if (kind !== "start" && kind !== "found" && t - last < 60) return;
    last = t;
    if (kind === "start") startedAt = t;
    sound("press/" + (kind === "link" ? "link-" + (1 + Math.floor(Math.random() * 4)) : kind), kind === "start" || kind === "found" ? 0.5 : 0.35);
  }
  // a person's own sound as their page opens, once the reader has pressed something
  var woken = false;
  var greeted = {};
  function greet() {
    var here = slugHere();
    var who = here.indexOf(CARDS) === 0 ? here.slice(CARDS.length) : "";
    if (!woken || !who || PEOPLE.indexOf(who) < 0 || Date.now() - (greeted[who] || 0) < 60000) return;
    greeted[who] = Date.now();
    sound("people/" + who, 0.7);
  }

  function first() {
    removeEventListener("pointerdown", first, true);
    removeEventListener("keydown", first, true);
    woken = true;
    greet();
  }
  addEventListener("pointerdown", first, true);
  addEventListener("keydown", first, true);

  document.addEventListener("click", function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    var a = t.closest("a[href]");
    if (a) {
      var home = !a.host || a.host === location.host;
      chime(home && /(^|\/)start-here(\.html)?\/?([?#]|$)/.test(a.getAttribute("href") || "") ? "start" : "link");
      return;
    }
    if (t.closest("button, summary, [role='button'], [role='tab'], .node, .fx-part, input[type='checkbox'], select, label")) chime("press");
  }, true);

  document.addEventListener("nav", greet);
  // a page never opened before (codex.js): the find-chime, unless the Start Here fanfare is still ringing
  document.addEventListener("wotr-discover", function () {
    if (!ctx || ctx.state !== "running" || Date.now() - startedAt < 2600) return;
    setTimeout(function () { chime("found"); }, 180);
  });
})();
