import { useEffect, useState } from 'react';

async function api(path, body) {
  const token = localStorage.getItem('token');
  const res = await fetch('/api' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith('/auth')) { localStorage.clear(); location.reload(); }
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

const label = b => b.is_wicket ? 'W' : b.extra_type ? 'Wd' : b.runs;
const tone = b => b.is_wicket ? 'w' : b.runs === 6 ? 'six' : b.runs === 4 ? 'four' : '';
const Ball = ({ b }) => <span className={`ball ${tone(b)}`}>{label(b)}</span>;

function useFeed() {
  const [balls, setBalls] = useState([]);
  const [chat, setChat] = useState([]);
  const [online, setOnline] = useState(false);
  useEffect(() => {
    let ws, timer, last = 0, wait = 1000, stopped = false;
    const addChat = list => setChat(c =>
      [...new Map([...c, ...list].map(m => [m.id, m])).values()].sort((a, b) => a.id - b.id).slice(-50));
    function connect() {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      ws = new WebSocket(`${proto}://${location.host}/ws?matchId=demo&since=${last}`);
      ws.onopen = () => {
        setOnline(true); wait = 1000;
        api('/matches/demo/chat').then(d => addChat(d.messages)).catch(() => {});
      };
      ws.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.type === 'ball' && m.seq > last) { last = m.seq; setBalls(b => [...b, m].slice(-120)); }
        if (m.type === 'commentary') setBalls(b => b.map(x => x.seq === m.seq ? { ...x, commentary: m.text } : x));
        if (m.type === 'chat') addChat([m]);
      };
      ws.onclose = () => {
        if (stopped) return;
        setOnline(false);
        timer = setTimeout(connect, wait + Math.random() * 500);
        wait = Math.min(wait * 2, 8000);
      };
    }
    api('/matches')
      .then(d => { last = Math.max(0, (d.matches.find(m => m.id === 'demo')?.lastSeq || 0) - 120); })
      .catch(() => {})
      .finally(() => !stopped && connect());
    return () => { stopped = true; clearTimeout(timer); ws?.close(); };
  }, []);
  return { balls, chat, online };
}

function Auth({ onDone }) {
  const [signup, setSignup] = useState(false);
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const submit = async e => {
    e.preventDefault(); setError('');
    try {
      const d = await api(`/auth/${signup ? 'signup' : 'login'}`, f);
      localStorage.setItem('token', d.token);
      localStorage.setItem('user', JSON.stringify(d.user));
      onDone(d.user);
    } catch (err) { setError(err.message); }
  };
  const input = (key, type) => (
    <input aria-label={key} placeholder={key} type={type} value={f[key]} required
      onChange={e => setF({ ...f, [key]: e.target.value })} />
  );
  return (
    <form className="card" onSubmit={submit}>
      <h2>{signup ? 'Create account' : 'Log in to join'}</h2>
      {signup && input('name', 'text')}
      {input('email', 'email')}
      {input('password', 'password')}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary">{signup ? 'Sign up' : 'Log in'}</button>
      <button type="button" className="link" onClick={() => setSignup(!signup)}>
        {signup ? 'Have an account? Log in' : 'New here? Sign up'}
      </button>
    </form>
  );
}

function Predict({ seq }) {
  const [open, setOpen] = useState(null);
  const [board, setBoard] = useState(null);
  const [note, setNote] = useState('');
  useEffect(() => {
    api('/matches/demo/open').then(setOpen).catch(e => setNote(e.message));
    api('/matches/demo/leaderboard').then(d => setBoard(d.leaderboard)).catch(e => setNote(e.message));
  }, [seq]);
  const pick = async bucket => {
    try {
      await api('/matches/demo/predictions', { ...open, bucket });
      setNote(`Locked in ${bucket} for over ${open.over}`);
    } catch (e) { setNote(e.message); }
  };
  return (
    <>
      <div className="card">
        <h2>{open ? `Runs in over ${open.over}?` : 'Loading…'}</h2>
        <div className="row">
          {['0-5', '6-10', '11+'].map(b => <button key={b} className="pick" disabled={!open} onClick={() => pick(b)}>{b}</button>)}
        </div>
        <p role="status">{note}</p>
      </div>
      <div className="card">
        <h2>Leaderboard</h2>
        {!board ? <p>Loading…</p> : !board.length ? <p>No predictions yet. Be the first!</p> :
          <ol>{board.map(p => <li key={p.userId}>{p.name}<b>{p.points}</b></li>)}</ol>}
      </div>
    </>
  );
}

