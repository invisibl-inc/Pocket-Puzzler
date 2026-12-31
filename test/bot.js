// A bot that plays through the real physics. Each route is a list of legs:
//   to: point to walk towards   jump: jump at the start of the leg   swap: tick to swap on
//   fold: finish when gravity turns   look: stand still and look at a point until a bridge joins
//   echo: finish when that hidden bird (counted from 1) is taken
//   fall: finish when grounded after having left the ground
import { Sim, Recorder, BTN, YAW_STEPS, cross, dot, add } from '../public/js/core.js';

export function play(level, route, { walk = false } = {}) {
  const sim = new Sim(level), rec = new Recorder(), log = [];
  let yaw = 0;
  const send = i => {
    const input = { x: 0, y: 0, yaw, pitch: 0, btn: 0, ...i };
    rec.push(input); sim.step(input);
    const ev = sim.events.splice(0); log.push(...ev.map(e => e.type));
    return ev;
  };
  const aim = t => {
    const d = sim.delta(sim.p, t), a = dot(d, sim.fwd), b = dot(d, cross(sim.fwd, sim.up));
    const want = Math.round(Math.atan2(b, a) / (2 * Math.PI) * YAW_STEPS);
    yaw += ((want - yaw + YAW_STEPS * 100.5) % YAW_STEPS) - YAW_STEPS / 2;
    yaw = Math.round(yaw);
    return Math.hypot(a, b);
  };
  route.forEach((leg, n) => {
    let left = false;
    for (let i = 0; ; i++) {
      if (sim.done) return;
      if (i > 900) throw new Error(`${level.id}: leg ${n} ${JSON.stringify(leg)} stuck at ${sim.p.map(v => v.toFixed(2))} up ${sim.up} shards ${sim.shards}`);
      if (leg.look) {
        aim(leg.look);
        const e = add(leg.look, sim.eye(), -1), l = Math.hypot(...e);
        const pitch = Math.round(Math.asin(dot(e, sim.up) / l) / (2 * Math.PI) * YAW_STEPS);
        if (send({ pitch }).some(e => e.type === 'join')) return;
        continue;
      }
      const dist = aim(leg.to);
      if (leg.echo && sim.echoes[leg.echo - 1]) return;
      if (!leg.echo && !leg.fold && dist < (leg.near || 0.3) && (!leg.fall || (left && sim.grounded))) return;
      let btn = walk || leg.walk ? 0 : BTN.SPRINT;
      if (leg.jump && i < 3) btn |= BTN.JUMP;
      if (leg.swap === i) btn |= BTN.SWAP;
      const ev = send({ y: dist < 0.25 ? 0 : 127, btn });
      if (!sim.grounded) left = true;
      if (ev.some(e => e.type === 'fall')) throw new Error(`${level.id}: fell on leg ${n} ${JSON.stringify(leg)}`);
      if (leg.fold && ev.some(e => e.type === 'fold')) return;
    }
  });
  return { sim, rows: rec.rows, log };
}
