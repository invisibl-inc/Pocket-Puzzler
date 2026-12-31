// Leaderboard rules shared by server.js (Node) and worker/index.js (Cloudflare).
import { levelById } from '../public/js/levels.js';
import { rank, cleanName } from '../public/js/boards.js';
import { nameAllowed } from './names.js';

export const MAX_BODY = 2e6, MAX_TICKS = 60 * 60 * 15, PER_MINUTE = 20;

/** Players are stored under a hash, so the file or database never holds anyone's token. */
export async function playerId(token) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}
export const BAD_NAME = 'That name can’t go on the board. Try another.';
/** The run, or { error }. */
export function readRun(b) {
  const level = levelById(b?.level), name = cleanName(b?.name);
  if (!level || !name || !/^[0-9a-f]{32}$/.test(b.player) || !Array.isArray(b.rows)) return { error: 'Bad run.' };
  if (!nameAllowed(name)) return { error: BAD_NAME };
  return { level, name, player: b.player, rows: b.rows };
}
export function readQuery(url) {
  const level = url.searchParams.get('level');
  if (level !== 'all' && !levelById(level)) return null;
  return { level, mode: url.searchParams.get('mode') === 'points' ? 'points' : 'time' };
}
export const topRows = (players, { level, mode }, me) =>
  rank(players.map(p => ({ ...p, me: p.id === me })), level, mode).filter(r => r.rank <= 100 || r.me)
  .map(r => (nameAllowed(r.name) ? r : { ...r, name: 'Anonymous' }));   // posted before the filter knew the word
