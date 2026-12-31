// Deterministic game simulation. No DOM, no Three.js, no Math.sin/cos: the same
// inputs give the same run in the browser, in the tests and on the score server.

export const TICK = 1 / 60;
export const YAW_STEPS = 65536;
export const EYE = 1.55;
const R = 0.3, H = 1.7, STEP = 0.42, SKIN = 1e-4;
const WALK = 5.5, SPRINT = 7.8, JUMP = 5.4, GRAV = 14, TERMINAL = 22;
export const BTN = { JUMP: 1, SPRINT: 2, SWAP: 4, RESPAWN: 8, HINT: 16 };
export const POINTS = { shard: 500, chainMax: 5, chainSecs: 12, echo: 1500, fall: 200, hint: 250, perSec: 25 };

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => add(a, b, -1);
const len = a => Math.sqrt(dot(a, a));
export const axisOf = v => (v[0] ? 0 : v[1] ? 1 : 2);

/** sin of a whole turn split into YAW_STEPS, using only exactly specified arithmetic. */
export function isin(n) {
  n = ((n % YAW_STEPS) + YAW_STEPS) % YAW_STEPS;
  let s = 1;
  if (n >= 32768) { n -= 32768; s = -1; }
  if (n > 16384) n = 32768 - n;
  const x = (n / 16384) * 1.5707963267948966, q = x * x;
  return s * x * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110)))));
}
export const icos = n => isin(n + 16384);

/** An axis-aligned frame: right / up / forward from an origin. All levels are built in frames. */
export function frame(o, up, fwd) {
  const right = cross(fwd, up);
  const pt = (r, u, f) => add(add(add(o, right, r), up, u), fwd, f);
  return {
    up, fwd, right, pt,
    box(r0, r1, u0, u1, f0, f1, kind = 'stone') {
      const a = pt(r0, u0, f0), b = pt(r1, u1, f1);
      return { min: a.map((v, i) => Math.min(v, b[i])), max: a.map((v, i) => Math.max(v, b[i])), kind };
    },
  };
}

/** Rotation taking axis u to axis n (perpendicular), as a function on vectors. */
export const turn = (u, n) => v => {
  const a = dot(v, u), b = dot(v, n);
  return [0, 1, 2].map(i => v[i] - a * u[i] - b * n[i] + a * n[i] - b * u[i] + 0);
};

const hits = (a, b) => a.min[0] < b.max[0] && a.max[0] > b.min[0] && a.min[1] < b.max[1] &&
  a.max[1] > b.min[1] && a.min[2] < b.max[2] && a.max[2] > b.min[2];

export function images(wrap, n) {
  const out = [], c = wrap.map(w => (w ? n : 0));
  for (let x = -c[0]; x <= c[0]; x++) for (let y = -c[1]; y <= c[1]; y++) for (let z = -c[2]; z <= c[2]; z++)
    out.push([x * wrap[0], y * wrap[1], z * wrap[2]]);
  return out;
}

export function maxPoints(level) {
  let p = 0;
  level.shards.forEach((_, i) => { p += POINTS.shard * Math.min(i + 1, POINTS.chainMax); });
  return p + level.echoes.length * POINTS.echo + level.par * 2 * POINTS.perSec;
}

