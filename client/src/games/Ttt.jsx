import { useState } from 'react';
import { useGame } from './useGame.js';

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const win = (b) => LINES.map(([x, y, z]) => b[x] && b[x] === b[y] && b[x] === b[z] && b[x]).find(Boolean) || null;
const fresh = () => ({ b: Array(9).fill(''), turn: 'X' });

/* Tic-Tac-Toe: first player is X. Moves are validated on both sides, so out-of-turn moves are ignored. */
export default function Ttt() {
  const g = useGame('ttt', (m) => {
    if (m.a === 'mv' && Number.isInteger(m.i) && m.i >= 0 && m.i < 9) place(m.i, other);
    if (m.a === 'again') setS(fresh());
  });
  const [s, setS] = useState(fresh);
  const me = g.first ? 'X' : 'O', other = g.first ? 'O' : 'X';
  const place = (i, mk) => setS((p) => (p.b[i] || p.turn !== mk || win(p.b) ? p : { b: p.b.map((v, j) => (j === i ? mk : v)), turn: mk === 'X' ? 'O' : 'X' }));
  const w = win(s.b), full = s.b.every(Boolean);
  return (<>
    <p className="center"><b>{w ? (w === me ? '🎉 You win!' : 'Stranger wins') : full ? "It's a draw" : s.turn === me ? 'Your turn' : "Stranger's turn"}</b> · you are <b className={me.toLowerCase()}>{me}</b></p>
    <div className="ttt">{s.b.map((v, i) => (
      <button key={i} className={v.toLowerCase()} disabled={!!v || !!w || s.turn !== me} onClick={() => { place(i, me); g.send('mv', { i }); }}>{v}</button>
    ))}</div>
    {(w || full) && <div className="stack"><button className="primary" onClick={() => { g.send('again'); setS(fresh()); }}>Play again</button></div>}
  </>);
}
