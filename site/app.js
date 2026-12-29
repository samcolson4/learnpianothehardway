{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $("#app");
const NAMES = ["C","C sharp","D","E flat","E","F","F sharp","G","A flat","A","B flat","B"];
const isBlack = m => [1,3,6,8,10].includes(m % 12);
const written = COURSE.map((e, i) => e.score ? i + 1 : 0).filter(Boolean);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/* ---------- progress: one record per exercise, kept in this browser ---------- */
const KEY = "lpthw-progress";
let store = {};
try { store = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const rec = n => ({ drills: [], done: false, note: "", ...store["ex" + n] });
function save(n, patch) {
  store["ex" + n] = { ...rec(n), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(store)); $("#saved").textContent = "Progress saved in this browser."; }
  catch { $("#saved").textContent = "This browser is blocking storage, so progress won't be kept."; }
  tally();
}
function tally() {
  const d = written.filter(n => rec(n).done).length;
  $("#tally").textContent = `${d} of ${written.length} done`;
}
/* ---------- sound ---------- */
let ac, bus, live = [];
function audio() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    bus = ac.createDynamicsCompressor(); bus.connect(ac.destination);
  }
  if (ac.state !== "running") ac.resume();
  return ac;
}
function tone(midi, at, dur) {
  const f = 440 * 2 ** ((midi - 69) / 12), g = ac.createGain(), lp = ac.createBiquadFilter();
  const ring = 5 * 2 ** ((60 - midi) / 24), end = at + dur;
  lp.type = "lowpass"; lp.frequency.setValueAtTime(Math.min(9000, f * 9), at); lp.frequency.exponentialRampToValueAtTime(f * 2.5, at + 1.2);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.32, at + 0.006);
  g.gain.setTargetAtTime(0.0001, at + 0.006, ring / 4);
  g.gain.setTargetAtTime(0.0001, Math.max(at + 0.02, end - 0.04), 0.035);
  lp.connect(g).connect(bus);
  [1, .5, .28, .16, .09, .05].forEach((amp, i) => {
    const o = ac.createOscillator(), a = ac.createGain(), h = i + 1;
    o.frequency.value = f * h * Math.sqrt(1 + 0.0004 * h * h); a.gain.value = amp;
    o.connect(a).connect(lp); o.start(at); o.stop(end + 0.3); live.push(o);
  });
}
function tick(at, strong) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = "square"; o.frequency.value = strong ? 1500 : 1000;
  g.gain.setValueAtTime(0.1, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.04);
  o.connect(g).connect(bus); o.start(at); o.stop(at + 0.05); live.push(o);
}

/* ---------- keyboard ---------- */
function keyboard(lo, hi, cls, label, use = []) {
  const whites = []; for (let m = lo; m <= hi; m++) if (!isBlack(m)) whites.push(m);
  let seen = 0, html = "";
  for (let m = lo; m <= hi; m++) {
    const name = NAMES[m % 12] + (m === 60 ? " (middle C)" : ""), u = use.includes(m) ? " use" : "";
    if (isBlack(m)) html += `<button class="b${u}" data-m="${m}" aria-label="${name}" style="left:${(seen - .3) / whites.length * 100}%;width:${.6 / whites.length * 100}%"></button>`;
    else { seen++; html += `<button class="w${u}" data-m="${m}" aria-label="${name}">${label(m)}</button>`; }
  }
  return `<div class="kb ${cls}">${html}</div>`;
}
const light = (m, on, root = document) => $$(`.kb [data-m="${m}"]`, root).forEach(k => k.classList.toggle("on", on));
app.addEventListener("click", e => {
  const k = e.target.closest(".kb button"); if (!k) return;
  const m = +k.dataset.m; audio(); tone(m, ac.currentTime + 0.01, 0.9);
  k.classList.add("on"); setTimeout(() => k.classList.remove("on"), 260);
  if (k.closest("#quiz")) answer(m);
});

