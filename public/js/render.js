// Everything is drawn as an engraving: boxes shaded by hatching whose density follows the light.
import * as THREE from '../vendor/three.module.min.js';
import { images, frame, dot, cross, add, EYE } from './core.js';

const KIND = { stone: 0, fold: 1, day: 2, night: 3, piece: 4, pad: 5, door: 6 };

const VERT = `
attribute vec3 aMin; attribute vec3 aSize; attribute float aKind;
varying vec3 vL; varying vec3 vS; varying vec3 vN; varying vec3 vW; varying float vK;
void main() {
  vL = (position + 0.5) * aSize; vS = aSize; vN = normal; vK = aKind;
  vW = aMin + vL;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const FRAG = `
precision highp float;
uniform vec3 uSky, uPaper, uInk, uSpot; uniform float uFog, uPhase, uTime, uOpen;
varying vec3 vL; varying vec3 vS; varying vec3 vN; varying vec3 vW; varying float vK;
float lines(vec2 p, float sp, float ink) {
  float h = p.x / sp + 0.12 * sin(p.y / sp * 0.7);
  float w = fwidth(h), d = abs(fract(h) - 0.5) * 2.0;
  float l = 1.0 - smoothstep(ink - w * 1.6, ink + w * 1.6, d);
  return mix(l, ink, smoothstep(0.35, 0.8, w));
}
float hatch(vec2 p, float sp, float dark) {
  float a = lines(vec2(p.x + p.y, p.y - p.x), sp, clamp(dark * 1.15, 0.0, 0.95));
  float b = lines(vec2(p.x - p.y, p.x + p.y), sp, clamp((dark - 0.42) * 1.3, 0.0, 0.9));
  return max(a, b);
}
float tess(vec2 p) {
  p *= 1.25;
  float x = p.x + 0.23 * sin(p.y * 6.2832) + 0.07 * sin(p.y * 12.566);
  float y = p.y + 0.20 * sin(p.x * 6.2832 + 1.2);
  return mod(floor(x) + floor(y), 2.0);
}
void main() {
  vec3 n = abs(vN); vec2 uv, sz, wp;
  if (n.x > 0.5) { uv = vL.zy; sz = vS.zy; wp = vW.zy; }
  else if (n.y > 0.5) { uv = vL.xz; sz = vS.xz; wp = vW.xz; }
  else { uv = vL.xy; sz = vS.xy; wp = vW.xy; }
  float dist = distance(vW, cameraPosition);
  float px = max(max(fwidth(uv.x), fwidth(uv.y)), 1e-5);
  vec2 e2 = min(uv, sz - uv);
  float edge = min(e2.x, e2.y);
  float ew = max(0.022, px * 1.1);
  float line = 1.0 - smoothstep(ew, ew + px * 1.2, edge);

  float dark = vN.y > 0.5 ? 0.05 : vN.y < -0.5 ? 0.62 : vN.x > 0.5 ? 0.26 : vN.x < -0.5 ? 0.50 : vN.z > 0.5 ? 0.17 : 0.40;
  float lod = clamp(log2(max(dist, 2.5) / 2.5), 0.0, 5.0), k = floor(lod);
  float ink = mix(hatch(wp, 0.0625 * exp2(k), dark), hatch(wp, 0.0625 * exp2(k + 1.0), dark), smoothstep(0.3, 0.7, lod - k));
  vec3 col;

  if (vK < 0.5) {
    vec2 g = abs(fract(wp) - 0.5); float gp = 0.5 - max(g.x, g.y);
    float grid = (1.0 - smoothstep(0.008, 0.008 + px * 1.5, gp)) * 0.4 * (1.0 - smoothstep(0.02, 0.09, px));
    col = mix(uPaper, uInk, max(max(ink * 0.9, grid), line));
  } else if (vK < 1.5) {
    float w = fwidth(wp.y) * 3.0;
    float wave = abs(fract((wp.x + wp.y) * 1.0 + 0.18 * sin((wp.x - wp.y) * 6.2832) - uTime * 0.25) - 0.5) * 2.0;
    col = mix(uSpot, mix(uSpot, uPaper, 0.55), 1.0 - smoothstep(0.22 - w, 0.22 + w, wave));
    col = mix(col, uInk, max(ink * 0.35, line));
  } else if (vK < 3.5) {
    bool day = vK < 2.5;
    float solid = day ? 1.0 - uPhase : uPhase;
    float t = tess(wp);
    if (solid < 0.98) {
      float outline = 1.0 - smoothstep(ew * 1.6, ew * 1.6 + px, edge);
      float dash = step(0.45, fract((uv.x + uv.y) * 2.0));
      if (outline * dash < 0.5 && (t > 0.5 ? 0.25 : 0.75) > solid) discard;
      if (solid < 0.5 && outline * dash > 0.5) { ink = 0.0; }
    }
    vec3 a = day ? uPaper : mix(uInk, uPaper, 0.10), b = day ? mix(uPaper, uInk, 0.34) : mix(uInk, uPaper, 0.36);
    col = mix(a, b, t);
    col = mix(col, day ? uInk : mix(uInk, uPaper, 0.55), day ? ink * 0.55 : ink * 0.35);
    col = mix(col, day ? uInk : uPaper, line * 0.9);
    if (solid < 0.5) col = day ? uPaper : uInk;
  } else if (vK < 4.5) {
    col = mix(uPaper, uSpot, max(ink * 0.85, line));
  } else if (vK < 5.5) {
    vec2 c = uv - sz * 0.5; float r = length(c), w = fwidth(r) * 1.5;
    if (r > 0.62) discard;
    float ring = abs(r - 0.5) - 0.09, pup = r - 0.17;
    float on = max(1.0 - smoothstep(0.0, w, ring), 1.0 - smoothstep(0.0, w, pup));
    col = mix(uPaper, uSpot, on);
    col = mix(col, uInk, 1.0 - smoothstep(0.0, w, abs(r - 0.6) - 0.012));
  } else {
    vec2 c = uv - vec2(sz.x * 0.5, sz.y * 0.45); float r = length(c * vec2(1.0, 0.62));
    float w = fwidth(r) * 8.0;
    float s = smoothstep(0.3 - w, 0.3 + w, abs(fract(r * 5.0 - uTime * (uOpen > 0.5 ? 0.7 : 0.0)) - 0.5) * 2.0);
    col = uOpen > 0.5 ? mix(uPaper, uSpot, s) : mix(uInk, mix(uInk, uPaper, 0.3), s);
  }
  float fog = smoothstep(0.30, 0.98, dist / uFog);
  gl_FragColor = vec4(mix(col, uSky, fog), 1.0);
  #include <colorspace_fragment>
}`;
const BIRD_VERT = `
varying vec3 vN; varying vec3 vW; varying vec3 vC; attribute vec3 aCol;
void main() {
  mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.0);
  vN = normalize(mat3(m) * normal); vW = w.xyz; vC = aCol;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const BIRD_FRAG = `
uniform vec3 uSky, uInk, uPaper; uniform float uFog; varying vec3 vN; varying vec3 vW; varying vec3 vC;
void main() {
  float l = 0.5 + 0.5 * dot(normalize(vN), normalize(vec3(0.4, 0.8, 0.45)));
  vec3 c = l > 0.62 ? mix(vC, uPaper, 0.25) : l > 0.3 ? vC : mix(vC, uInk, 0.55);
  gl_FragColor = vec4(mix(c, uSky, smoothstep(0.45, 1.0, distance(vW, cameraPosition) / uFog)), 1.0);
  #include <colorspace_fragment>
}`;
const SKY_FRAG = `
uniform vec3 uSky, uInk, uPaper; varying vec3 vD;
void main() {
  vec3 d = normalize(vD); float lum = dot(uSky, vec3(0.33));
  float h = d.y * 46.0 + 0.25 * sin(atan(d.x, d.z) * 9.0), w = fwidth(h);
  float t = 0.05 + 0.32 * abs(d.y);
  float l = 1.0 - smoothstep(t - w, t + w, abs(fract(h) - 0.5) * 2.0);
  gl_FragColor = vec4(mix(uSky, lum < 0.25 ? uPaper : uInk, l * 0.13), 1.0);
  #include <colorspace_fragment>
}`;

