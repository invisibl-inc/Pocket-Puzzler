// The leaderboard on Cloudflare. Static files are served straight from public/; only /api/* gets here.
// As in server.js, a run counts only if its inputs, replayed here, finish the level.
// The free plan allows little processing per request, so the replay runs in slices: each is a
// separate request to the Durable Object, which holds the half-finished replay in memory.
import { DurableObject } from 'cloudflare:workers';
import { Replay } from '../public/js/core.js';
import { mergeBest } from '../public/js/boards.js';
import { MAX_BODY, MAX_TICKS, PER_MINUTE, playerId, readRun, readQuery, topRows } from '../lib/scores.js';

const SLICE = 400;                              // ticks; about 7 seconds of play
const MAX_SLICES = Math.ceil(MAX_TICKS / SLICE) + 1;
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/api/health') return json({ game: 'pocket-puzzler' });
    if (url.pathname !== '/api/scores') return json({ error: 'Not found.' }, 404);
    const board = env.BOARD.get(env.BOARD.idFromName('main'));
    if (req.method === 'GET') return board.fetch(new Request(url, { headers: { 'x-player': req.headers.get('x-player') || '' } }));
    if (req.method !== 'POST') return json({ error: 'Not allowed.' }, 405);

    if (!(Number(req.headers.get('content-length')) <= MAX_BODY)) return json({ error: 'Run too long.' }, 413);
    const body = await req.arrayBuffer();
    if (body.byteLength > MAX_BODY) return json({ error: 'Run too long.' }, 413);
    const ip = req.headers.get('cf-connecting-ip') || '';
    let res = await board.fetch('https://board/begin', { method: 'POST', body, headers: { 'x-ip': ip } });
    const job = res.headers.get('x-job');
    for (let i = 0; res.status === 202 && i < MAX_SLICES; i++) {
      await res.body?.cancel();
      res = await board.fetch('https://board/advance', { method: 'POST', headers: { 'x-job': job } });
    }
    return res;
  },
};

export class Board extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, name TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS runs (player TEXT, level TEXT, time INTEGER, points INTEGER, PRIMARY KEY (player, level))');
    this.players = new Map();                   // read once per wake, then served from memory
    for (const { id, name } of this.sql.exec('SELECT id, name FROM players')) this.players.set(id, { id, name, runs: {} });
    for (const r of this.sql.exec('SELECT * FROM runs')) {
      const p = this.players.get(r.player);
      if (p) p.runs[r.level] = { time: r.time, points: r.points };
    }
    this.jobs = new Map(); this.seen = new Map(); this.minute = 0;
  }

  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === 'GET') {
      const q = readQuery(url), token = req.headers.get('x-player');
      if (!q) return json({ error: 'No such level.' }, 404);
      return json({ rows: topRows([...this.players.values()], q, token ? await playerId(token) : '') });
    }
    return url.pathname === '/begin' ? this.begin(req) : this.advance(req.headers.get('x-job'));
  }

  async begin(req) {
    const now = Date.now(), minute = Math.floor(now / 60000), ip = req.headers.get('x-ip');
    if (minute !== this.minute) { this.minute = minute; this.seen.clear(); }
    const n = (this.seen.get(ip) || 0) + 1;
    this.seen.set(ip, n);
    if (n > PER_MINUTE) return json({ error: 'Too many runs. Wait a minute.' }, 429);
    for (const [k, j] of this.jobs) if (now - j.at > 60000) this.jobs.delete(k);
    if (this.jobs.size >= 30) return json({ error: 'The leaderboard is busy. Try again shortly.' }, 503);
    let b;
    try { b = await req.json(); } catch { return json({ error: 'Not JSON.' }, 400); }
    const run = readRun(b);
    if (run.error) return json({ error: run.error }, 400);
    const job = crypto.randomUUID();
    this.jobs.set(job, { at: now, run, id: await playerId(run.player), replay: new Replay(run.level, run.rows, MAX_TICKS) });
    return new Response(null, { status: 202, headers: { 'x-job': job } });
  }

  advance(key) {
    const job = this.jobs.get(key);
    if (!job) return json({ error: 'The leaderboard restarted. Post the run again.' }, 503);
    const result = job.replay.advance(SLICE);
    if (result === undefined) return new Response(null, { status: 202 });
    this.jobs.delete(key);
    if (!result) return json({ error: 'This run does not finish the level.' }, 422);
    const { run: { level, name }, id } = job, p = this.players.get(id) || { id, runs: {} }, best = mergeBest(p.runs[level.id], result);
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('INSERT OR REPLACE INTO players VALUES (?, ?)', id, name);
      this.sql.exec('INSERT OR REPLACE INTO runs VALUES (?, ?, ?, ?)', id, level.id, best.time, best.points);
    });
    p.name = name; p.runs[level.id] = best;
    this.players.set(id, p);
    return json({ result });
  }
}
