// Six levels, all boxes. Each is an original space built on an idea M. C. Escher drew:
// relative gravity, the endless stair, figure and ground, infinite lattices, false perspective.
import { frame, EYE, add } from './core.js';

const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const nX = [-1, 0, 0], nY = [0, -1, 0], nZ = [0, 0, -1];

/** A flight of n steps climbing along forward. */
function stairs(F, r0, r1, u0, f0, n, rise, run, kind = 'stone', thick = 0.5) {
  return Array.from({ length: n }, (_, i) => {
    const top = u0 + rise * (i + 1);
    return F.box(r0, r1, Math.max(u0, top - thick), top, f0 + run * i, f0 + run * (i + 1), kind);
  });
}

/** Break boxes apart by scaling each about the eye: from that eye they still look whole. */
function vantage(F, r, u, f, look, boxes, scales) {
  const eye = F.pt(r, u + EYE, f);
  return {
    eye, pad: F.pt(r, u, f), up: F.up, look, boxes,
    pieces: boxes.map((b, i) => {
      const s = scales[i % scales.length], sc = v => v.map((c, k) => eye[k] + (c - eye[k]) * s);
      return { min: sc(b.min), max: sc(b.max) };
    }),
  };
}
const planks = (F, r0, r1, u, f0, f1, n) => Array.from({ length: n }, (_, i) =>
  F.box(r0, r1, u - 0.35, u, f0 + (f1 - f0) * i / n, f0 + (f1 - f0) * (i + 1) / n));

/* 1 ── One room, four floors. */
function threeFloors() {
  const S = 18;
  const A = frame([0, 0, S], Y, nZ), B = frame([0, 0, S], X, Y), C = frame([0, S, S], nY, X), D = frame([0, 0, 0], Z, Y);
  const boxes = [
    { min: [-1, -1, -1], max: [S + 1, 0, S + 1], kind: 'stone' }, { min: [-1, S, -1], max: [S + 1, S + 1, S + 1], kind: 'stone' },
    { min: [-1, 0, -1], max: [0, S, S + 1], kind: 'stone' }, { min: [S, 0, -1], max: [S + 1, S, S + 1], kind: 'stone' },
    { min: [0, 0, -1], max: [S, S, 0], kind: 'stone' }, { min: [0, 0, S], max: [S, S, S + 1], kind: 'stone' },
    // Ground floor: flight to a balcony against the far wall.
    ...stairs(A, 14, 17, 0, 3, 10, 0.3, 0.7), A.box(13, 18, 2.7, 3, 10, 18),
    A.box(13, 13.4, 0, 2.7, 10, 10.4), A.box(13, 13.4, 0, 2.7, 17, 17.4),
    // Far wall as floor.
    ...stairs(frame([0, 10, 0], Z, nX), -1.5, 1.5, 0, -12, 10, 0.3, 0.6), D.box(1, 6, 2.7, 3, 8.5, 11.5),
    // Left wall as floor.
    ...stairs(B, 2, 5, 0, 4, 10, 0.3, 0.6), B.box(1.5, 5.5, 2.7, 3, 10, 14),
    // Ceiling as floor.
    ...stairs(C, 13, 16, 0, 5, 10, 0.3, 0.6), C.box(12.5, 16.5, 2.7, 3, 11, 15),
    // Folds: coloured ground, walk into it and it becomes the floor.
    A.box(14, 17, 3, 5.6, 17.94, 18, 'fold'),            // balcony -> far wall
    { min: [0, 8.5, 2.5], max: [0.06, 11.5, 6], kind: 'fold' },   // far wall's balcony -> left wall
    { min: [0, 0, 6], max: [0.06, 2.6, 12], kind: 'fold' },       // ground -> left wall
    { min: [0, 0, 6], max: [2.6, 0.06, 12], kind: 'fold' },       // left wall -> ground
    { min: [0, S - 0.06, 6], max: [2.6, S, 12], kind: 'fold' },   // left wall -> ceiling
    { min: [0, S - 2.6, 6], max: [0.06, S, 12], kind: 'fold' },   // ceiling -> left wall
    { min: [6, 0, 0], max: [12, 0.06, 2.6], kind: 'fold' },       // far wall -> ground
  ];
  return {
    id: 'four-floors', name: 'Four Floors', idea: 'Gravity is a matter of opinion',
    view: { eye: [14.5, 6.5, 16.5], look: [6, 9, 3], sway: 1.2, roll: 0.35 },
    tip: 'Walk into a coloured surface and it becomes the floor.',
    par: 75, sky: '#dfe3e1', paper: '#f3f3ee', ink: '#191b1f', spot: '#0b8f86', fog: 90,
    start: { p: A.pt(9, 0.01, 2), up: Y, fwd: nZ }, boxes,
    shards: [A.pt(15.5, 3.9, 13), D.pt(2.5, 3.9, 10), B.pt(3.5, 3.9, 12.5), C.pt(14.5, 3.9, 13.5)],
    echoes: [A.pt(16.5, 0.9, 16.5), [0.9, 2, 1.5]],
    exit: { p: C.pt(9, 0, 13), up: nY, fwd: nX },
  };
}

