import { useEffect, useRef, useState } from 'react';
import { useGame } from './useGame.js';

const WORDS = 'cat dog house tree sun moon star fish car bus train plane boat apple banana pizza cake cup book chair table phone clock key door window flower bird snake rabbit elephant giraffe spider butterfly umbrella guitar piano rocket robot ghost crown heart cloud rain snowman mountain beach bridge bicycle camera glasses hat shoe shirt balloon candle pencil lamp'.split(' ');
const COLORS = ['#1b1535', '#ff5d73', '#ffb020', '#2ee66b', '#4f7cff', '#a259ff'];
const ROUNDS = 6, SECS = 60;
const pick3 = () => [...WORDS].sort(() => Math.random() - 0.5).slice(0, 3);
const norm = (t) => String(t).toLowerCase().replace(/[^a-z]/g, '');

/* Team Scribble: take turns drawing; the word never leaves the drawer's device —
   guesses are sent to the drawer, whose client checks them. Strokes are batched, 0..1 coords. */
export default function Scribble() {
  const g = useGame('scribble', onMsg);
  const cv = useRef(), word = useRef(''), buf = useRef([]), dirty = useRef(false), pen = useRef(false);
  const [s, setS] = useState({ round: 1, score: 0, drawer: g.first, role: g.first ? 'pick' : 'wait', choices: pick3(), ends: 0, n: 0, log: [], rev: null });
  const [tool, setTool] = useState({ c: COLORS[0], w: 0.008 });
  const [, tick] = useState(0);
  const S = useRef(s); S.current = s;

  useEffect(() => { wipe(); }, []);
  useEffect(() => {
    const i = setInterval(() => {
      tick((n) => n + 1);
      if (S.current.role === 'draw' && Date.now() > S.current.ends) end(false);
    }, 500);
    return () => clearInterval(i);
  }, []);

  function wipe() {
    const x = cv.current.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, cv.current.width, cv.current.height);
  }
  function paint(p, c, w) {
    const x = cv.current.getContext('2d'), W = cv.current.width, H = cv.current.height;
    x.strokeStyle = c; x.lineWidth = w * W; x.lineCap = x.lineJoin = 'round'; x.beginPath();
    p.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a * W, b * H));
    if (p.length === 1) x.lineTo(p[0][0] * W + 0.1, p[0][1] * H);
    x.stroke();
  }
  function reveal(w, ok) {
    setS((p) => ({ ...p, role: 'reveal', rev: { w, ok }, score: p.score + (ok ? 1 : 0) }));
    setTimeout(() => setS((p) => p.round >= ROUNDS
      ? { ...p, role: 'over' }
      : { ...p, round: p.round + 1, drawer: !p.drawer, role: p.drawer ? 'wait' : 'pick', choices: pick3(), rev: null, log: [] }), 3000);
  }
  function end(ok) {                       // drawer only
    if (S.current.role !== 'draw') return;
    S.current.role = 'reveal';
    g.send('end', { word: word.current, ok });
    reveal(word.current, ok);
  }
  function onMsg(m) {
    if (m.a === 's' && Array.isArray(m.p)) paint(m.p.slice(0, 60).filter(Array.isArray), String(m.c).slice(0, 9), Math.min(+m.w || 0.008, 0.05));
    else if (m.a === 'clear') wipe();
    else if (m.a === 'word') { wipe(); setS((p) => ({ ...p, role: 'guess', n: Math.min(+m.n || 0, 20), ends: Date.now() + SECS * 1000, log: [] })); }
    else if (m.a === 'guess' && S.current.role === 'draw') {
      setS((p) => ({ ...p, log: [...p.log, 'Stranger: ' + m.guess] }));
      if (norm(m.guess) === norm(word.current)) end(true);
    } else if (m.a === 'end' && /^[a-z]{2,12}$/.test(m.word)) reveal(m.word, !!m.ok);
  }
  const choose = (w) => {
    word.current = w; wipe(); g.send('word', { n: w.length });
    setS((p) => ({ ...p, role: 'draw', ends: Date.now() + SECS * 1000, log: [] }));
  };
  const guess = (e) => {
    e.preventDefault();
    const t = e.target.t.value.trim();
    if (!t) return;
    g.send('guess', { guess: t });
    setS((p) => ({ ...p, log: [...p.log, 'You: ' + t] }));
    e.target.reset();
  };

  /* drawing (drawer only) */
  const at = (e) => { const r = cv.current.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const flush = () => {
    if (!dirty.current) return;
    g.send('s', { c: tool.c, w: tool.w, p: buf.current });
    buf.current = buf.current.slice(-1); dirty.current = false;
  };
  const down = (e) => {
    if (s.role !== 'draw') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pen.current = true; buf.current = [at(e)]; dirty.current = true;
    paint(buf.current, tool.c, tool.w);
  };
  const move = (e) => {
    if (!pen.current) return;
    const p = at(e);
    paint([buf.current.at(-1), p], tool.c, tool.w);
    buf.current.push(p); dirty.current = true;
    if (buf.current.length >= 6) flush();
  };
  const up = () => { if (pen.current) { pen.current = false; flush(); } };

  const left = Math.max(0, Math.ceil((s.ends - Date.now()) / 1000));
  const { role } = s;
  return (<>
    <div className="gbar">
      <span className="pill">Round {Math.min(s.round, ROUNDS)}/{ROUNDS}</span>
      <span className="pill">Team score {s.score}</span>
      {(role === 'draw' || role === 'guess') && <span className="pill">⏱ {left}s</span>}
    </div>

    {role === 'pick' && <><p className="center"><b>Pick a word to draw</b></p>
      <div className="stack">{s.choices.map((w) => <button key={w} className="btn" onClick={() => choose(w)}>{w}</button>)}</div></>}
    {role === 'wait' && <p className="center muted" style={{ margin: '30px 0' }}>Stranger is choosing a word…</p>}
    {role === 'draw' && <p className="center">Draw: <b>{word.current}</b></p>}
    {role === 'guess' && <p className="center" style={{ fontSize: 24, letterSpacing: 4 }}><b>{'_ '.repeat(s.n)}</b></p>}
    {role === 'reveal' && <p className="center"><b>{s.rev.ok ? '🎉 Got it!' : '⏱ Time up.'}</b> The word was <b>{s.rev.w}</b></p>}
    {role === 'over' && <div className="center"><h2>Game over 🎉</h2><p className="muted">Team score: {s.score} / {ROUNDS}</p>
      <div className="stack"><button className="primary" onClick={g.stop}>Back to games</button></div></div>}

    <canvas ref={cv} className="paper" width="600" height="450" hidden={!['draw', 'guess', 'reveal'].includes(role)}
      style={{ cursor: role === 'draw' ? 'crosshair' : 'default' }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />

    {role === 'draw' && <div className="tools">
      {COLORS.map((c) => <button key={c} aria-label={c} className={'sq' + (tool.c === c ? ' on' : '')} style={{ background: c }} onClick={() => setTool({ c, w: 0.008 })} />)}
      <button className={'chip' + (tool.c === '#fff' ? ' on' : '')} onClick={() => setTool({ c: '#fff', w: 0.04 })}>Eraser</button>
      <button className="chip" onClick={() => { wipe(); g.send('clear'); }}>Clear</button>
    </div>}
    {(role === 'guess' || (role === 'draw' && s.log.length > 0)) && <div className="log">{s.log.slice(-4).map((l, i) => <span key={i}>{l}</span>)}</div>}
    {role === 'guess' && <form onSubmit={guess}><input className="field" name="t" placeholder="Type your guess…" autoComplete="off" maxLength={30} /></form>}
  </>);
}
