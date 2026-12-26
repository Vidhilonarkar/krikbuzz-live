import test from 'node:test';
import assert from 'node:assert';
import { apply, scoreOf } from './src/sim.js';

const start = { innings: 1, runs: 0, wickets: 0, legal: 0, striker: 0, non: 1, next: 2 };
const base = 'https://krikbuzz-live-q64m.onrender.com/api';

test('wide adds a run but not a ball', () => {
  const s = apply(start, { runs: 0, extra_runs: 1, extra_type: 'wide', is_wicket: false });
  assert.equal(scoreOf(s).overs, '0.0');
  assert.equal(s.runs, 1);
});

test('wicket is counted', () => {
  const s = apply(start, { runs: 0, extra_runs: 0, extra_type: null, is_wicket: true });
  assert.equal(s.wickets, 1);
});

test('health contract', async () => {
  const res = await fetch(`${base}/health`);
  assert.deepEqual(await res.json(), { status: 'ok' });
});

test('balls after since are in order', async () => {
  const { balls } = await (await fetch(`${base}/matches/demo/balls?since=5`)).json();
  assert.ok(balls.every((b, i) => b.seq > (i ? balls[i - 1].seq : 5)));
});

test('simulate needs login', async () => {
  const res = await fetch(`${base}/matches/demo/simulate`, { method: 'POST' });
  assert.equal(res.status, 401);
});