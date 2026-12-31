import { frame } from '../public/js/core.js';
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], nX = [-1, 0, 0], nY = [0, -1, 0], nZ = [0, 0, -1];
const F = frame([0, 0, 0], Y, nZ);
const f = (r, u, d, o) => ({ to: F.pt(r, u, d), ...o });
const w = (x, y, z, o) => ({ to: [x, y, z], ...o });

const A = frame([0, 0, 18], Y, nZ);
const G = frame(F.pt(0, 0, 28), Z, Y), C = frame(F.pt(0, 30, 28), nY, Z);

// One beam per floor: walk to the node, round the pillar, into its coloured face, collect, repeat.
function latticeRoute() {
  const c = 7, P = (...vs) => vs.reduce((p, [v, k]) => p.map((x, i) => x + v[i] * k), [c, c, c]);
  const legs = [];
  const cyc = [[Y, X], [X, Z], [Z, nY], [nY, nX], [nX, nZ], [nZ, Y]];
  const shards = { [X]: [Z, -5], [Z]: [X, 5], [nY]: [X, -5], [nX]: [Y, -5], [nZ]: [X, 5], [Y]: [X, -5] };
  let first = [Z, -1];
  for (const [u, to] of cyc) {
    const [ax, d] = first, s = Math.sign(d), at = (...v) => ({ to: P([u, 1.2], ...v), walk: 1, near: 0.12 });
    const alongTo = Math.abs(ax[0] * to[0] + ax[1] * to[1] + ax[2] * to[2]);
    if (alongTo) {                       // arriving on the axis of the coloured face
      const same = (ax[0] * to[0] + ax[1] * to[1] + ax[2] * to[2]) * s > 0;
      const side = [0, 1, 2].map(i => 1 - Math.abs(u[i]) - Math.abs(ax[i]));
      if (!same) legs.push(at([ax, s * 1.3], [side, 0.5]), at([ax, s * 1.17], [side, 1.17]), at([ax, -s * 1.17], [side, 1.17]), at([ax, -s * 1.18]));
      else legs.push(at([ax, s * 1.5]));
    } else legs.push(at([ax, s * 1.17]), at([ax, s * 1.17], [to, 1.17]), at([to, 1.17]));
    legs.push({ to: P([u, 1.2]), fold: 1, walk: 1 });
    const [sa, sd] = shards[to];
    // Now standing on `to`, on the far side of the pillar along u: get onto the beam that holds the bird.
    const uAxis = Math.abs(sa[0] * u[0] + sa[1] * u[1] + sa[2] * u[2]);
    const q = (...v) => ({ to: P([to, 1.2], ...v), walk: 1, near: 0.12 });
    if (!uAxis) legs.push(q([u, 1.17]), q([u, 1.17], [sa, Math.sign(sd) * 1.17]), q([sa, Math.sign(sd) * 1.17]));
    else if ((sa[0] * u[0] + sa[1] * u[1] + sa[2] * u[2]) * sd < 0) {
      const side = [0, 1, 2].map(i => 1 - Math.abs(u[i]) - Math.abs(to[i]));
      legs.push(q([u, 1.17]), q([u, 1.17], [side, 1.17]), q([u, -1.17], [side, 1.17]), q([u, -1.17]));
    }
    legs.push(q([sa, sd]));
    first = [sa, sd];
  }
  return legs;
}