export class Sim {
  constructor(level) {
    this.level = level;
    this.wrap = level.wrap || [0, 0, 0];
    this.solids = [];
    const im = images(this.wrap, 1);
    for (const b of level.boxes) this.addSolid(b, im);
    this.p = [...level.start.p];
    this.up = [...level.start.up];
    this.fwd = [...level.start.fwd];
    this.v = [0, 0, 0];
    this.yaw = 0; this.pitch = 0;
    this.grounded = false; this.coyote = 0; this.foldCool = 0; this.calm = 0;
    this.phase = 0; this.prevBtn = 0;
    this.tick = 0; this.running = false; this.done = false;
    this.shards = level.shards.map(() => false);
    this.echoes = level.echoes.map(() => false);
    this.vantages = (level.vantages || []).map(() => ({ hold: 0, joined: false }));
    this.score = 0; this.chain = 0; this.lastShard = -1e9; this.falls = 0; this.hints = 0; this.hintUntil = -1;
    this.events = [];
    this.safe = { p: [...this.p], up: this.up, fwd: this.fwd };
    if (!level.bounds) {
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const b of level.boxes) for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], b.min[i]); hi[i] = Math.max(hi[i], b.max[i]);
      }
      this.bounds = [lo.map(v => v - 14), hi.map(v => v + 14)];
    } else this.bounds = level.bounds;
  }
  addSolid(b, im = images(this.wrap, 1)) {
    for (const o of im) this.solids.push({ min: add(b.min, o), max: add(b.max, o), kind: b.kind });
  }
  get time() { return this.tick * TICK; }
  get collected() { return this.shards.filter(Boolean).length; }
  get open() { return this.shards.every(Boolean); }
  emit(type, data) { this.events.push({ type, ...data }); }

  active(b) { return b.kind === 'day' ? this.phase === 0 : b.kind === 'night' ? this.phase === 1 : true; }
  body(p = this.p, up = this.up) {
    const min = [0, 0, 0], max = [0, 0, 0];
    for (let i = 0; i < 3; i++) {
      if (up[i]) { const e = p[i] + up[i] * H; min[i] = Math.min(p[i], e); max[i] = Math.max(p[i], e); }
      else { min[i] = p[i] - R; max[i] = p[i] + R; }
    }
    return { min, max };
  }
  free(p, up) { const b = this.body(p, up); return !this.solids.some(s => this.active(s) && hits(b, s)); }

  /** Move along one axis, stopping at the first face. Returns the box hit, or null. */
  slide(axis, d) {
    if (!d) return null;
    this.p[axis] += d;
    const b = this.body();
    let hit = null, best = 0;
    for (const s of this.solids) {
      if (!this.active(s) || !hits(b, s)) continue;
      const back = d > 0 ? b.max[axis] - s.min[axis] : s.max[axis] - b.min[axis];
      if (back > best || (back === best && s.kind === 'fold')) { best = back; hit = s; }
    }
    if (hit) this.p[axis] -= Math.sign(d) * (best + SKIN);
    return hit;
  }

  /** Move sideways with step-up; walking into a fold surface turns gravity. */
  walk(axis, d) {
    if (!d) return false;
    const from = [...this.p];
    const hit = this.slide(axis, d);
    if (!hit) return false;
    const ua = axisOf(this.up), us = this.up[ua];
    const rise = (us > 0 ? hit.max[ua] : -hit.min[ua]) - this.p[ua] * us;   // a painted floor's edge is not a wall
    if (hit.kind === 'fold' && rise > STEP && hit.max[axis] - hit.min[axis] < 0.1 && this.foldCool <= 0 && Math.abs(d) > 0.012 && this.fold(axis, -Math.sign(d))) return true;
    if (this.grounded) {
      const stopped = [...this.p];
      this.p = [...from];
      this.slide(ua, us * STEP);
      if (!this.slide(axis, d)) { this.slide(ua, -us * STEP); return false; }
      this.p = stopped;
    }
    this.v[axis] = 0;
    return false;
  }

  fold(axis, sign) {
    const n = [0, 0, 0]; n[axis] = sign;
    const feet = [...this.p];
    feet[axis] -= sign * (R - SKIN);
    for (const lift of [0.02, 0.2, 0.45]) {
      const p = add(feet, this.up, R + lift);
      if (!this.free(p, n)) continue;
      const rot = turn(this.up, n), old = this.up;
      this.fwd = rot(this.fwd); this.v = rot(this.v); this.p = p; this.up = n;
      this.foldCool = 0.35; this.calm = 0;
      this.emit('fold', { from: old, to: n });
      return true;
    }
    return false;
  }

  respawn() {
    this.falls++; this.score -= POINTS.fall; this.chain = 0;
    this.p = [...this.safe.p]; this.up = this.safe.up; this.fwd = this.safe.fwd;
    this.v = [0, 0, 0]; this.calm = 0;
    this.emit('fall');
  }

  forward() {
    const right = cross(this.fwd, this.up);
    const c = icos(this.yaw), s = isin(this.yaw);
    const f = add(this.fwd.map(v => v * c), right, s);
    return { f, r: cross(f, this.up) };
  }
  eye() { return add(this.p, this.up, EYE); }
  look() {
    const { f } = this.forward();
    return add(f.map(v => v * icos(this.pitch)), this.up, isin(this.pitch));
  }

  /** input: { x, y: -127..127, yaw, pitch: ints, btn: bit field } */
  step(input) {
    if (this.done) return;
    const btn = input.btn | 0, pressed = btn & ~this.prevBtn;
    this.prevBtn = btn;
    this.yaw = input.yaw | 0;
    this.pitch = Math.max(-16000, Math.min(16000, input.pitch | 0));
    const ix = Math.max(-127, Math.min(127, input.x | 0)) / 127, iy = Math.max(-127, Math.min(127, input.y | 0)) / 127;
    if (!this.running && (ix || iy || btn)) this.running = true;
    if (!this.running) return;                 // nothing moves, and nothing needs recording, until you do
    this.tick++;

    const { up } = this, ua = axisOf(up), us = up[ua];
    if (pressed & BTN.RESPAWN) { this.respawn(); return; }
    if (pressed & BTN.HINT && this.time > this.hintUntil) {
      this.hints++; this.score -= POINTS.hint; this.hintUntil = this.time + 6; this.emit('hint');
    }
    if (pressed & BTN.SWAP && this.level.phases) {
      this.phase ^= 1;
      if (this.free()) this.emit('swap');
      else { this.phase ^= 1; this.emit('blocked'); }
    }

    // Wanted sideways velocity.
    const { f, r } = this.forward();
    let m = Math.sqrt(ix * ix + iy * iy); m = m > 1 ? 1 / m : 1;
    const speed = btn & BTN.SPRINT ? SPRINT : WALK;
    const want = add(f.map(v => v * iy * m * speed), r, ix * m * speed);
    const k = Math.min(1, (this.grounded ? 14 : 5) * TICK);
    for (let i = 0; i < 3; i++) if (i !== ua) this.v[i] += (want[i] - this.v[i]) * k;

    // Jump and gravity.
    this.coyote = this.grounded ? 0.14 : this.coyote - TICK;
    if (pressed & BTN.JUMP) this.wantJump = 0.12; else this.wantJump = (this.wantJump || 0) - TICK;
    let jumped = false;
    if (this.wantJump > 0 && this.coyote > 0) {
      this.v[ua] = us * JUMP; this.wantJump = 0; this.coyote = 0; this.grounded = false; jumped = true; this.emit('jump');
    }
    this.v[ua] = us * Math.max(-TERMINAL, this.v[ua] * us - GRAV * TICK);

    this.foldCool -= TICK;
    let folded = false;
    for (let i = 0; i < 3 && !folded; i++) if (i !== ua) folded = this.walk(i, this.v[i] * TICK);

    if (!folded) {
      const falling = this.v[ua] * us <= 0, impact = -this.v[ua] * us, was = this.grounded;
      const hit = this.slide(ua, this.v[ua] * TICK);
      if (hit) { this.v[ua] = 0; if (falling && !was && impact > 3) this.emit('land', { impact }); }
      this.grounded = !!hit && falling;
      if (!this.grounded && was && !jumped) {          // stay glued going down steps
        const keep = [...this.p];
        if (this.slide(ua, -us * STEP)) { this.grounded = true; this.v[ua] = 0; } else this.p = keep;
      }
      if (this.grounded) this.rememberSafe(ua, us); else this.calm = 0;
    }

    for (let i = 0; i < 3; i++) if (this.wrap[i]) {     // the world repeats; so do you
      const w = this.wrap[i];
      if (this.p[i] < 0) { this.p[i] += w; this.emit('wrap', { by: i, d: w }); }
      else if (this.p[i] >= w) { this.p[i] -= w; this.emit('wrap', { by: i, d: -w }); }
    } else if (this.p[i] < this.bounds[0][i] || this.p[i] > this.bounds[1][i]) { this.respawn(); break; }

    this.pickups();
    this.watchVantages();
    this.checkExit();
  }

  rememberSafe(ua, us) {
    if (++this.calm < 12 || this.calm % 6) return;
    const foot = add(this.p, this.up, -0.06);
    for (const s of this.solids) {
      if (s.kind === 'day' || s.kind === 'night' || s.kind === 'joined') continue;
      let ok = true;
      for (let i = 0; i < 3 && ok; i++) ok = foot[i] > s.min[i] && foot[i] < s.max[i];
      if (ok) { this.safe = { p: [...this.p], up: this.up, fwd: this.fwd }; return; }
    }
  }

  /** Shortest offset from a to b in a repeating world. */
  delta(a, b) {
    return sub(b, a).map((d, i) => (this.wrap[i] ? d - this.wrap[i] * Math.round(d / this.wrap[i]) : d));
  }
  /** Some birds can only be taken by someone standing on their floor. */
  upright(i) { const u = this.level.shardUps; return !u || dot(u[i], this.up) > 0.9; }
  pickups() {
    const c = add(this.p, this.up, 0.9);
    this.level.shards.forEach((s, i) => {
      if (this.shards[i] || len(this.delta(c, s)) > 1.05 || !this.upright(i)) return;
      this.shards[i] = true;
      this.chain = this.time - this.lastShard < POINTS.chainSecs ? this.chain + 1 : 1;
      this.lastShard = this.time;
      const pts = POINTS.shard * Math.min(this.chain, POINTS.chainMax);
      this.score += pts;
      this.emit('shard', { i, pts, chain: this.chain });
      if (this.open) this.emit('open');
    });
    this.level.echoes.forEach((s, i) => {
      if (this.echoes[i] || len(this.delta(c, s)) > 1.05) return;
      this.echoes[i] = true; this.score += POINTS.echo;
      this.emit('echo', { i, pts: POINTS.echo });
    });
  }

  /** Broken bridges join when seen from the one place where they look whole. */
  watchVantages() {
    (this.level.vantages || []).forEach((v, i) => {
      const st = this.vantages[i];
      if (st.joined) return;
      const to = sub(v.look, this.eye()), off = sub(this.eye(), v.eye);
      const seen = len(off) < 0.6 && dot(this.look(), to) / len(to) > 0.95;
      st.hold = seen ? st.hold + TICK : 0;
      if (st.hold < 0.35) return;
      if (v.boxes.some(b => hits(this.body(), b))) return;
      st.joined = true;
      for (const b of v.boxes) this.addSolid({ ...b, kind: 'joined' });
      this.emit('join', { i });
    });
  }

  checkExit() {
    const x = this.level.exit;
    if (!this.open || dot(this.up, x.up) < 0.9 || len(this.delta(this.p, x.p)) > 0.9) return;
    this.done = true;
    this.bonus = Math.max(0, Math.round((this.level.par * 2 - this.time) * POINTS.perSec));
    this.score = Math.max(0, this.score + this.bonus);
    this.emit('exit');
  }
  result() { return { time: Math.round(this.time * 1000), points: this.score, falls: this.falls, hints: this.hints, echoes: this.echoes.filter(Boolean).length }; }
}

