import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LEVELS } from '../public/js/levels.js';
import { Sim, replay, maxPoints, isin, frame, dot, turn, cross } from '../public/js/core.js';
import { rank, mergeBest, cleanName } from '../public/js/boards.js';
import { makeServer } from '../server.js';
import { topRows } from '../lib/scores.js';
import { nameAllowed } from '../lib/names.js';
import { play } from './bot.js';
import { ROUTES, ECHOES } from './routes.js';

for (const l of LEVELS) {
  test(`${l.name}: can be finished without a fall, inside par`, () => {
    const { sim } = play(l, ROUTES[l.id]);
    assert.ok(sim.done);
    assert.equal(sim.falls, 0);
    assert.ok(sim.time < l.par, `${sim.time}`);
    assert.ok(sim.score <= maxPoints(l));
  });
  test(`${l.name}: a recorded run replays to the same result`, () => {
    const { sim, rows } = play(l, ROUTES[l.id]);
    assert.deepEqual(replay(l, JSON.parse(JSON.stringify(rows))), sim.result());
  });
  test(`${l.name}: every hidden bird can be reached`, () => {
    ECHOES[l.id].forEach((route, i) => {
      const { sim } = play(l, route);
      assert.ok(sim.echoes[i], `echo ${i}, ended at ${sim.p}`);
    });
  });
}
test('looking around before setting off does not change the run', () => {
  const l = LEVELS[0], { sim, rows } = play(l, ROUTES[l.id]), live = new Sim(l);
  for (let i = 0; i < 200; i++) live.step({ x: 0, y: 0, yaw: i * 50, pitch: i, btn: 0 });
  let yaw = 0;
  for (const [n, x, y, d, pitch, btn] of rows) for (let i = 0; i < n; i++) { yaw += d; live.step({ x, y, yaw, pitch, btn }); }
  assert.deepEqual(live.result(), sim.result());
  assert.deepEqual(live.p, sim.p);
});
test('own sine matches Math.sin', () => {
  for (let i = -70000; i < 70000; i += 371) assert.ok(Math.abs(isin(i) - Math.sin(i / 65536 * 2 * Math.PI)) < 1e-6);
});
test('turning gravity keeps the frame square', () => {
  const F = frame([0, 0, 0], [0, 1, 0], [0, 0, -1]), rot = turn([0, 1, 0], [0, 0, 1]);
  assert.deepEqual(rot([0, 1, 0]), [0, 0, 1]);
  assert.equal(dot(rot(F.fwd), rot(F.up)), 0);
  assert.deepEqual(cross(rot(F.fwd), rot(F.up)).map(v => v + 0), rot(F.right));
});
test('bests keep the fastest time and the most points separately', () => {
  assert.deepEqual(mergeBest({ time: 10, points: 5 }, { time: 12, points: 9 }), { time: 10, points: 9 });
  const p = [{ name: 'a', runs: { lattice: { time: 9, points: 1 } } }, { name: 'b', runs: { lattice: { time: 5, points: 0 } } }];
  assert.deepEqual(rank(p, 'lattice', 'time').map(r => r.name), ['b', 'a']);
  assert.deepEqual(rank(p, 'lattice', 'points').map(r => r.name), ['a']);
  assert.equal(cleanName('  a\u202e\n b  '), 'a b');
});
test('name filter: lets ordinary names through', () => {
  for (const n of ['Tessel', 'Eric', 'Hancock', 'Cockburn', 'Yoshitaka', 'Toshitsugu', 'Dick Van Dyken', 'Scunthorpe FC', 'Cassandra', 'Bass Player', 'Mash It', 'Push it!',
    'Cumming', 'Titus', 'Analiese', 'Grape', 'Drapes', 'Essex', 'Sussex', 'Matsushita', 'Class 455', 'Player 1', '455', 'Raccoon', 'Peacock', 'Shiitake', 'Assassin',
    'Penistone', 'Wassily', 'José', 'Müller', '山田太郎', 'Иван', 'Kung Fu Kid', '★ Ace ★', 'As', 'A S Byatt', 'Fukuda', 'Fukushima'])
    assert.ok(nameAllowed(n), n);
});
test('name filter: catches rude names and the usual disguises', () => {
  for (const n of ['fuck', 'FUCK you', 'fuuuuck', 'f u c k', 'f.u.c.k', 'fu ck', 'f*ck', 'f#ck', 'fück', 'sh1t', '$hit', 's h i t', 'Sh!t', 'shit123', 'SHIIIT',
    'a55', '@ss', 'big ass', 'asses', 'b1tch', 'B!tch', 'сunt', 'n1gg3r', 'faggots', 'hitler88', 'c0ck', 'sh\u200bit', 'ｆｕｃｋ', 's1ut', 'xXpussyXx', 'fuk'])
    assert.ok(!nameAllowed(cleanName(n)), n);
});
test('server: accepts real runs, refuses forged ones, never leaks tokens', async t => {
  const dataDir = await mkdtemp(join(tmpdir(), 'pp-'));
  const s = await makeServer({ dataDir }); await new Promise(r => s.listen(0, r)); t.after(() => s.close());
  const base = `http://localhost:${s.address().port}`, player = 'ab'.repeat(16);
  const post = b => fetch(base + '/api/scores', { method: 'POST', body: JSON.stringify(b) });
  const { sim, rows } = play(LEVELS[0], ROUTES[LEVELS[0].id]);
  const ok = await post({ level: LEVELS[0].id, name: 'Bot', rows, player, points: 999999 });
  assert.deepEqual((await ok.json()).result, sim.result());
  assert.equal((await post({ level: LEVELS[0].id, name: 'Cheat', rows: rows.slice(0, 50), player })).status, 422);
  assert.equal((await post({ level: LEVELS[1].id, name: 'Cheat', rows, player })).status, 422);
  assert.equal((await post({ level: 'nope', name: 'x', rows, player })).status, 400);
  const rude = await post({ level: LEVELS[0].id, name: 'Sh1t', rows, player });
  assert.equal(rude.status, 400); assert.match((await rude.json()).error, /name/);
  const r = await (await fetch(`${base}/api/scores?level=${LEVELS[0].id}&mode=time`, { headers: { 'x-player': player } })).json();
  assert.deepEqual(r.rows, [{ name: 'Bot', value: sim.result().time, me: true, rank: 1 }]);
  assert.ok(!(await readFile(join(dataDir, 'scores.json'), 'utf8')).includes(player));
  assert.equal((await fetch(base + '/..%2fserver.js')).status, 404);
  assert.equal((await fetch(base + '/')).status, 200);
});
test('server: the rate limit follows the visitor, and scores survive a restart', async t => {
  const dataDir = await mkdtemp(join(tmpdir(), 'pp-')), l = LEVELS[0], { rows } = play(l, ROUTES[l.id]);
  const s = await makeServer({ dataDir, ipHeader: 'CF-Connecting-IP' }); await new Promise(r => s.listen(0, r)); t.after(() => s.close());
  const post = (ip, b) => fetch(`http://localhost:${s.address().port}/api/scores`, { method: 'POST', headers: { 'cf-connecting-ip': ip }, body: JSON.stringify(b) });
  for (let i = 0; i < 20; i++) assert.equal((await post('1.1.1.1', {})).status, 400);
  assert.equal((await post('1.1.1.1', {})).status, 429);
  assert.equal((await post('2.2.2.2', { level: l.id, name: 'Bot', rows, player: 'cd'.repeat(16) })).status, 200);
  const again = await makeServer({ dataDir }); await new Promise(r => again.listen(0, r)); t.after(() => again.close());
  const r = await (await fetch(`http://localhost:${again.address().port}/api/scores?level=${l.id}&mode=points`)).json();
  assert.equal(r.rows[0].name, 'Bot');
});
test('names already on the board are masked if the filter now blocks them', () => {
  const run = { lattice: { time: 5, points: 5 } };
  const rows = topRows([{ id: 'a', name: 'Sh1t', runs: run }, { id: 'b', name: 'Ada', runs: run }], { level: 'lattice', mode: 'time' }, 'b');
  assert.deepEqual(rows.map(r => r.name), ['Anonymous', 'Ada']);
});