/* ---------- playback ---------- */
let tune, playing = null;
function stop() {
  if (!playing) return;
  cancelAnimationFrame(playing.raf); playing = null;
  live.forEach(o => { try { o.stop(); } catch {} }); live = [];
  $$(".lit").forEach(x => x.classList.remove("lit")); $$(".kb .on").forEach(x => x.classList.remove("on"));
  const b = $("#play"); if (b) b.textContent = "Play it to me";
}
function start(qpm) {
  audio(); live = [];
  const beat = 60 / qpm, t0 = ac.currentTime + 0.12, begin = t0 + 4 * beat;
  const data = tune.setUpAudio({ qpm });
  const notes = data.tracks.flat().filter(x => x.cmd === "note").map(x => ({ m: x.pitch, at: x.start * 4 * beat, dur: x.duration * 4 * beat }));
  const beats = Math.ceil(Math.max(...notes.map(x => x.at + x.dur)) / beat - 0.01), len = beats * beat;
  for (let i = 0; i < 4; i++) tick(t0 + i * beat, i === 0);
  if ($("#click").checked) for (let i = 0; i < beats; i++) tick(begin + i * beat, i % 4 === 0);
  notes.forEach(n => tone(n.m, begin + n.at, n.dur));
  const els = $$("#score .abcjs-note, #score .abcjs-rest"), marks = [];
  let at = 0;
  // Notes and rests are drawn in playing order, so walk them alongside their written lengths.
  tune.lines.flatMap(l => l.staff ? l.staff[0].voices[0] : []).filter(e => e.el_type === "note").forEach((e, i) => {
    const d = e.duration * 4 * beat; marks.push({ el: els[i], at, end: at + d }); at += d;
  });
  playing = {}; $("#play").textContent = "Stop";
  const frame = () => {
    if (!playing) return;
    const t = ac.currentTime - begin;
    if (t < 0) $("#play").textContent = "Count " + Math.min(4, Math.max(1, Math.floor((t + 4 * beat) / beat) + 1));
    else $("#play").textContent = "Stop";
    marks.forEach(k => k.el?.classList.toggle("lit", t >= k.at && t < k.end));
    const on = new Set(notes.filter(n => t >= n.at && t < n.at + n.dur - 0.05).map(n => n.m));
    $$("#keys [data-m]").forEach(k => k.classList.toggle("on", on.has(+k.dataset.m)));
    if (t >= len) { const again = $("#loop").checked; stop(); if (again) start(+$("#tempo").value); return; }
    playing.raf = requestAnimationFrame(frame);
  };
  frame();
}

/* ---------- reading test ---------- */
let quiz;
const abcNote = m => { const l = "CDEFGAB"[[0,2,4,5,7,9,11].indexOf(m % 12)], o = Math.floor(m / 12) - 5; return o >= 0 ? l + "'".repeat(o) : l + ",".repeat(-o); };
function ask() {
  let m; do m = quiz.pool[Math.floor(Math.random() * quiz.pool.length)]; while (m === quiz.now);
  quiz.now = m; quiz.missed = false;
  ABCJS.renderAbc("card", `X:1\nM:none\nL:1/1\nK:C clef=${m < 60 ? "bass" : "treble"}\n${abcNote(m)}|]`, { staffwidth: 130, scale: 1.3, foregroundColor: "currentColor", paddingtop: 10, paddingbottom: 10 });
}
function answer(m) {
  const say = t => $("#msg").textContent = t;
  if (quiz.n >= 10) { quiz.n = quiz.right = 0; ask(); say("New round. Which key is this?"); return; }
  if (m !== quiz.now) { quiz.missed = true; say(`That was ${NAMES[m % 12]}${m % 12 === quiz.now % 12 ? ", but in a different octave" : ""}. Try again.`); return; }
  quiz.n++; if (!quiz.missed) quiz.right++;
  if (quiz.n < 10) { say(`Yes, ${NAMES[m % 12]}. ${quiz.right} right first time out of ${quiz.n}.`); ask(); }
  else say(`${quiz.right} out of 10 right first time. ${quiz.right === 10 ? "That's a pass." : "Go again until you get 10."} Press any key for a new round.`);
}