/* 2 ── Four flights, always up, back where you began. */
function endlessStair() {
  const F = frame([0, 0, 0], Y, Z);             // right = -X, so coordinates are written directly
  const b = (x0, x1, y0, y1, z0, z1, kind = 'stone') => ({ min: [x0, y0, z0], max: [x1, y1, z1], kind });
  const boxes = [
    b(0, 2, -0.5, 0, 0, 2), b(12, 14, 1.5, 2, 0, 2), b(12, 14, 3.5, 4, 12, 14), b(0, 2, 5.5, 6, 12, 14),
    ...stairs(frame([0, 0, 0], Y, X), 0, 2, 0, 2, 8, 0.25, 1.25),
    ...stairs(frame([14, 0, 0], Y, Z), 0, 2, 2, 2, 8, 0.25, 1.25),
    ...stairs(frame([14, 0, 14], Y, nX), 0, 2, 4, 2, 8, 0.25, 1.25),
    ...stairs(frame([0, 0, 14], Y, nZ), 0, 2, 6, 2, 8, 0.25, 1.25),
    // Hollow tower. Its only door faces the third flight.
    b(5, 5.4, 0, 8, 5, 9), b(8.6, 9, 0, 8, 5, 9), b(5.4, 8.6, 0, 8, 5, 5.4),
    b(5.4, 6.3, 0, 8, 8.6, 9), b(7.7, 8.6, 0, 8, 8.6, 9), b(6.3, 7.7, 5.6, 8, 8.6, 9), b(6.3, 7.7, 0, 3, 8.6, 9),
    b(5.4, 8.6, 2.7, 3, 5.4, 8.6),
    b(5, 9, 2.7, 3, 9, 10.6),                    // doorstep
    b(3.3, 5, 4.7, 5, 5.5, 8.5),                 // west ledge
    b(9, 10.7, 0.2, 0.5, 5.5, 8.5),              // east ledge
    b(16, 19, 1.2, 1.5, 5.5, 8.5),               // outer balcony
    b(17, 18.4, 0, 0.4, -4.4, -3),               // echo pillar cap
    b(-6, -3.4, 4.6, 5, 5.7, 8.3),               // outer west balcony
  ];
  // Rails on the inside of the third flight: the easy jump to the door is fenced off
  // except near its foot.
  boxes.push(b(2, 7.6, 5.0, 7.4, 12, 12.2));
  return {
    id: 'endless-stair', name: 'The Endless Stair', idea: 'Climb for ever, arrive where you began',
    view: { eye: [-7, 9.5, -8], look: [8, 3, 8], sway: 1.5 },
    tip: 'Up leads back to the bottom. To reach a ledge below you, step off above it.',
    par: 70, sky: '#b8d0d6', paper: '#f1f2ec', ink: '#16202a', spot: '#d8481f', fog: 38,
    wrap: [0, 8, 0], copies: 5,
    bounds: [[-40, -1e6, -40], [54, 1e6, 54]],
    start: { p: [1, 0.01, 1], up: Y, fwd: X }, boxes,
    shards: [[13, 4.9, 13], [4.1, 5.9, 7], [9.9, 1.4, 7], [17.5, 2.4, 7], [-4.7, 5.9, 7]],
    echoes: [[17.7, 1.3, -3.7], [4.8, 0.8, 12.1]],
    exit: { p: F.pt(-7, 3, 6.3), up: Y, fwd: Z },
  };
}

