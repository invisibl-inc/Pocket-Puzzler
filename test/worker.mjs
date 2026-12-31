// Runs the Cloudflare version in Cloudflare's own local runtime: npm run test:worker
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LEVELS } from '../public/js/levels.js';
import { play } from './bot.js';
import { ROUTES } from './routes.js';

const PORT = 8799, base = `http://127.0.0.1:${PORT}`;
const dir = await mkdtemp(join(tmpdir(), 'pp-cf-'));
async function up() {
  const p = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--port', PORT, '--persist-to', dir, '--show-interactive-dev-session=false'], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  let out = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  for (let i = 0; i < 120; i++) {
    if (p.exitCode !== null) break;
    try { if ((await fetch(base + '/api/health')).ok) return { stop: () => new Promise(r => { p.on('exit', r); p.kill('SIGTERM'); }) }; } catch { /* not yet */ }
    await new Promise(r => setTimeout(r, 250));
  }
  p.kill('SIGKILL'); throw new Error('wrangler dev did not start:\n' + out);
}
const player = 'ab'.repeat(16);
const post = b => fetch(base + '/api/scores', { method: 'POST', body: JSON.stringify(b) });
const top = (level, mode) => fetch(`${base}/api/scores?level=${level}&mode=${mode}`, { headers: { 'x-player': player } }).then(r => r.json());

test('Cloudflare worker', async t => {
  let w = await up();
  try {
    await t.test('serves the game', async () => {
      const r = await fetch(base + '/');
      assert.match(await r.text(), /Pocket Puzzler/);
      assert.equal((await fetch(base + '/js/core.js')).status, 200);
      assert.equal((await fetch(base + '/worker/index.js')).status, 404);
    });
    let total = 0;
    for (const l of LEVELS) await t.test(`accepts a real run of ${l.name}`, async () => {
      const { sim, rows } = play(l, ROUTES[l.id]);
      const r = await post({ level: l.id, name: 'Bot', rows, player });
      assert.deepEqual((await r.json()).result, sim.result());
      total += sim.score;
      assert.deepEqual((await top(l.id, 'time')).rows, [{ name: 'Bot', value: sim.result().time, me: true, rank: 1 }]);
    });
    await t.test('refuses forged and broken runs', async () => {
      const { rows } = play(LEVELS[0], ROUTES[LEVELS[0].id]);
      assert.equal((await post({ level: LEVELS[0].id, name: 'x', rows: rows.slice(0, 50), player })).status, 422);
      assert.equal((await post({ level: LEVELS[1].id, name: 'x', rows, player })).status, 422);
      assert.equal((await post({ level: LEVELS[0].id, name: 'x', rows: [[1e12, 0, 127, 0, 0, 0]], player })).status, 422);
      assert.match((await (await post({ level: LEVELS[0].id, name: 'f u c k', rows, player })).json()).error, /name/);
      assert.equal((await post({ level: 'nope', name: 'x', rows, player })).status, 400);
      assert.equal((await post('x'.repeat(2.1e6))).status, 413);
    });
    await t.test('keeps scores across a restart', async () => {
      await w.stop(); w = await up();
      assert.deepEqual((await top('all', 'points')).rows, [{ name: 'Bot', value: total, me: true, rank: 1 }]);
    });
    await t.test('limits how fast one visitor can post', async () => {
      const codes = [];
      for (let i = 0; i < 45; i++) codes.push((await post({})).status);   // 45 spans at most two minutes' allowance
      assert.ok(codes.includes(400) && codes.includes(429), codes.join());
    });
  } finally { await w.stop(); }
});
