import { Sim, Recorder, BTN, TICK, isin, icos, add, dot, cross } from './core.js';
import { LEVELS } from './levels.js';
import { View, Eye } from './render.js';
import { boards, bests, store, cleanName } from './boards.js';
import * as audio from './audio.js';

const $ = id => document.getElementById(id);
const body = document.body, canvas = $('view');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hasTouch = navigator.maxTouchPoints > 0;
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
export const clock = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(Math.floor(ms % 1000 / 10)).padStart(2, '0')}`;
const num = n => Math.round(n).toLocaleString('en-US');

const view = new View(canvas);
let level = LEVELS.find(l => l.id === store.read('pp.level')) || LEVELS[0];
let sim = null, eye, rec, acc = 0, mode = 'time', yaw = 0, pitch = 0, lastRun = null, posted = null, stride = 0;
let sens = store.read('pp.sens', 1), sound = store.read('pp.sound', true);
audio.mute(!sound);

/* ── screens ── */
const screen = s => { if (s) { body.dataset.screen = s; requestAnimationFrame(size); } return body.dataset.screen; };
function size() { const r = canvas.getBoundingClientRect(); if (r.width && r.height) view.resize(r.width, r.height); }
new ResizeObserver(size).observe(canvas);

function paint() {
  body.style.setProperty('--spot', level.spot);
  const n = parseInt(level.spot.slice(1), 16), lum = 0.3 * (n >> 16) + 0.59 * (n >> 8 & 255) + 0.11 * (n & 255);
  body.style.setProperty('--on-spot', lum > 125 ? '#16181c' : '#ffffff');
}
function choose(l) {
  level = l; store.write('pp.level', l.id); paint(); view.load(l); sim = null;
  $('caption').replaceChildren(el('span', l.idea));
  drawLevels(); drawBoard();
  $('levels').querySelector('[aria-current]').scrollIntoView({ block: 'nearest' });
}
function drawLevels() {
  const b = bests();
  $('levels').replaceChildren(...LEVELS.map(l => {
    const li = el('li'), pick = el('button', null, 'pick'), more = el('div', null, 'more'), go = el('button', 'Play', 'play');
    pick.append(el('strong', l.name), el('span', b[l.id] ? `${clock(b[l.id].time)}, ${num(b[l.id].points)}` : 'Not finished yet', 'best'));
    pick.onclick = () => { if (l !== level) { choose(l); $('levels').querySelector('[aria-current] .pick').focus(); } };
    go.onclick = () => start(l);
    more.append(el('p', l.tip), go); li.append(pick, more);
    if (l === level) li.setAttribute('aria-current', 'true');
    return li;
  }));
}
let boardJob = 0;
async function drawBoard() {
  const job = ++boardJob, all = mode === 'all', host = $('rows');
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  $('where').textContent = { local: 'Kept in this browser. No shared leaderboard is connected.', server: 'Shared leaderboard. Every run is replayed before it counts.', claude: 'Shared with everyone who can open this page.' }[boards.home.kind];
  let rows;
  try { rows = await boards.top(all ? 'all' : level.id, all ? 'points' : mode); } catch { rows = null; }
  if (job !== boardJob) return;
  if (!rows?.length) { host.replaceChildren(el('li', null)); host.firstChild.append(el('span'), el('span', rows ? 'No runs yet. The top spot is open.' : 'The leaderboard did not answer.')); return; }
  const top = rows.slice(0, 10), me = rows.find(r => r.me);
  if (me && !top.includes(me)) top.push(me);
  host.replaceChildren(...top.map(r => {
    const li = el('li', null, r.me ? 'me' : '');
    li.append(el('span', r.rank), el('span', r.name), el('span', !all && mode === 'time' ? clock(r.value) : num(r.value)));
    return li;
  }));
}
document.querySelectorAll('.tabs button').forEach(b => { b.onclick = () => { mode = b.dataset.mode; drawBoard(); }; });

const KEYS = [['Left thumb', 'Put it down anywhere on the left and push to walk. Push further to run.'], ['Right thumb', 'Drag anywhere on the right to look around'],
  ['Jump, Swap', 'Tap. You can keep dragging from the button to look while you leap.'], ['Hint', 'Circles the nearest bird, or the door once it is open']];
$('keys').replaceChildren(...KEYS.flatMap(([k, v]) => [el('dt', k), el('dd', v)]));

if (!hasTouch) $('where').after(el('p', 'Made for a touch screen. On a computer, drag the on-screen controls with the mouse.', 'note'));

/* ── running a level ── */
const BIRD = '<svg viewBox="0 0 24 24"><path d="M12 2l1.6 3 .3 3.4 4-.9 4 3.6 1.6 5.4-5-2.5-4.5.3-.8 1 2 5.7-3.2-2-3.2 2 2-5.7-.8-1-4.5-.3-5 2.5 1.6-5.4 4-3.6 4 .9.3-3.4z"/></svg>';
function start(l = level) {
  if (l !== level) choose(l);
  view.load(level);
  sim = new Sim(level); eye = new Eye(sim); rec = new Recorder(); acc = 0; yaw = pitch = 0; posted = null; stride = 0;
  $('birds').innerHTML = level.shards.map(() => BIRD).join('');
  $('tSwap').hidden = !level.phases;
  letGo(); audio.wake(); screen('play'); document.activeElement?.blur();
  say(level.tip, 6);
}
let sayT = 0;
function say(t, secs = 1.6) { $('say').textContent = t; $('say').style.opacity = 1; sayT = secs; }

/* ── touch controls: every finger is tracked on its own ── */
let latch = 0, stickId = null, origin = null;
const stick = { x: 0, y: 0 }, REACH = 58, looks = new Map();
const pad = $('touch'), ring = $('stick'), nub = ring.firstElementChild;
const BUTTON = { tJump: BTN.JUMP, tSwap: BTN.SWAP, tHint: BTN.HINT };
function letGo() { latch = 0; stickId = null; stick.x = stick.y = 0; looks.clear(); ring.classList.remove('on'); ring.style.left = ring.style.top = nub.style.transform = ''; }
pad.addEventListener('pointerdown', e => {
  if (e.target.id === 'tPause') return;
  e.preventDefault();
  try { pad.setPointerCapture(e.pointerId); } catch { /* finger already gone */ }
  const b = BUTTON[e.target.id];
  if (b) { latch |= b; e.target.classList.add('down'); setTimeout(() => e.target.classList.remove('down'), 140); }
  if (!b && stickId === null && e.clientX < innerWidth * 0.45) {
    stickId = e.pointerId; origin = { x: e.clientX, y: e.clientY };
    ring.classList.add('on'); ring.style.left = `${origin.x}px`; ring.style.top = `${origin.y}px`;
  } else looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
});
pad.addEventListener('pointermove', e => {
  if (e.pointerId === stickId) {
    let x = e.clientX - origin.x, y = e.clientY - origin.y; const m = Math.hypot(x, y);
    if (m > REACH) {                                  // the ring trails a thumb that wanders
      const k = (m - REACH) / m; origin.x += x * k; origin.y += y * k; x -= x * k; y -= y * k;
      ring.style.left = `${origin.x}px`; ring.style.top = `${origin.y}px`;
    }
    const dead = m < 6 ? 0 : 1;
    stick.x = x / REACH * dead; stick.y = -y / REACH * dead; nub.style.transform = `translate(${x}px, ${y}px)`;
  } else if (looks.has(e.pointerId)) {
    const l = looks.get(e.pointerId), dx = e.clientX - l.x, dy = e.clientY - l.y;
    l.x = e.clientX; l.y = e.clientY;
    yaw += dx * 58 * sens; pitch = Math.max(-15800, Math.min(15800, pitch - dy * 50 * sens));
  }
});
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, e => {
  looks.delete(e.pointerId);
  if (e.pointerId === stickId) { stickId = null; stick.x = stick.y = 0; ring.classList.remove('on'); ring.style.left = ring.style.top = nub.style.transform = ''; }
});
for (const t of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(t, e => { if (screen() === 'play') e.preventDefault(); });
document.addEventListener('touchmove', e => { if (screen() === 'play') e.preventDefault(); }, { passive: false });
document.addEventListener('visibilitychange', () => { if (document.hidden && screen() === 'play') pause(); });
$('tPause').onclick = () => pause();

function input() {
  let btn = latch; latch = 0;
  if (Math.hypot(stick.x, stick.y) > 0.88) btn |= BTN.SPRINT;
  return { x: Math.round(stick.x * 127), y: Math.round(stick.y * 127), yaw: Math.round(yaw), pitch: Math.round(pitch), btn };
}

const SAID = {
  shard: e => `+${num(e.pts)}${e.chain > 1 ? `, chain of ${e.chain}` : ''}`, echo: e => `Hidden bird, +${num(e.pts)}`, fall: () => 'Fell, −200',
  open: () => 'The door is open', join: () => 'It holds', blocked: () => 'Something is in the way',
};
const BUZZ = { shard: 18, echo: 30, fold: 25, join: 30, fall: 60, exit: [30, 40, 60] };
function tick() {
  const i = input();
  if (sim.running || i.x || i.y || i.btn) rec.push(i); else { rec = new Recorder(); rec.push(i); }
  sim.step(i);
  const ev = sim.events.splice(0);
  eye.tick(ev);
  for (const e of ev) { audio.play[e.type]?.(e); if (SAID[e.type]) say(SAID[e.type](e), e.type === 'open' ? 3 : 1.6); if (BUZZ[e.type]) navigator.vibrate?.(BUZZ[e.type]); }
  if (sim.grounded) {
    stride += Math.hypot(...sim.v) * TICK;
    if (stride > 2.1) { stride = 0; audio.play.step(); }
  }
  if (sim.done) finish();
}

function pause() { $('pauseTip').textContent = level.tip; letGo(); screen('pause'); }
function resume() { letGo(); screen('play'); }
$('resume').onclick = resume;
$('unstick').onclick = () => { resume(); latch |= BTN.RESPAWN; };
$('restart').onclick = $('again').onclick = () => start();
$('quit').onclick = $('toMenu').onclick = () => { screen('menu'); choose(level); };
$('next').onclick = () => start(LEVELS[(LEVELS.indexOf(level) + 1) % LEVELS.length]);
$('sens').value = sens; $('sens').oninput = e => { sens = +e.target.value; store.write('pp.sens', sens); };
$('sound').checked = sound; $('sound').onchange = e => { sound = e.target.checked; store.write('pp.sound', sound); audio.mute(!sound); };

function finish() {
  const result = sim.result(), better = boards.keepBest(level.id, result);
  lastRun = { level: level.id, result, rows: rec.rows };
  $('rTitle').textContent = `${level.name} finished`;
  $('rTime').textContent = clock(result.time); $('rPoints').textContent = num(result.points);
  $('rTimeNote').textContent = better.time ? 'Your fastest' : `Your fastest is ${clock(bests()[level.id].time)}`;
  $('rPointsNote').textContent = better.points ? 'Your most points' : `Your most is ${num(bests()[level.id].points)}`;
  $('rDetail').textContent = [`Early finish +${num(sim.bonus)}`, `hidden birds ${result.echoes} of ${level.echoes.length}`, `falls ${result.falls}`, `hints ${result.hints}`].join(', ') + '.';
  $('next').textContent = level === LEVELS[LEVELS.length - 1] ? 'Back to level one' : 'Next level';
  const name = cleanName(store.read('pp.name', ''));
  $('name').value = name; $('saved').textContent = '';
  $('save').hidden = false;
  letGo(); screen('result');
  if (name) post(name);
}
async function post(name) {
  const run = lastRun;
  if (posted === run) return;
  posted = run; $('saved').textContent = 'Posting your run…';
  let note;
  try {
    await boards.submit({ ...run, name });
    store.write('pp.name', name);                    // remembered only once a board has taken it
    const [t, p] = await Promise.all([boards.top(run.level, 'time'), boards.top(run.level, 'points')]);
    const a = t.find(r => r.me)?.rank, b = p.find(r => r.me)?.rank;
    note = boards.home.kind === 'local' ? 'Saved in this browser. No shared leaderboard is connected.' : `On the board: ${a} of ${t.length} for time, ${b} of ${p.length} for points.`;
    if (run === lastRun) $('save').hidden = true;
  } catch (e) { posted = null; note = `${e.message} Your best is kept in this browser.`; }
  if (run === lastRun) $('saved').textContent = note;
}
$('save').onsubmit = e => { e.preventDefault(); const n = cleanName($('name').value); if (n) post(n); };

/* ── frame loop ── */
function attract(t) {
  const v = level.view, k = calm ? 0 : t * 0.12;
  const s = Math.sin(k) * v.sway, up = add([0, 1, 0], [1, 0, 0], v.roll ? Math.sin(k * 0.7) * v.roll : 0);
  const d = add(v.look, v.eye, -1), side = cross(d, [0, 1, 0]), n = Math.hypot(...side) || 1;
  const e = add(add(v.eye, side, s / n), [0, 1, 0], Math.cos(k * 1.3) * v.sway * 0.3);
  view.aim(e, add(v.look, e, -1), up);
}
function hud(dt) {
  $('clock').textContent = clock(sim.time * 1000);
  $('points').textContent = num(Math.max(0, sim.score));
  [...$('birds').children].forEach((b, i) => b.classList.toggle('on', sim.shards[i]));
  if ((sayT -= dt) < 0) $('say').style.opacity = 0;
  const m = $('marker'), on = sim.time < sim.hintUntil;
  m.style.display = on ? 'block' : 'none';
  if (on) {
    const e = sim.eye(), list = sim.open ? [add(level.exit.p, level.exit.up, 1.2)] : level.shards.filter((_, i) => !sim.shards[i]);
    const d = list.map(p => sim.delta(e, p)).sort((a, b) => dot(a, a) - dot(b, b))[0], p = view.project(d);
    m.style.left = `${50 + p.x * 50}%`; m.style.top = `${50 - p.y * 50}%`;
  }
}
let last = performance.now(), slow = 0, frames = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000), t = now / 1000; last = now;
  if (screen() === 'play') {
    slow += dt;                                       // drop resolution before dropping frames
    if (++frames === 90) { if (slow / 90 > 0.0215) { view.coarser(); size(); } slow = frames = 0; }
    acc += dt;
    while (acc >= TICK && screen() === 'play') { acc -= TICK; tick(); }
  }
  view.update(dt, t, sim);
  if (sim) {
    const f = sim.fwd, r = cross(f, sim.up), y = Math.round(yaw), p = Math.round(pitch);
    const h = add(f.map(v => v * icos(y)), r, isin(y));
    eye.apply(view, screen() === 'play' ? acc / TICK : 1, dt, add(h.map(v => v * icos(p)), sim.up, isin(p)), calm);
    hud(dt);
  } else attract(t);
  view.draw();
}

boards.onchange = () => { if (screen() === 'menu') drawBoard(); };
boards.connect();
choose(level); size();
requestAnimationFrame(loop);
// Handle for browser tests: open the page with ?test.
if (location.search === '?test') window.__pp = { inject(rows) { let y = 0; for (const [n, a, b, d, p, k] of rows) for (let i = 0; i < n && !sim.done; i++) { y += d; const q = { x: a, y: b, yaw: y, pitch: p, btn: k }; rec.push(q); sim.step(q); sim.events.length = 0; } finish(); }, get sim() { return sim; }, start, choose, LEVELS, view, set look([y, p]) { yaw = y; pitch = p; } };
