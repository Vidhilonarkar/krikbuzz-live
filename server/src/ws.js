import { WebSocketServer } from 'ws';
import { pool } from './db/pool.js';

const clients = new Set();
export const toMessage = row => ({ type: 'ball', ...row });

function send(ws, row) {
  if (row.seq <= ws.last) return;
  if (ws.bufferedAmount > 1e6) return ws.terminate();
  ws.last = row.seq;
  ws.send(JSON.stringify(toMessage(row)));
}

export function broadcast(matchId, row) {
  for (const ws of clients)
    if (ws.matchId === matchId) ws.buffer ? ws.buffer.push(row) : send(ws, row);
}

export function attachWs(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', async (ws, req) => {
    const q = new URL(req.url, 'http://x').searchParams;
    Object.assign(ws, { matchId: q.get('matchId'), last: Number(q.get('since')) || 0, buffer: [], alive: true });
    ws.on('pong', () => (ws.alive = true));
    ws.on('error', () => ws.terminate());
    ws.on('close', () => clients.delete(ws));
    clients.add(ws);
    try {
      const { rows } = await pool.query(
        'select * from balls where match_id=$1 and seq>$2 order by seq', [ws.matchId, ws.last]);
      rows.forEach(r => send(ws, r));
      ws.buffer.forEach(r => send(ws, r));
      ws.buffer = null;
    } catch { ws.close(1011); }
  });
  setInterval(() => {
    for (const ws of clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
  }, 30000);
}
export const viewers = () => clients.size;
export function emit(matchId, data) {
  for (const ws of clients)
    if (ws.matchId === matchId && ws.readyState === 1) ws.send(JSON.stringify(data));
}