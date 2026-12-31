// Leaderboards. One interface, three homes:
//   server  – this repo's server.js, which re-plays every run before accepting it
//   claude  – the shared database of a published Claude artifact
//   local   – this browser only, when neither is reachable
import { LEVELS } from './levels.js';

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } };
const token = () => {
  let t = read('pp.token');
  if (!t) { t = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); write('pp.token', t); }
  return t;
};
export const store = { read, write };
export const cleanName = s => String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18);

export const mergeBest = (old, r) => ({
  time: old && old.time <= r.time ? old.time : r.time,
  points: old && old.points >= r.points ? old.points : r.points,
});
/** players: [{ id, name, runs: { level: { time, points } } }] */
export function rank(players, level, mode) {
  const rows = [];
  for (const p of players) {
    const runs = p.runs || {};
    let value;
    if (level === 'all') value = LEVELS.reduce((s, l) => s + (Number(runs[l.id]?.points) || 0), 0);
    else value = Number(runs[level]?.[mode]);
    if (value > 0 && Number.isFinite(value)) rows.push({ name: cleanName(p.name) || 'Anonymous', value, me: !!p.me });
  }
  return rows.sort((a, b) => (level !== 'all' && mode === 'time' ? a.value - b.value : b.value - a.value)).map((r, i) => ({ ...r, rank: i + 1 }));
}

export const bests = () => read('pp.bests', {});

const local = {
  kind: 'local',
  async top(level, mode) { return rank([{ me: true, name: read('pp.name', 'You'), runs: bests() }], level, mode); },
  async submit() {},
};
const server = {
  kind: 'server',
  async top(level, mode) {
    const r = await fetch(`api/scores?level=${level}&mode=${mode}`, { headers: { 'x-player': token() } });
    if (!r.ok) throw new Error('The leaderboard did not answer.');
    return (await r.json()).rows;
  },
  async submit({ level, name, rows }) {
    const r = await fetch('api/scores', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ level, name, rows, player: token() }) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'The leaderboard refused this run.');
  },
};
function claude(db, uid) {
  const col = db.collection('scores');
  return {
    kind: 'claude',
    async top(level, mode) {
      const s = await col.limit(1000).get();
      return rank(s.docs.map(d => ({ ...d.data(), me: d.id === uid })), level, mode);
    },
    async submit({ level, name, result }) {
      if (!uid) throw new Error('Sign in to post to the shared board.');
      const ref = db.doc('scores/' + uid), snap = await ref.get(), old = snap.exists ? snap.data() : {};
      const runs = { ...(old.runs || {}) };
      runs[level] = mergeBest(runs[level], result);
      try { await ref.set({ name, runs }); } catch { throw new Error('You can view this board but not post to it. The owner can give you Contributor access.'); }
    },
  };
}

export const boards = {
  home: local, onchange: () => {},
  /** Resolves once a shared home is found or ruled out; late arrivals still switch over. */
  connect() {
    const use = h => { this.home = h; this.onchange(); };
    const found = window.claude?.use
      ? (async () => {
        const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
        if (db) use(claude(db, user ? await user.id() : null));
      })()
      : (async () => {
        const r = await fetch('api/health');
        if (r.ok && (await r.json()).game === 'pocket-puzzler') use(server);
      })();
    this.ready = Promise.race([found.catch(() => {}), new Promise(r => setTimeout(r, 9000))]);
    return this.ready;
  },
  keepBest(level, result) {
    const b = bests(), old = b[level];
    b[level] = mergeBest(old, result); write('pp.bests', b);
    return { time: !old || result.time < old.time, points: !old || result.points > old.points };
  },
  async submit(run) { await this.ready; return this.home.submit(run); },
  top(level, mode) { return this.home.top(level, mode); },
};