function birdGeometry() {
  const half = [[0, 0.46], [0.07, 0.36], [0.08, 0.2], [0.26, 0.24], [0.5, 0.06], [0.62, -0.2], [0.4, -0.08], [0.2, -0.1], [0.09, -0.16], [0.18, -0.42], [0, -0.32]];
  const s = new THREE.Shape(half.concat(half.slice(1, -1).reverse().map(([x, y]) => [-x, y])).map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
  g.translate(0, 0, -0.045);
  const p = g.attributes.position;               // lift the wings
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + Math.abs(p.getX(i)) * 0.45);
  g.computeVertexNormals();
  return g;
}

export class View {
  constructor(canvas) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(76, 1, 0.05, 600);
    this.u = {
      uSky: { value: new THREE.Color() }, uPaper: { value: new THREE.Color() }, uInk: { value: new THREE.Color() }, uSpot: { value: new THREE.Color() },
      uFog: { value: 60 }, uPhase: { value: 0 }, uTime: { value: 0 }, uOpen: { value: 0 },
    };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG });
    this.birdMat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: BIRD_VERT, fragmentShader: BIRD_FRAG, side: THREE.DoubleSide });
    this.bird = birdGeometry();
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 24), new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, fragmentShader: SKY_FRAG,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    }));
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    this.meshes = [];
  }

  boxMesh(list) {
    const g = new THREE.InstancedBufferGeometry(), cube = new THREE.BoxGeometry(1, 1, 1);
    g.index = cube.index; g.setAttribute('position', cube.attributes.position); g.setAttribute('normal', cube.attributes.normal);
    const n = list.length, mn = new Float32Array(n * 3), sz = new Float32Array(n * 3), kd = new Float32Array(n);
    list.forEach((b, i) => { mn.set(b.min, i * 3); sz.set(b.max.map((v, k) => v - b.min[k]), i * 3); kd[i] = KIND[b.kind]; });
    g.setAttribute('aMin', new THREE.InstancedBufferAttribute(mn, 3));
    g.setAttribute('aSize', new THREE.InstancedBufferAttribute(sz, 3));
    g.setAttribute('aKind', new THREE.InstancedBufferAttribute(kd, 1));
    g.instanceCount = n;
    const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false;
    this.scene.add(m); this.meshes.push(m);
    return m;
  }

  load(level) {
    for (const m of this.meshes) { this.scene.remove(m); if (m.geometry !== this.bird) m.geometry.dispose(); if (m.dispose) m.dispose(); }
    this.meshes = [];
    this.level = level;
    for (const [k, c] of [['uSky', 'sky'], ['uPaper', 'paper'], ['uInk', 'ink'], ['uSpot', 'spot']]) this.u[k].value.set(level[c]);
    this.u.uFog.value = level.fog; this.u.uPhase.value = 0;

    const wrap = level.wrap || [0, 0, 0];
    const E = frame(level.exit.p, level.exit.up, level.exit.fwd);
    const list = [...level.boxes,
      E.box(-0.95, -0.7, 0, 2.4, -0.15, 0.15), E.box(0.7, 0.95, 0, 2.4, -0.15, 0.15), E.box(-1.1, 1.1, 2.4, 2.7, -0.2, 0.2), E.box(-0.7, 0.7, 0, 2.4, -0.03, 0.03, 'door')];
    for (const v of level.vantages || []) {
      const V = frame(v.pad, v.up, Math.abs(v.up[1]) ? [0, 0, 1] : [0, 1, 0]);
      list.push(V.box(-0.62, 0.62, 0, 0.012, -0.62, 0.62, 'pad'));
    }
    const all = [];
    for (const o of images(wrap, level.copies || 0)) for (const b of list) all.push({ kind: b.kind, min: add(b.min, o), max: add(b.max, o) });
    this.boxMesh(all);

    this.pieces = (level.vantages || []).map(v => ({ v, t: 0, joined: false, mesh: this.boxMesh(v.pieces.map(b => ({ ...b, kind: 'piece' }))) }));

    this.birdImages = images(wrap, Math.min(level.copies || 0, 2));
    this.birds = [...level.shards.map((p, i) => ({ p, up: level.shardUps?.[i] || this.floorUp(level, p), echo: false, i })),
      ...level.echoes.map((p, i) => ({ p, up: [0, 1, 0], echo: true, i }))];
    const count = this.birds.length * this.birdImages.length;
    const g = this.bird.clone();
    this.birdCol = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    g.setAttribute('aCol', this.birdCol);
    this.flock = new THREE.InstancedMesh(g, this.birdMat, count); this.flock.frustumCulled = false;
    this.scene.add(this.flock); this.meshes.push(this.flock);
  }
  /** Birds hover over whichever floor is just beneath them. */
  floorUp(level, p) {
    let best = [0, 1, 0], d = 1.5;
    for (const u of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]]) for (const b of level.boxes) {
      const a = u.findIndex(Boolean), s = u[a];
      if (![0, 1, 2].every(i => i === a || (p[i] > b.min[i] && p[i] < b.max[i]))) continue;
      const gap = s > 0 ? p[a] - b.max[a] : b.min[a] - p[a];
      if (gap >= 0 && gap < d - 0.01) { d = gap; best = u; }
    }
    return best;
  }

  update(dt, time, sim) {
    this.u.uTime.value = time % 1000;
    const ph = sim ? sim.phase : 0;
    this.u.uPhase.value += (ph - this.u.uPhase.value) * Math.min(1, dt * 14);
    if (Math.abs(ph - this.u.uPhase.value) < 0.01) this.u.uPhase.value = ph;
    this.u.uOpen.value = sim && sim.open ? 1 : 0;

    this.pieces.forEach((p, i) => {
      if (!sim?.vantages[i].joined || p.t >= 1) return;
      p.t = Math.min(1, p.t + dt * 1.8);
      const e = 1 - (1 - p.t) ** 3, g = p.mesh.geometry.attributes;
      p.v.boxes.forEach((b, k) => { for (let a = 0; a < 3; a++) {
        const s = p.v.pieces[k], lo = s.min[a] + (b.min[a] - s.min[a]) * e, hi = s.max[a] + (b.max[a] - s.max[a]) * e;
        g.aMin.array[k * 3 + a] = lo; g.aSize.array[k * 3 + a] = hi - lo;
      } });
      g.aMin.needsUpdate = g.aSize.needsUpdate = true;
    });

    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), Zv = new THREE.Vector3(0, 0, 1);
    const spot = this.u.uSpot.value, paper = this.u.uPaper.value;
    let n = 0;
    for (const b of this.birds) {
      const gone = sim && (b.echo ? sim.echoes[b.i] : sim.shards[b.i]);
      const up = new THREE.Vector3(...b.up);
      q.setFromUnitVectors(Zv, up).multiply(q2.setFromAxisAngle(Zv, time * (b.echo ? -1.3 : 0.9) + b.i));
      const s = gone ? 0 : b.echo ? 0.7 : 1.05;
      const dim = sim && !b.echo && !sim.upright(b.i);
      const c = b.echo ? paper : spot;
      for (const o of this.birdImages) {
        v.set(b.p[0] + o[0], b.p[1] + o[1], b.p[2] + o[2]).addScaledVector(up, Math.sin(time * 2 + b.i) * 0.08);
        m.compose(v, q, sc.set(s, s, s)); this.flock.setMatrixAt(n, m);
        const k = dim ? 0.45 : 1;
        this.birdCol.setXYZ(n++, c.r * k, c.g * k, c.b * k);
      }
    }
    this.flock.instanceMatrix.needsUpdate = true; this.birdCol.needsUpdate = true;
  }

  coarser() { this.gl.setPixelRatio(Math.max(1, this.gl.getPixelRatio() - 0.25)); }
  resize(w, h) {
    this.gl.setSize(w, h, false); this.cam.aspect = w / h;
    this.cam.fov = w < h ? 88 : 76; this.cam.updateProjectionMatrix();
  }
  aim(eye, look, up) {
    this.cam.position.set(...eye);
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), new THREE.Vector3(...look), new THREE.Vector3(...up));
    this.cam.quaternion.setFromRotationMatrix(m);
  }
  draw() { this.sky.position.copy(this.cam.position); this.gl.render(this.scene, this.cam); }
  /** Screen position of a direction from the camera, in -1..1, clamped to the edge. */
  project(offset) {
    const p = new THREE.Vector3(...offset).applyQuaternion(this.cam.quaternion.clone().invert());
    const t = Math.tan(this.cam.fov * Math.PI / 360);
    let x = p.x / (t * this.cam.aspect), y = p.y / t;
    const d = -p.z, on = d > 0 && Math.abs(x) < d * 0.9 && Math.abs(y) < d * 0.85;
    if (on) return { x: x / d, y: y / d, on };
    const k = 0.85 / Math.max(Math.abs(x), Math.abs(y), 1e-6);
    return { x: x * k, y: y * k, on };
  }
}

