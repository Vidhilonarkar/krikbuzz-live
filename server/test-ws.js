import WebSocket from 'ws';
const ws = new WebSocket('ws://localhost:3000/ws?matchId=demo&since=0');
ws.on('message', m => {
  const b = JSON.parse(m);
  console.log(b.seq, b.score.overs, `${b.score.runs}/${b.score.wickets}`);
});