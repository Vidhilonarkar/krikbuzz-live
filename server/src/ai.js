import { pool } from './db/pool.js';
import { emit, viewers } from './ws.js';

export async function llm(system, user) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'openai/gpt-oss-20b', reasoning_effort: 'low', max_completion_tokens: 1500,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Groq ${res.status}`);
  return (await res.json()).choices[0].message.content.trim();
}

const event = r => r.is_wicket ? 'wicket' : r.extra_type ? 'wide' : `${r.runs} runs`;
const template = r => r.is_wicket ? `OUT! ${r.bowler} removes ${r.batter}.`
  : r.extra_type ? `Wide from ${r.bowler}.`
  : r.runs === 6 ? `SIX! ${r.batter} launches it.`
  : r.runs === 4 ? `FOUR! Lovely shot by ${r.batter}.`
  : r.runs ? `${r.batter} picks up ${r.runs}.` : `Dot ball from ${r.bowler}.`;

async function save(seq, text) {
  await pool.query(`update balls set commentary=$1 where match_id='demo' and seq=$2`, [text, seq]);
  emit('demo', { type: 'commentary', seq, text });
}

let pending = [], calls = 0, day = '';
export function addCommentary(row) {
  save(row.seq, template(row)).catch(e => console.error(e.message));
  pending = [...pending, row].slice(-10);
}

setInterval(async () => {
  const today = new Date().toDateString();
  if (today !== day) { day = today; calls = 0; }
  if (!pending.length || !viewers() || calls >= 60) return;
  const batch = pending; pending = []; calls++;
  try {
    const out = await llm(
      'Write one short cricket commentary line per ball, using only the data given. Never use digits. A four reaches the boundary rope; only a six clears it. Output exactly one line per ball as seq|text.',
      batch.map(r => `${r.seq}|batter ${r.batter}, bowler ${r.bowler}, ${event(r)}`).join('\n'));
    for (const line of out.split('\n')) {
      const [seq, text] = line.split('|');
      if (batch.some(r => r.seq === Number(seq)) && text && !/\d/.test(text))
        await save(Number(seq), text.trim());
    }
  } catch (e) { console.error(e.message); }
}, 30000);

const inning = `match_id='demo' and innings=(select max(innings) from balls where match_id='demo')`;
const one = async sql => (await pool.query(sql)).rows[0];
const answers = {
  top_scorer: async () => {
    const r = await one(`select batter, sum(runs)::int n from balls where ${inning} group by batter order by n desc limit 1`);
    return `${r.batter} is the top scorer this innings with ${r.n} runs.`;
  },
  top_bowler: async () => {
    const r = await one(`select bowler, count(*)::int n from balls where ${inning} and is_wicket group by bowler order by n desc limit 1`);
    return r ? `${r.bowler} has the most wickets this innings: ${r.n}.` : 'No wickets yet this innings.';
  },
  score: async () => {
    const { score: s } = await one(`select score from balls where match_id='demo' order by seq desc limit 1`);
    return `Score: ${s.runs}/${s.wickets} in ${s.overs} overs, run rate ${s.runRate}.`;
  },
  sixes: async () => `${(await one(`select count(*)::int n from balls where ${inning} and runs=6`)).n} sixes this innings.`,
  fours: async () => `${(await one(`select count(*)::int n from balls where ${inning} and runs=4`)).n} fours this innings.`,
};

export async function ask(question) {
  let intent = 'unknown';
  try {
    intent = await llm(
      `Classify the question about the current cricket innings. Reply with one word only: ${Object.keys(answers).join(', ')}, or unknown. score means the team score or run rate. Use unknown for predictions, individual player figures, other innings or anything else.`,
      question);
  } catch {
    if (/top scorer|most runs/i.test(question)) intent = 'top_scorer';
    else if (/most wickets|top bowler/i.test(question)) intent = 'top_bowler';
    else if (/^what('s| is) the score\??$/i.test(question)) intent = 'score';
  }
  return Object.hasOwn(answers, intent) ? answers[intent]()
    : "I can't answer that from the match data.";
}