function Chat({ chat }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const send = async e => {
    e.preventDefault(); setError('');
    try { await api('/matches/demo/chat', { text }); setText(''); }
    catch (err) { setError(err.message); }
  };
  return (
    <div className="card">
      <h2>Fan chat</h2>
      <div className="messages" aria-live="polite">
        {!chat.length && <p>Say hello 👋</p>}
        {[...chat].reverse().map(m => <p key={m.id}><b>{m.name}</b> {m.text}</p>)}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <form className="row" onSubmit={send}>
        <input aria-label="Message" placeholder="Message" maxLength={200} value={text} onChange={e => setText(e.target.value)} required />
        <button className="primary">Send</button>
      </form>
    </div>
  );
}

function Ask() {
  const [q, setQ] = useState('');
  const [answer, setAnswer] = useState('');
  const ask = async question => {
    setQ(question); setAnswer('Thinking…');
    try { setAnswer((await api('/matches/demo/ask', { question })).answer); }
    catch (e) { setAnswer(e.message); }
  };
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const listen = () => {
    const r = new Speech();
    r.lang = 'en-IN';
    r.onresult = e => ask(e.results[0][0].transcript);
    r.onerror = () => setAnswer('Could not hear you. Please type instead.');
    r.start();
  };
  return (
    <div className="card">
      <h2>Ask the match</h2>
      {['Who is the top scorer?', 'What is the score?', 'How many sixes?'].map(s =>
        <button key={s} className="chip" onClick={() => ask(s)}>{s}</button>)}
      <form className="row" onSubmit={e => { e.preventDefault(); ask(q); }}>
        <input aria-label="Question" placeholder="Ask anything" maxLength={200} value={q} onChange={e => setQ(e.target.value)} required />
        {Speech && <button type="button" onClick={listen} aria-label="Ask by voice">🎤</button>}
        <button className="primary">Ask</button>
      </form>
      <p role="status" className="answer">{answer}</p>
    </div>
  );
}

export default function App() {
  const { balls, chat, online } = useFeed();
  const [tab, setTab] = useState('Live');
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || 'null'));
  const now = balls.at(-1);
  const innings = balls.filter(b => b.innings === now?.innings);
  const thisOver = innings.filter(b => b.over_no === now?.over_no);
  const overs = innings.reduce((o, b) => ({ ...o, [b.over_no]: (o[b.over_no] || 0) + b.runs + b.extra_runs }), {});
  const logout = () => { localStorage.clear(); setUser(null); };
  return (
    <main>
      <header>
        <strong>Krik<em>buzz</em></strong>
        {user && <button className="link" onClick={logout}>Log out</button>}
      </header>
      {!online && <p className="banner" role="status">Connecting… catching up</p>}
      <section className="hero">
        <span className="live">● LIVE</span>
        <p>Mumbai Mavericks vs Delhi Dynamos</p>
        {now ? <>
          <h1 aria-live="polite">{now.score.runs}/{now.score.wickets}</h1>
          <p>Innings {now.score.innings} · {now.score.overs} overs · RR {now.score.runRate}</p>
          <div>{thisOver.map(b => <Ball key={b.seq} b={b} />)}</div>
        </> : <p>Loading match…</p>}
      </section>
      {now && tone(now) && <div key={now.seq} className={`flash ${tone(now)}`}>
        {now.is_wicket ? 'WICKET!' : now.runs === 6 ? 'SIX!' : 'FOUR!'}</div>}
      {tab === 'Live' ? <>
        <div className="card chart" aria-label="Runs per over">
          {Object.entries(overs).slice(-12).map(([o, r]) =>
            <div key={o} title={`Over ${o}: ${r} runs`}><i style={{ height: r * 4 }} /><small>{o}</small></div>)}
        </div>
        <ul className="feed">
          {!balls.length && <li>Waiting for the first ball…</li>}
          {[...balls].reverse().slice(0, 30).map(b => <li key={b.seq}>
            <Ball b={b} />
            <div><small>{b.over_no - 1}.{b.ball_no} · {b.bowler} to {b.batter}</small><p>{b.commentary || '…'}</p></div>
          </li>)}
        </ul>
      </> : !user ? <Auth onDone={setUser} />
        : tab === 'Predict' ? <Predict seq={now?.seq} />
        : tab === 'Chat' ? <Chat chat={chat} /> : <Ask />}
      <nav>
        {['Live', 'Predict', 'Chat', 'Ask'].map(t =>
          <button key={t} aria-current={tab === t} onClick={() => setTab(t)}>{t}</button>)}
      </nav>
    </main>
  );
}