/* 3 ── Figure and ground: only one colour is solid at a time. */
function dayForNight() {
  const F = frame([0, 0, 0], Y, nZ), b = F.box;
  const boxes = [
    b(-3, 3, -1, 0, 0, 6),
    b(-1.5, 1.5, -0.6, 0, 7, 10, 'day'), b(-1.5, 1.5, -0.6, 0, 11.6, 14.6, 'night'), b(-1.5, 1.5, -0.6, 0, 16.2, 19.2, 'day'),
    b(-2, 2, -1, 0, 20.6, 27),
    // A gate that is only there by day, then a floor that is only there by day.
    b(-2, 2, 0, 4, 24.6, 25, 'day'), b(-2, 2, -0.6, 0, 27, 30.5, 'day'),
    b(-8, 8, -1, 0, 30.5, 44),
    // Tower of alternating steps.
    ...[0, 1, 2, 3, 4, 5].map(i => b(-7.6 + (i % 2) * 1.3, -6.3 + (i % 2) * 1.3, i * 0.75, i * 0.75 + 0.75, 33 + i * 1.1, 34.6 + i * 1.1, i % 2 ? 'night' : 'day')),
    b(-8, -4.6, 4.9, 5.2, 39.7, 43),
    // Air lock: a day shell round a night shell. One is always shut.
    ...shell(b, 4.4, 37.5, 3.2, 'day'), ...shell(b, 4.4, 37.5, 1.5, 'night'), b(1.1, 7.7, 3.4, 3.7, 34.2, 40.8),
    // Side hop.
    b(9.4, 11.4, -0.6, 0, 32, 34, 'night'), b(12.9, 14.9, -0.6, 0.4, 32, 34, 'day'), b(16.2, 19, -0.6, 0.6, 31.5, 34.5),
    // Way out.
    b(-1.2, 1.2, -0.6, 0, 45.4, 47.4, 'night'), b(-1.2, 1.2, -0.6, 0.5, 48.9, 50.9, 'day'), b(-1.2, 1.2, -0.6, 1, 52.4, 54.4, 'night'),
    b(-3, 3, 0, 1, 55.8, 62),
    // Something behind you.
    b(-1, 1, -0.6, 0, -4, -1.6, 'night'), b(-1.4, 1.4, -0.6, 0, -8.4, -5.4),
  ];
  return {
    id: 'day-for-night', name: 'Day for Night', idea: 'Figure and ground trade places',
    view: { eye: [15, 9, -19], look: [0.5, 0.5, -36], sway: 2 },
    tip: 'Tap Swap: light blocks are solid by day, dark blocks by night.',
    par: 90, sky: '#cdd0cf', paper: '#f4f4ef', ink: '#17181c', spot: '#e3a008', fog: 70, phases: true,
    start: { p: F.pt(0, 0.01, 2), up: Y, fwd: nZ }, boxes,
    shards: [F.pt(0, 1.2, 13.1), F.pt(-6.3, 6.1, 41.5), F.pt(4.4, 0.9, 37.5), F.pt(17.6, 1.5, 33)],
    echoes: [F.pt(0, 0.9, -7), F.pt(4.4, 4.6, 37.5)],
    exit: { p: F.pt(0, 1, 59.5), up: Y, fwd: nZ },
  };
}
function shell(b, r, f, h, kind) {
  const t = 0.3;
  return [b(r - h, r + h, 0, 3.4, f - h, f - h + t, kind), b(r - h, r + h, 0, 3.4, f + h - t, f + h, kind),
    b(r - h, r - h + t, 0, 3.4, f - h + t, f + h - t, kind), b(r + h - t, r + h, 0, 3.4, f - h + t, f + h - t, kind)];
}