export const ROUTES = {
  'four-floors': [
    { to: A.pt(15.5, 0, 2.5) }, { to: A.pt(15.5, 3, 13) }, { to: A.pt(15.5, 3, 19), fold: 1 },
    w(14, 10, 0), w(3, 10, 3), w(-1, 10, 3.2, { fold: 1 }),
    w(0, 7.5, 6), w(0, 3, 9), w(0, 3, 14.5), w(0, 12.5, 14.5), w(0, 13, 9), w(0, 19, 9, { fold: 1 }),
    w(3, 18, 3.5), w(13, 18, 3.5), w(13, 18, 9, { fall: 1 }), w(13, 18, 9.1),
  ],
  'endless-stair': [
    w(13, 2, 1), w(13, 2, 5), w(17.5, 1.5, 7, { fall: 1, walk: 1 }), w(13, 0, 7, { jump: 1, fall: 1 }),
    w(9.9, 0, 7, { jump: 1, fall: 1 }), w(13, 0, 7.5, { jump: 1, fall: 1 }), w(13, 4, 13),
    w(1, 6, 13), w(1, 7, 7), w(-4.7, 5, 7, { jump: 1, fall: 1 }), w(1, 0, 7, { jump: 1, fall: 1 }),
    w(4.1, 5, 7, { jump: 1, fall: 1 }), w(1, 0, 7, { jump: 1, fall: 1 }),
    w(1, 0, 1), w(13, 2, 1), w(13, 4, 13), w(9, 4.5, 13), w(7, 3, 10, { jump: 1, fall: 1 }), w(7, 3, 6),
  ],
  'day-for-night': [
    f(0, 0, 5.8), f(0, 0, 9.6, { jump: 1, fall: 1 }), f(0, 0, 14.2, { jump: 1, swap: 12, fall: 1 }),
    f(0, 0, 18.8, { jump: 1, swap: 12, fall: 1 }), f(0, 0, 22.5, { jump: 1, fall: 1, swap: 12 }),
    f(0, 0, 26.4), f(0, 0, 29, { swap: 0 }), f(0, 0, 32),
    f(-7, 0, 31.5), f(-7, 0, 33.7, { jump: 1, fall: 1, walk: 1 }),
    f(-5.7, 0, 34.9, { jump: 1, fall: 1, swap: 12, walk: 1 }), f(-7, 0, 36, { jump: 1, fall: 1, swap: 12, walk: 1 }),
    f(-5.7, 0, 37.1, { jump: 1, fall: 1, swap: 12, walk: 1 }), f(-7, 0, 38.2, { jump: 1, fall: 1, swap: 12, walk: 1 }),
    f(-5.7, 0, 39.1, { jump: 1, fall: 1, swap: 12, walk: 1 }), f(-6.3, 5, 41.5, { jump: 1, fall: 1, walk: 1 }),
    f(-1, 0, 42.5, { fall: 1 }), f(4.4, 0, 42.5), f(4.4, 0, 39.7, { near: 0.12, walk: 1 }), f(4.4, 0, 37.5, { swap: 0 }),
    f(4.4, 0, 39.7, { near: 0.12, walk: 1 }), f(4.4, 0, 42.3, { swap: 0 }), f(7.8, 0, 41.7), f(8, 0, 33),
    f(11, 0, 33, { jump: 1, fall: 1 }), f(14.5, 0, 33, { jump: 1, fall: 1, swap: 12 }),
    f(17.6, 0, 33, { jump: 1, fall: 1 }), f(14.5, 0, 33, { jump: 1, fall: 1 }), f(10, 0, 33, { jump: 1, fall: 1, swap: 12 }), f(7.6, 0, 33, { jump: 1, fall: 1 }),
    f(1, 0, 32), f(0, 0, 43.7), f(0, 0, 47, { jump: 1, fall: 1 }), f(0, 0, 50.5, { jump: 1, fall: 1, swap: 12 }),
    f(0, 0, 54, { jump: 1, fall: 1, swap: 12 }), f(0, 0, 57, { jump: 1, fall: 1 }), f(0, 0, 59.5),
  ],
  lattice: latticeRoute(),
  'vantage-point': [
    f(0, 0, 2), { look: F.pt(0, 0, 13) }, f(0, 0, 21), f(0, 0, 22), { look: F.pt(0, 2.5, 36) }, f(3, 0, 28.5),
    f(3.4, 0, 25), { look: F.pt(-10, 0, 25) }, f(-4, 0, 25), f(-20, 0, 25), f(0, 0, 25), f(0, 0, 29),
    f(0, 5, 42.5), f(-1.8, 5, 43.2), f(2, 5, 46.5), { look: F.pt(-10, 5, 46.5) }, f(-20, 5, 46.5), f(-20, 5, 49.5),
  ],
  'whole-print': [
    f(0, 0, 6.8), f(0, 0, 10.7, { jump: 1, fall: 1 }), f(0, 0, 15.1, { jump: 1, fall: 1, swap: 12 }), f(0, 0, 18, { jump: 1, fall: 1 }),
    f(2.2, 0, 26), f(0, 0, 30, { fold: 1 }), { to: G.pt(-2.2, 0, 6.7) }, { to: G.pt(0, 0, 10.6), swap: 0 },
    { look: G.pt(0, 0, 17.5) }, { to: G.pt(0, 0, 22.5) }, { to: G.pt(2, 0, 25) }, { to: G.pt(0, 0, 33), fold: 1 },
    { to: C.pt(0, 0, 8.7) }, { to: C.pt(0, 0, 12.8), jump: 1, swap: 12, fall: 1 }, { to: C.pt(0, 0, 17), jump: 1, swap: 12, fall: 1 },
    { to: C.pt(0, 0, 20), jump: 1, fall: 1 }, { to: C.pt(0, 0, 25) },
  ],
};

/** Shortest demonstration that each hidden bird can be reached. */
export const ECHOES = {
  'four-floors': [[{ to: A.pt(16.5, 0, 2) }, { to: A.pt(11, 0, 2) }, { to: A.pt(11, 0, 15) }, { to: A.pt(16.5, 0, 16) }],
    [w(-1, 0, 9, { fold: 1 }), w(0, 2, 1.5)]],
  'endless-stair': [[w(13, 2, 1), w(13, 4, 13), w(1, 6, 13), w(1, 0, 1), w(12.6, 2, 1), w(17.6, 0.4, -3.6, { jump: 1, fall: 1 })],
    [w(13, 2, 1), w(13, 4, 13), w(1, 6, 13), w(1, 0, 1), w(13, 2, 1), w(13, 4, 13), w(1, 6, 13), w(1, 6, 10.5), w(4.8, 0, 11.6, { jump: 1, echo: 2 })]],
  'day-for-night': [[f(0, 0, 0.3), f(0, 0, -3.6, { swap: 0, jump: 1, fall: 1 }), f(0, 0, -7, { jump: 1, fall: 1 })],
    [...ROUTES['day-for-night'].slice(0, 16), f(-5, 5, 41), f(2.6, 3.7, 38, { jump: 1, fall: 1 }), f(4.4, 3.7, 37.5)]],
  lattice: [[w(6.4, 0, 1), w(0.2, 1, 0.2, { fall: 1 })],
    [w(6.4, 0, 1), w(0.2, 1, 0.2, { fall: 1 }), w(1.6, 0, 0, { near: 0.1, walk: 1 }), w(0, 0, 0, { echo: 2 })]],
  'vantage-point': [[f(0, 0, 5.5), { look: F.pt(0, 0, -5) }, f(0, 0, -14.5)]],
  'whole-print': [[...ROUTES['whole-print'].slice(0, 13), { to: C.pt(3.6, 0, 3.5) }, { to: C.pt(6.7, 0, 3.5), jump: 1, fall: 1 }], [f(-2.2, 0, 0.7)]],
};
