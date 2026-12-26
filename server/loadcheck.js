import WebSocket from 'ws';

const host = 'krikbuzz-live-q64m.onrender.com';
const { matches } = await (await fetch(`https://${host}/api/matches`)).json();
const since = matches.find(m => m.id === 'demo').lastSeq;
const seen = new Map();

const clients = Array.from({ length: 50 }, () => {
  const ws = new WebSocket(`wss://${host}/ws?matchId=demo&since=${since}`);
  ws.on('error', e => console.log(e.message));
  ws.on('message', m => {
    const d = JSON.parse(m);
    if (d.type !== 'ball') return;
    if (!seen.has(d.seq)) seen.set(d.seq, []);
    seen.get(d.seq).push(Date.now());
  });
  return ws;
});

setTimeout(() => {
  clients.forEach(c => c.close());
  const balls = [...seen.values()].slice(0, -1);
  const missed = balls.filter(t => t.length < 50).length;
  const spread = Math.max(...balls.map(t => Math.max(...t) - Math.min(...t)));
  console.log({ balls: balls.length, ballsNotReachingAll: missed, worstSpreadMs: spread });
}, 40000);