/* 4 ── A lattice with no edge. Fall and you land where you fell from. */
export const LATTICE = 14;
const CYCLE = [[Y, X], [X, Z], [Z, nY], [nY, nX], [nX, nZ], [nZ, Y]];
function lattice() {
  const P = LATTICE, c = P / 2, h = 0.8, n = 1.2;
  const span = (lo, hi) => ({ min: lo, max: hi, kind: 'stone' });
  const boxes = [span([c - n, c - n, c - n], [c + n, c + n, c + n])];
  for (let a = 0; a < 3; a++) for (const s of [0, 1]) {
    const lo = [c - h, c - h, c - h], hi = [c + h, c + h, c + h];
    lo[a] = s ? c + n : 0; hi[a] = s ? P : c - n;
    boxes.push(span(lo, hi));
  }
  // The loose cube, half a cell off in every direction.
  for (const x of [0, P - 1]) for (const y of [0, P - 1]) for (const z of [0, P - 1]) boxes.push(span([x, y, z], [x + 1, y + 1, z + 1]));
  const mid = [c, c, c];
  for (const [u, to] of CYCLE) {               // with up = u, walk into the pillar's `to` face
    const side = [0, 1, 2].map(i => 1 - Math.abs(u[i]) - Math.abs(to[i]));
    const a = add(add(add(mid, to, h), u, n), side, -h), b2 = add(add(add(mid, to, h + 0.06), u, n + 3), side, h);
    boxes.push({ min: a.map((v, i) => Math.min(v, b2[i])), max: a.map((v, i) => Math.max(v, b2[i])), kind: 'fold' });
  }
  // One shard on each of the other five floors, out along a beam.
  const out = (u, along, d) => add(add(mid, u, h + 0.9), along, d);
  return {
    id: 'lattice', name: 'Lattice', idea: 'Infinity, in one cube',
    view: { eye: [3.2, 10.6, 2], look: [9, 6.4, 13], sway: 1, roll: 0.25 },
    tip: 'There is no edge. Fall, and you come round again. Each colour turns you to the next floor.',
    par: 80, sky: '#0f1217', paper: '#e4e8e6', ink: '#0f1217', spot: '#53c7c0', fog: 40,
    wrap: [P, P, P], copies: 3,
    start: { p: [c, c + h + 0.01, 2.5], up: Y, fwd: Z }, boxes,
    shards: [out(X, Z, -5), out(Z, X, 5), out(nY, X, -5), out(nX, Y, -5), out(nZ, X, 5)],
    shardUps: [X, Z, nY, nX, nZ],
    echoes: [[0, 1.9, 0], [0, P - 3.4, 0]],
    exit: { p: [2, c + h, c], up: Y, fwd: nX },
  };
}

/* 5 ── Wreckage that is a bridge from exactly one place. */
function vantagePoint() {
  const F = frame([0, 0, 0], Y, nZ), L = frame(F.pt(0, 0, 25), Y, nX), b = F.box;
  const boxes = [
    b(-4, 4, -1, 0, 0, 8), b(-5, 5, -1, 0, 20, 30),
    b(-24, -16, -1, 0, 20, 30), b(-3, 3, 4, 5, 42, 49),
    b(-23, -17, 4, 5, 44, 52), b(-2, 2, -1, 0, -16, -11),
    b(-5, -4.6, 0, 1.1, 20, 23.6), b(-5, -4.6, 0, 1.1, 26.4, 30), b(4.6, 5, 0, 1.1, 20, 30),
    b(-24, -23.6, 0, 3, 20, 20.4), b(-16.4, -16, 0, 3, 20, 20.4), b(-24, -16, 3, 3.4, 20, 20.4),
    b(-3, -2.6, 5, 9, 48.6, 49), b(2.6, 3, 5, 9, 48.6, 49), b(-3, 3, 9, 9.4, 48.6, 49),
  ];
  const climb = stairs(F, -1, 1, 0, 30, 15, 1 / 3, 0.8);
  const down = planks(L, 1.0 + 19.5, 3.0 + 19.5, 5, 3, 17, 7);
  return {
    id: 'vantage-point', name: 'Vantage Point', idea: 'It only fits from here',
    view: { eye: [11, 7, -10], look: [-3, 1, -29], sway: 2 },
    tip: 'Stand on a ring and look along the wreckage. When it looks whole, it is whole.',
    par: 65, sky: '#e2c9b5', paper: '#f6efe6', ink: '#1c1a24', spot: '#2743a6', fog: 95, 
    start: { p: F.pt(0, 0.01, 4.5), up: Y, fwd: nZ }, boxes,
    vantages: [
      vantage(F, 0, 0, 2, F.pt(0, 0, 13), planks(F, -1, 1, 0, 8, 20, 6), [0.55, 1.9, 0.75, 1.5, 0.62, 2.3]),
      vantage(F, 0, 0, 5.5, F.pt(0, 0, -5), planks(F, -1, 1, 0, -11, 0, 5), [1.8, 0.6, 1.4, 0.7, 2.1]),
      vantage(F, 3.4, 0, 25, F.pt(-10, 0, 25), planks(L, -1, 1, 0, 5, 16, 6), [0.6, 1.7, 0.8, 2, 0.5, 1.35]),
      vantage(F, 0, 0, 22, F.pt(0, 2.5, 36), climb, [0.7, 1.5, 0.5, 2.1, 1.2, 0.8, 1.7]),
      vantage(F, 2, 5, 46.5, F.pt(-10, 5, 46.5), down, [1.6, 0.55, 2.2, 0.7, 1.35]),
    ],
    shards: [F.pt(3, 0.9, 28.5), F.pt(-20, 0.9, 25), F.pt(-1.8, 5.9, 43.2)],
    echoes: [F.pt(0, 0.9, -14.5)],
    exit: { p: F.pt(-20, 5, 49.5), up: Y, fwd: nZ },
  };
}