/* ---------- pages ---------- */
let current = 0;
function home() {
  const next = written.find(n => !rec(n).done), begun = written.some(n => rec(n).done);
  const kb = keyboard(48, 76, "big", m => m === 60 ? "C" : "");
  app.innerHTML = `
  <section class="band felt"><div><h1>Learn Piano The Hard Way</h1>
    <p>Forty short exercises that take you from finding middle C to reading Avril 14th off the page. Do them in order. Play every note.</p>
    <a class="go" href="#exercise-${next || 1}">${next ? `${begun ? "Continue with" : "Start"} exercise ${next}` : "Repeat exercise 1"}</a></div></section>
  ${kb}
  <section class="band how"><div><h2>How every exercise works</h2><ol>
    <li><b>Read</b>Look at the score and say it out loud before you touch a key.</li>
    <li><b>Play</b>Play exactly what is written, slowly.</li>
    <li><b>Check</b>Listen to the site's version and compare it with yours.</li>
    <li><b>Fix</b>Find your mistake in the list and correct it.</li>
    <li><b>Drill</b>Do every drill. The explanation comes last.</li></ol></div></section>
  ${PARTS.map((p, i) => `<section class="band part"><div><div><h2>${p.name}</h2><p>${p.goal}</p></div><ol>${COURSE.map((e, j) => ({ e, n: j + 1 })).filter(x => x.e.part === i).map(({ e, n }) => {
    const r = rec(n), k = r.drills.filter(Boolean).length;
    return e.score ? `<li><a href="#exercise-${n}"><b>${n}</b><strong>${e.title}</strong><span class="tag">${r.done ? "Done" : k ? `${k} of ${e.drills.length} drills` : "Ready"}</span></a></li>`
      : `<li><div class="soon"><b>${n}</b><span><strong>${e.title}</strong><small>${e.gist}</small></span></div></li>`;
  }).join("")}</ol></div></section>`).join("")}
  <section class="band sec alt"><p>Exercises 1 to ${written.length} are ready. The rest are planned and may change once you have tried these.</p>${written.some(n => rec(n).note) ? `<h2 style="margin-top:28px">Your notes so far</h2>${written.filter(n => rec(n).note).map(n => `<h3>Exercise ${n}</h3><p class="log">${esc(rec(n).note)}</p>`).join("")}` : ""}</section>`;
}
function exercise(n) {
  const e = COURSE[n - 1], r = rec(n), next = COURSE[n]?.score ? n + 1 : 0;
  const lo = e.keys[0] < 60 && !e.quiz?.some(m => m >= 60) ? 48 : 60, use = [];
  for (let m = e.keys[0]; m <= e.keys[1]; m++) if (!isBlack(m)) use.push(m);
  const li = a => a.map(x => `<li>${x}</li>`).join("");
  app.innerHTML = `
  <section class="band felt"><div><h1>Exercise ${n}: ${e.title}</h1><p>${e.intro}</p></div></section>
  <section class="band sec"><div><h2>Get ready</h2><ol>${li(e.before)}</ol></div></section>
  <section class="band sec"><div><h2>Read it, then play it</h2><div class="score" id="score"></div>
    <div class="ctl"><button class="btn main" id="play">Play it to me</button>
      <label for="tempo">Tempo <input type="range" id="tempo" min="40" max="120" step="2" value="${e.tempo}"><output id="bpm">${e.tempo}</output></label>
      <label><input type="checkbox" id="click"> Click</label><label><input type="checkbox" id="loop"> Repeat</label></div>
    <div class="two"><ol>${li(e.play)}</ol><div id="keys">${keyboard(lo, lo + 12, "small", m => use.includes(m) ? NAMES[m % 12] : "", use)}</div></div></div></section>
  <section class="band sec alt"><div class="two"><div><h2>What you should hear</h2><p>${e.hear}</p></div>
    <div><h2>Fix it</h2><dl>${e.fixes.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl></div></div></section>
  ${e.quiz ? `<section class="band sec"><div><h2>Reading test</h2><p>Press the key for the note shown, on this screen. Ten notes make a round.</p><div class="quiz" id="quiz"><div class="score" id="card"></div>${keyboard(e.quiz[0], e.quiz[0] + (e.quiz.length > 5 ? 24 : 12), "small", m => m === 60 ? "C" : "")}<p class="msg" id="msg" role="status">Which key is this?</p></div></div></section>` : ""}
  <section class="band sec"><div class="two"><div><h2>Drills</h2><ul class="drills">${e.drills.map((d, i) => `<li><label><input type="checkbox" id="drill-${i}" data-drill="${i}"${r.drills[i] ? " checked" : ""}><span>${d}</span></label></li>`).join("")}</ul></div>
    <div><h2>Your notes</h2><label for="note">What tripped you up? What was too easy or unclear?</label><textarea id="note"></textarea></div></div></section>
  <section class="band sec alt why"><div class="two"><div><h2>What you just did</h2><p>${e.why}</p></div><div><h2>From the guitar</h2><p>${e.guitar}</p></div></div></section>
  <section class="band sec"><div class="end"><label><input type="checkbox" id="done"${r.done ? " checked" : ""}> <strong>I played it cleanly and did the drills</strong></label>
    <a class="go" href="${next ? "#exercise-" + next : "#contents"}">${next ? "Go to exercise " + next : "Back to the contents"}</a></div></section>`;
  $("#note").value = r.note;
  tune = null;
  if (!window.ABCJS) { $("#score").textContent = "The notation library didn't load. Check your connection and reload the page."; $("#play").disabled = true; $("#quiz")?.remove(); }
  else { draw(); if (e.quiz) { quiz = { pool: e.quiz, n: 0, right: 0 }; ask(); } }
  $("#play").onclick = () => playing ? stop() : start(+$("#tempo").value);
  $("#tempo").oninput = ev => { $("#bpm").value = ev.target.value; stop(); };
  $$("[data-drill]").forEach(b => b.onchange = () => save(n, { drills: $$("[data-drill]").map(x => x.checked) }));
  $("#done").onchange = ev => save(n, { done: ev.target.checked });
  $("#note").oninput = ev => save(n, { note: ev.target.value });
}
let drawn = 0;
function draw() {
  const box = $("#score"); if (!box || !window.ABCJS) return;
  stop(); drawn = box.clientWidth;
  const scale = drawn < 560 ? 1 : 1.35, per = drawn < 560 ? 2 : 4;
  // Reflow to a readable number of bars per line for this width.
  const src = COURSE[current - 1].score, cut = src.indexOf("\n", src.indexOf("K:")) + 1;
  const bars = src.slice(cut).replace(/\n/g, "").replace("|]", "").split("|");
  const body = bars.map((b, i) => b + (i === bars.length - 1 ? "|]" : "|") + ((i + 1) % per ? "" : "\n")).join("");
  tune = ABCJS.renderAbc("score", src.slice(0, cut).replace(/Q:.*\n/, "") + body, { staffwidth: drawn - 12, scale, add_classes: true, foregroundColor: "currentColor", paddingleft: 4, paddingright: 4, paddingbottom: 26, format: { stretchlast: 1 } })[0];
}
const ro = new ResizeObserver(() => { if (current && $("#score") && Math.abs($("#score").clientWidth - drawn) > 24) draw(); });
ro.observe(app);
function route(ev) {
  stop();
  const n = +(location.hash.match(/^#exercise-(\d+)$/)?.[1] || 0);
  current = written.includes(n) ? n : 0;
  current ? exercise(current) : home();
  tally(); if (ev) scrollTo(0, 0);
}
addEventListener("hashchange", route);
route();
}