/** Replays: runs of identical input packed as [count, x, y, dyaw, pitch, btn]. */
export class Recorder {
  constructor() { this.rows = []; this.yaw = 0; }
  push(i) {
    const dy = i.yaw - this.yaw, l = this.rows[this.rows.length - 1];
    this.yaw = i.yaw;
    if (l && !dy && l[1] === i.x && l[2] === i.y && l[4] === i.pitch && l[5] === i.btn && !l[3]) l[0]++;
    else this.rows.push([1, i.x, i.y, dy, i.pitch, i.btn]);
  }
}
/** Re-plays a recording, all at once or a slice at a time. */
export class Replay {
  constructor(level, rows, maxTicks = 60 * 60 * 30) {
    Object.assign(this, { sim: new Sim(level), rows, maxTicks, row: 0, i: 0, yaw: 0, ticks: 0 });
  }
  /** Returns undefined while there is more to do, null for a bad run, or the result. */
  advance(budget = Infinity) {
    const { sim, rows } = this;
    for (; this.row < rows.length; this.row++, this.i = 0) {
      const row = rows[this.row];
      if (!Array.isArray(row) || row.length !== 6 || !row.every(Number.isInteger) || row[0] < 1) return null;
      const [count, x, y, dyaw, pitch, btn] = row;
      for (; this.i < count; this.i++) {
        if (budget-- <= 0) return undefined;
        if (++this.ticks > this.maxTicks) return null;
        this.yaw += dyaw;
        sim.step({ x, y, yaw: this.yaw, pitch, btn });
        sim.events.length = 0;
        if (sim.done) return sim.result();
      }
    }
    return null;
  }
}
export const replay = (level, rows, maxTicks) => new Replay(level, rows, maxTicks).advance();
