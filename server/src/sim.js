import { pool } from './db/pool.js';
import { broadcast } from './ws.js';

const teams = [
  ['Arjun','Kabir','Rohan','Dev','Ishan','Neel','Vivaan','Aarav','Yash','Om','Raj'],
  ['Sahil','Manav','Kunal','Tej','Aditya','Ravi','Nikhil','Varun','Harsh','Jai','Amit'],
];
const fresh = innings => ({ innings, runs: 0, wickets: 0, legal: 0, striker: 0, non: 1, next: 2 });
let state = fresh(1), seq = 0, queue = Promise.resolve();
let lastOver = 0;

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

export const openOver = () =>
  state.legal >= 120 || state.wickets >= 10
    ? { innings: state.innings + 1, over: 1 }
    : { innings: state.innings, over: lastOver + 1 };

export const locked = fn => {
  const result = queue.then(fn);
  queue = result.catch(() => {});
  return result;
};

async function scoreOver(innings, over) {
  await pool.query(
    `with t as (select sum(runs+extra_runs) as r from balls
       where match_id='demo' and innings=$1 and over_no=$2)
     update predictions set points = case abs(
       array_position(array['0-5','6-10','11+'], bucket)
       - (select case when r<=5 then 1 when r<=10 then 2 else 3 end from t))
       when 0 then 10 when 1 then 3 else 0 end
     where match_id='demo' and innings=$1 and over_no=$2 and points is null`,
    [innings, over]);
}

async function