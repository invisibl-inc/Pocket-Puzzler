// Static files plus the published leaderboard. No dependencies.
// A run is accepted only if its recorded inputs, replayed here, really finish the level;
// the time and points stored are the ones this replay produces, never the client's.
import { createServer } from 'node:http';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, normalize, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { replay } from './public/js/core.js';
import { levelById } from './public/js/levels.js';
import { rank, mergeBest, cleanName } from './public/js/boards.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml' };
const MAX_BODY = 3e6, MAX_TICKS = 60 * 60 * 15, PER_MINUTE = 20;

export async function makeServer({ dataDir = process.env.DATA_DIR || 'data', ipHeader = process.env.CLIENT_IP_HEADER } = {}) {
  const file = join(dataDir, 'scores.json');
  await mkdir(dataDir, { recursive: true });
  let players = {};
  try { players = JSON.parse(await readFile(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  let saving = Promise.resolve();
  const save = () => (saving = saving.catch(() => {}).then(async () => {
    await writeFile(file + '.tmp', JSON.stringify(players)); await rename(file + '.tmp', file);
  }));
  const hash = t => createHash('sha256').update(t).digest('hex').slice(0, 24);
  const seen = new Map();
  setInterval(() => seen.clear(), 60000).unref();

  const send = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
  const body = req => new Promise((ok, no) => {
    let n = 0; const parts = [];
    req.on('data', c => { n += c.length; if (n > MAX_BODY) { no(new Error('Run too long.')); req.pause(); } else parts.push(c); });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts))); } catch { no(new Error('Not JSON.')); } });
    req.on('error', no);
  });

  async function post(req, res) {
    const ip = (ipHeader && req.headers[ipHeader.toLowerCase()]) || req.socket.remoteAddress, n = (seen.get(ip) || 0) + 1;
    seen.set(ip, n);
    if (n > PER_MINUTE) return send(res, 429, { error: 'Too many runs. Wait a minute.' });
    let b;
    try { b = await body(req); } catch (e) { return send(res, 400, { error: e.message }); }
    const level = levelById(b?.level), name = cleanName(b?.name);
    if (!level || !name || !/^[0-9a-f]{32}$/.test(b.player) || !Array.isArray(b.rows)) return send(res, 400, { error: 'Bad run.' });
    const result = replay(level, b.rows, MAX_TICKS);
    if (!result) return send(res, 422, { error: 'This run does not finish the level.' });
    const id = hash(b.player), p = players[id] || { runs: {} };
    p.name = name; p.runs[level.id] = mergeBest(p.runs[level.id], result);
    players[id] = p;
    await save();
    send(res, 200, { result });
  }

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      if (url.pathname === '/api/health') return send(res, 200, { game: 'pocket-puzzler' });
      if (url.pathname === '/api/scores') {
        if (req.method === 'POST') return await post(req, res);
        const level = url.searchParams.get('level'), mode = url.searchParams.get('mode') === 'points' ? 'points' : 'time';
        if (level !== 'all' && !levelById(level)) return send(res, 404, { error: 'No such level.' });
        const me = req.headers['x-player'] ? hash(String(req.headers['x-player'])) : '';
        const all = rank(Object.entries(players).map(([id, p]) => ({ ...p, me: id === me })), level, mode);
        return send(res, 200, { rows: all.filter(r => r.rank <= 100 || r.me) });
      }
      const path = normalize(join(ROOT, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)));
      if (!path.startsWith(ROOT + sep)) return send(res, 404, { error: 'Not found.' });
      const data = await readFile(path);
      res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
      res.end(data);
    } catch (e) {
      if (res.headersSent) return res.end();
      const missing = ['ENOENT', 'EISDIR'].includes(e.code) || e instanceof URIError;
      if (!missing) console.error(e);
      send(res, missing ? 404 : 500, { error: missing ? 'Not found.' : 'Server error.' });
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 8080;
  const server = await makeServer();
  server.listen(port, '0.0.0.0', () => console.log(`Pocket Puzzler on http://localhost:${port}`));
  // A redeploy sends SIGTERM: finish requests in flight, so no accepted run is lost, then go.
  process.on('SIGTERM', () => { server.close(() => process.exit(0)); server.closeIdleConnections(); setTimeout(() => process.exit(0), 10000).unref(); });
}
