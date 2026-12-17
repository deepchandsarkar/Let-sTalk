import { useState } from 'react';
import { useGame } from './useGame.js';

const TOD = {
  truth: [
    "What's the most embarrassing song on your playlist?", "What's a small thing that instantly makes your day better?",
    "What's the funniest thing you've done to get out of trouble?", 'Which food could you eat every day for a year?',
    "What's a skill you wish you had?", "What's the last thing that made you laugh out loud?",
    'If you could live anywhere for a year, where would it be?', "What's a movie or show you pretend you've seen?",
    "What's your most unpopular opinion about food?", "What's the weirdest dream you remember?",
    "What's your go-to comfort show or movie?", 'What was your most awkward moment this year?',
  ],
  dare: [
    'Describe your day using only emojis.', 'Type your next message with your eyes closed.',
    "Write a 2-line rhyme about the stranger you're talking to.", 'Send your best dad joke.',
    'Describe your room in exactly 5 words.', 'Talk like a pirate for your next 3 messages.',
    'Invent a new word and give it a definition.', 'Do your best robot impression — in text.',
    "Write a tiny movie review of your last meal.", 'Reply to the next 3 messages in one word each.',
    'Make up a slogan for your favourite snack.', "Say something nice about their last message.",
  ],
};
const WYR = [
  ['Be able to fly', 'Be invisible'], ['Always be 10 minutes late', 'Always be 20 minutes early'],
  ['Only sweet food forever', 'Only savoury food forever'], ['Live in the mountains', 'Live by the sea'],
  ['Talk to animals', 'Speak every language'], ['Never use social media again', 'Never watch a movie again'],
  ['Unlimited free travel', 'Unlimited free food'], ['Rewind 10 years', 'Fast-forward 10 years'],
  ['Only text, never call', 'Only call, never text'], ['A pause button for life', 'A rewind button for life'],
  ['Be famous for something silly', 'Be unknown for something great'], ['Have no homework/work on Mondays', 'Have every Friday off'],
];
const rand = (n) => Math.floor(Math.random() * n);
const ok = (i, len) => Number.isInteger(i) && i >= 0 && i < len;

/* Truth or Dare: the picker chooses, the other player does it, then roles swap. */
export function ToD() {
  const g = useGame('tod', (m) => {
    if (m.a === 'card' && TOD[m.k] && ok(m.i, TOD[m.k].length)) setS((p) => ({ ...p, card: { k: m.k, i: m.i } }));
    if (m.a === 'done') setS({ mine: false, card: null });
  });
  const [s, setS] = useState({ mine: g.first, card: null });
  const draw = (k) => { const i = rand(TOD[k].length); g.send('card', { k, i }); setS({ mine: true, card: { k, i } }); };
  const done = () => { g.send('done'); setS({ mine: true, card: null }); };
  const { card, mine } = s;
  return (<>
    <div className="gcard">{card ? <div><div className="pill">{card.k === 'truth' ? '🫣 Truth' : '😈 Dare'}</div><p>{TOD[card.k][card.i]}</p></div>
      : mine ? 'Your turn to pick 👇' : 'Stranger is picking…'}</div>
    {!card && mine && <div className="opts"><button className="primary" onClick={() => draw('truth')}>Truth</button><button className="primary" onClick={() => draw('dare')}>Dare</button></div>}
    {card && mine && <p className="center muted">Waiting for them to answer in chat…</p>}
    {card && !mine && <div className="opts"><button className="primary" onClick={done}>Done ✓</button><button className="btn" onClick={done}>Skip</button></div>}
  </>);
}

/* Would You Rather: both vote, answers revealed together, the receiver asks next. */
export function Wyr() {
  const g = useGame('wyr', (m) => {
    if (m.a === 'card' && ok(m.i, WYR.length)) setS({ mine: true, card: m.i, me: null, them: null });
    if (m.a === 'vote' && (m.v === 0 || m.v === 1)) setS((p) => ({ ...p, them: m.v }));
  });
  const [s, setS] = useState({ mine: g.first, card: null, me: null, them: null });
  const ask = () => { const i = rand(WYR.length); g.send('card', { i }); setS({ mine: false, card: i, me: null, them: null }); };
  const vote = (v) => { g.send('vote', { v }); setS((p) => ({ ...p, me: v })); };
  const { card, me, them } = s, both = me !== null && them !== null;
  const q = card !== null && WYR[card];
  return (<>
    <div className="gcard">{q ? <div><div className="pill">Would you rather…</div><p>{both ? `You: ${q[me]}` : 'Pick one 👇'}</p>{both && <p className="muted">Stranger: {q[them]}<br />{me === them ? '🤝 Same!' : '😮 Different!'}</p>}</div>
      : s.mine ? 'Ask the first question 👇' : 'Stranger is picking a question…'}</div>
    {q && !both && <div className="opts">{q.map((t, v) => <button key={v} className="btn" disabled={me !== null} style={me === v ? { background: 'var(--accent)', color: '#fff' } : null} onClick={() => vote(v)}>{t}</button>)}</div>}
    {q && !both && me !== null && <p className="center muted">Waiting for them…</p>}
    {(!q || both) && s.mine && <div className="stack"><button className="primary" onClick={ask}>{q ? 'Next question' : 'Ask a question'}</button></div>}
  </>);
}