/** Follows the simulated player, easing over steps and over turns of gravity. */
export class Eye {
  constructor(sim) { this.sim = sim; this.a = this.snap(); this.b = this.a; this.lift = 0; this.turnT = 1; this.dip = 0; }
  snap() { const s = this.sim; return { p: [...s.p], up: s.up, grounded: s.grounded }; }
  tick(events) {
    this.a = this.b; this.b = this.snap();
    for (const e of events) {
      if (e.type === 'wrap') this.a = { ...this.a, p: this.a.p.map((v, i) => (i === e.by ? v + e.d : v)) };
      if (e.type === 'fold') { this.fromEye = add(this.a.p, e.from, EYE); this.from = e.from; this.to = e.to; this.turnT = 0; this.a = this.b; this.lift = 0; }
      if (e.type === 'fall') { this.a = this.b; this.lift = 0; this.turnT = 1; }
      if (e.type === 'land') this.dip = Math.min(0.28, e.impact * 0.018);
    }
    if (this.a.grounded && this.b.grounded && this.a.up === this.b.up) {
      const d = dot(add(this.b.p, this.a.p, -1), this.b.up);
      if (Math.abs(d) < 0.45) { this.lift -= d; this.a = { ...this.a, p: add(this.a.p, this.b.up, d) }; }
    }
  }
  apply(view, alpha, dt, look, calm) {
    const { a, b } = this;
    this.lift *= Math.exp(-dt * 14); this.dip *= Math.exp(-dt * 9);
    let p = a.p.map((v, i) => v + (b.p[i] - v) * alpha);
    p = add(p, b.up, EYE + this.lift - this.dip);
    let l = look, up = b.up;
    if (this.turnT < 1) {
      this.turnT = calm ? 1 : Math.min(1, this.turnT + dt / 0.45);
      const e = 1 - (1 - this.turnT) ** 3, ang = (e - 1) * Math.PI / 2, ax = cross(this.from, this.to);
      const rot = v => { const c = Math.cos(ang), s = Math.sin(ang), k = dot(ax, v), x = cross(ax, v); return v.map((q, i) => q * c + x[i] * s + ax[i] * k * (1 - c)); };
      l = rot(l); up = rot(up);
      p = p.map((v, i) => this.fromEye[i] + (v - this.fromEye[i]) * e);
    }
    view.aim(p, l, up);
  }
}