/* 6 ── Everything at once; the way out hangs above the way in. */
function wholePrint() {
  const F = frame([0, 0, 0], Y, nZ), b = F.box;
  const G = frame(F.pt(0, 0, 28), Z, Y);        // tower face as floor; forward is the old up
  const C = frame(F.pt(0, 30, 28), nY, Z);      // underside of the sky; forward leads back to the start
  const boxes = [
    b(-3, 3, -1, 0, 0, 7), b(-1.4, 1.4, -0.6, 0, 8.2, 11, 'day'), b(-1.4, 1.4, -0.6, 0, 12.6, 15.4, 'night'),
    b(-3, 3, -1, 0, 16.6, 28), b(-3, 3, -1, 13, 28, 32),
    F.box(-1.6, 1.6, 0, 3, 27.94, 28, 'fold'),
    G.box(-3, 3, 0, 3, 5, 5.4, 'day'), G.box(-3, 3, 0, 3, 8, 8.4, 'night'),
    G.box(-3, 3, -1, 0, 22, 30), C.box(-4, 4, -1, 0, -4, 9),
    G.box(-1.6, 1.6, 0, 3, 29.94, 30, 'fold'),
    C.box(-1.4, 1.4, -0.6, 0, 10.4, 13.2, 'night'), C.box(-1.4, 1.4, -0.6, 0, 14.6, 17.4, 'day'),
    C.box(-4, 4, -1, 0, 18.6, 28),
    C.box(5.4, 8, -0.6, 0.2, 2, 5),
  ];
  return {
    id: 'whole-print', name: 'The Whole Print', idea: 'Every rule on one sheet',
    view: { eye: [15, 13, -4], look: [0, 15, -22], sway: 2 },
    tip: 'The way out hangs above the way in.',
    par: 80, sky: '#1b2a4a', paper: '#eceae0', ink: '#111827', spot: '#f0b429', fog: 80, phases: true,
    start: { p: F.pt(0, 0.01, 2), up: Y, fwd: nZ }, boxes,
    vantages: [vantage(G, 0, 0, 10.6, G.pt(0, 0, 17.5), planks(G, -1, 1, 0, 13, 22, 5), [0.6, 1.8, 0.8, 1.5, 0.65])],
    shards: [F.pt(0, 1.2, 14), F.pt(2.2, 0.9, 26.5), G.pt(-2.2, 0.9, 6.7), G.pt(2, 0.9, 25), C.pt(0, 1.2, 11.8)],
    echoes: [C.pt(6.7, 1.1, 3.5), F.pt(-2.2, 0.9, 0.7)],
    exit: { p: C.pt(0, 0, 25), up: nY, fwd: Z },
  };
}

export const LEVELS = [threeFloors(), endlessStair(), dayForNight(), lattice(), vantagePoint(), wholePrint()];
export const levelById = id => LEVELS.find(l => l.id === id);
