// Small synthesised sounds; no files.
let ctx, out, muted = false;
export function wake() {
  if (!ctx) { try { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0.22; out.connect(ctx.destination); } catch { return; } }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
}
export const mute = m => { muted = m; };
function note(f, t = 0, d = 0.5, type = 'triangle', g = 1, to = f) {
  if (!ctx || muted) return;
  const s = ctx.currentTime + t, o = ctx.createOscillator(), a = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(to, s + d);
  a.gain.setValueAtTime(0, s); a.gain.linearRampToValueAtTime(g, s + 0.008); a.gain.exponentialRampToValueAtTime(0.001, s + d);
  o.connect(a).connect(out); o.start(s); o.stop(s + d + 0.05);
}
const SCALE = [392, 466.2, 523.3, 587.3, 698.5, 784];
export const play = {
  jump: () => note(180, 0, 0.12, 'sine', 0.35, 260),
  land: e => note(90, 0, 0.14, 'sine', Math.min(1, e.impact / 10), 50),
  step: () => note(130 + Math.random() * 30, 0, 0.05, 'triangle', 0.18, 80),
  fold: () => { note(110, 0, 0.6, 'sine', 0.8, 330); note(165, 0.05, 0.6, 'triangle', 0.3, 495); },
  swap: () => { note(620, 0, 0.09, 'square', 0.12, 310); note(310, 0.05, 0.12, 'triangle', 0.4, 200); },
  blocked: () => note(120, 0, 0.12, 'square', 0.2, 90),
  shard: e => { const f = SCALE[Math.min(e.chain, 6) - 1]; note(f, 0, 0.9); note(f * 2, 0.04, 0.7, 'sine', 0.4); },
  echo: () => [784, 932, 1175].forEach((f, i) => note(f, i * 0.07, 0.8, 'sine', 0.6)),
  open: () => [196, 293.7, 392, 466.2].forEach((f, i) => note(f, 0.25 + i * 0.05, 1.6, 'triangle', 0.5)),
  join: () => [262, 392, 523].forEach((f, i) => note(f, i * 0.09, 0.7, 'triangle', 0.6)),
  fall: () => note(300, 0, 0.5, 'sawtooth', 0.25, 60),
  exit: () => [392, 466.2, 587.3, 784, 932].forEach((f, i) => note(f, i * 0.1, 1.4, 'triangle', 0.6)),
};
