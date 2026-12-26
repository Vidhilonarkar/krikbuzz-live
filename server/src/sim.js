import { pool } from './db/pool.js';
import { broadcast } from './ws.js';

const teams = [
  ['Arjun','Kabir','Rohan','Dev','Ishan','Neel','Vivaan','Aarav','Yash','Om','Raj'],
  ['Sahil','Manav','Kunal','Tej','Aditya','Ravi','Nikhil','Varun','Harsh','Jai','Amit'],
];
const fresh = innings => ({ innings, runs: 0, wickets: 0, legal: 0, striker: 0, non: 1, next: 2 });
let state = fresh(1), seq = 0, queue = Promise.resolve();

function apply(s, b) {
  const n = { ...s };
  const swap = () => ([n.striker, n.non] = [n.non, n.striker]);
  n.runs += b.runs + b.extra_runs;
  if (b.is_wicket) { n.wickets++; n.striker = n.next++; }
  else if (b.runs % 2) swap();
  if (!b.extra_type && ++n.legal % 6 === 0) swap();
  return n;
}

export const scoreOf = (s = state) => ({
  innings: s.innings, runs: s.runs, wickets: s.wickets,
  overs: `${Math.floor(s.legal / 6)}.${s.legal % 6}`,
  runRate: s.legal ? +(s.runs * 6 / s.legal).toFixed(2) : 0,
});

async function bowlOne() {
  let s = state;
  if (s.legal >= 120 || s.wickets >= 10) s = fresh(s.innings + 1);
  const bat = teams[(s.innings - 1) % 2], field = teams[s.innings % 2];
  const r = Math.random();
  const b = { runs: 0, extra_runs: 0, extra_type: null, is_wicket: false };
  if (r < 0.04) Object.assign(b, { extra_type: 'wide', extra_runs: 1 });
  else if (r < 0.09) b.is_wicket = true;
  else b.runs = [0, 0, 0, 1, 1, 1, 2, 4, 6][Math.floor(Math.random() * 9)];
  const next = apply(s, b);
  const { rows } = await pool.query(
    `insert into balls(match_id,seq,innings,over_no,ball_no,batter,bowler,runs,extra_type,extra_runs,is_wicket,score)
     values('demo',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *`,
    [seq + 1, s.innings, Math.floor(s.legal / 6) + 1, (s.legal % 6) + 1,
     bat[s.striker], field[10 - (Math.floor(s.legal / 6) % 5)],
     b.runs, b.extra_type, b.extra_runs, b.is_wicket, scoreOf(next)]);
  state = next;
  seq++;
  broadcast('demo', rows[0]);
  return rows[0];
}

export const bowl = () => {
  const result = queue.then(bowlOne);
  queue = result.catch(() => {});
  return result;
};

export async function startSim() {
  await pool.query('alter table balls add column if not exists score jsonb');
  const { rows } = await pool.query(
    `select * from balls where match_id='demo' and innings=
     (select max(innings) from balls where match_id='demo') order by seq`);
  if (rows.length) {
    state = rows.reduce(apply, fresh(rows[0].innings));
    seq = rows.at(-1).seq;
  }
  const loop = async () => {
    await bowl().catch(e => console.error(e.message));
    setTimeout(loop, 2500);
  };
  loop();
}