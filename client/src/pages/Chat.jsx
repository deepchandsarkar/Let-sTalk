import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Dialog from '../components/Dialog.jsx';
import Icon, { Logo } from '../components/Icon.jsx';
import { useChat } from '../chat.jsx';
import { postForm } from '../lib/storage.js';
import { useSettings } from '../settings.jsx';

const REACTIONS = ['❤️', '😂', '👍', '😮', '😢', '🔥'];
const REASONS = [['spam', 'Spam or scam'], ['abuse', 'Abuse or harassment'], ['underage', 'Underage or unsafe'], ['other', 'Something else']];
const RULES = [
  'You must be 18 or older.', 'Be kind. No abuse, harassment, or hate.',
  'No sexual content, and never involve anyone under 18.',
  "Don't share personal details: phone, address, school, or socials.",
  'No spam, scams, ads, or links.', 'Report anyone who breaks these rules.',
];

export default function Chat() {
  const c = useChat();
  const { toast, theme } = useSettings();
  const active = useLocation().pathname === '/';
  const [scope, setScope] = useState('bd');
  const [agreed, setAgreed] = useState(false);
  const [gate, setGate] = useState(false);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [open, setOpen] = useState(null);        // message id with action row open
  const [menu, setMenu] = useState(false);
  const [armed, setArmed] = useState(false);
  const list = useRef(), input = useRef(), typed = useRef(false), t1 = useRef(), t2 = useRef(), esc = useRef(0);

  useEffect(() => { list.current && (list.current.scrollTop = list.current.scrollHeight); }, [c.messages, c.typing, c.view]);
  useEffect(() => { if (c.view === 'chat' && active) input.current?.focus(); setMenu(false); }, [c.view, active]);

  /* Esc twice = skip stranger */
  useEffect(() => {
    const key = (e) => {
      esc.current = e.key === 'Escape' ? esc.current + 1 : 0;
      if (esc.current >= 2 && c.inChat && active) { esc.current = 0; c.next(); }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  });

  const next = () => {
    if (armed) { clearTimeout(t2.current); setArmed(false); return c.next(); }
    setArmed(true);
    t2.current = setTimeout(() => setArmed(false), 3000);
  };
  const send = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !c.inChat) return;
    c.send(text, replyTo);
    c.socket.emit('typing', false); typed.current = false;
    setDraft(''); setReplyTo(null);
  };
  const onType = (e) => {
    setDraft(e.target.value);
    if (!typed.current) { c.socket.emit('typing', true); typed.current = true; }
    clearTimeout(t1.current);
    t1.current = setTimeout(() => { c.socket.emit('typing', false); typed.current = false; }, 1500);
  };
  const savePicture = () => {
    const lines = c.messages.filter((m) => m.kind === 'msg').map((m) => (m.mine ? 'You: ' : 'Stranger: ') + m.text.trim());
    const cv = document.createElement('canvas');
    cv.width = 800; cv.height = Math.max(300, 120 + lines.length * 34);
    const x = cv.getContext('2d'), dark = theme === 'dark';
    x.fillStyle = dark ? '#201a45' : '#fff'; x.fillRect(0, 0, cv.width, cv.height);
    x.fillStyle = '#ff7a66'; x.font = 'bold 30px sans-serif'; x.fillText("Let'sTalk", 36, 56);
    x.fillStyle = dark ? '#f4f2ff' : '#221d4d'; x.font = '20px sans-serif';
    lines.forEach((l, i) => x.fillText(l.slice(0, 70), 36, 110 + i * 34));
    Object.assign(document.createElement('a'), { download: 'lets-talk-chat.png', href: cv.toDataURL() }).click();
  };
  const appeal = async (e) => {
    e.preventDefault();
    await postForm('/api/appeal', { type: 'appeal', message: e.target.message.value });
    toast('Appeal sent. We will review it.'); e.target.reset();
  };

  const { view } = c;
  if (view === 'chat') return (
    <section className="chat">
      <header className="bar">
        <div><b>Stranger</b><br /><span className="live">● online</span></div>
        <span className="small" style={{ marginLeft: 'auto' }}>{c.online} online</span>
        <button aria-label="Chat options" onClick={() => setMenu(!menu)}><Icon n="more" /></button>
        {menu && (
          <div className="menu" onClick={() => setMenu(false)}>
            <button onClick={c.end}>End chat</button>
            <button className="bad" onClick={() => c.set({ dialog: 'report' })}>Report stranger</button>
            <button className="bad" onClick={() => c.set({ dialog: 'block' })}>Block stranger</button>
            <button onClick={savePicture}>Save chat as picture</button>
          </div>
        )}
      </header>

      <div className="msgs" ref={list}>
        {c.messages.map((m, i) => {
          if (m.kind === 'system') return <div key={i} className={'sys' + (m.red ? ' bad' : '')}>{m.text}</div>;
          if (m.kind === 'seen') return <div key={i} className="small" style={{ alignSelf: 'flex-end' }}>Seen</div>;
          const side = m.mine ? 'me' : 'them';
          return (
            <div key={m.id} style={{ display: 'contents' }}>
              <div className={`m ${side}`} onClick={() => setOpen(open === m.id ? null : m.id)}>
                {m.replyTo && <q>{m.replyTo}</q>}{m.text}{m.reaction && <em>{m.reaction}</em>}
              </div>
              {open === m.id && (
                <div className={`acts ${side}`}>
                  <button onClick={() => { setReplyTo(m.text.slice(0, 120)); setOpen(null); input.current?.focus(); }}>↩ Reply</button>
                  {REACTIONS.map((emoji) => (
                    <button key={emoji} onClick={() => { c.socket.emit('react', { msgId: m.id, emoji }); setOpen(null); }}>{emoji}</button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {c.typing && <div className="small" style={{ padding: '0 16px 6px' }}>Stranger is typing <span className="dots"><i /><i /><i /></span></div>}
      {replyTo && <div className="note"><span>Replying to: {replyTo}</span><button onClick={() => setReplyTo(null)}>✕</button></div>}

      <form className="composer" onSubmit={send}>
        <button type="button" className={'next' + (armed ? ' arm' : '')} onClick={next}>{armed ? 'Sure?' : 'Next'}</button>
        <input ref={input} className="field" value={draft} onChange={onType} placeholder="Type a message…" autoComplete="off" maxLength={1000} />
        <button className="send" aria-label="Send"><Icon n="send" /></button>
      </form>

      {c.dialog === 'report' && (
        <Dialog>
          <h2>Report and next</h2>
          <p>What's wrong? We'll end this chat and find you someone new.</p>
          <div className="stack">{REASONS.map(([r, l]) => <button key={r} className="btn" onClick={() => c.report(r)}>{l}</button>)}</div>
          <button className="ghost" onClick={() => c.set({ dialog: null })}>Cancel</button>
        </Dialog>
      )}
      {c.dialog === 'block' && (
        <Dialog>
          <h2>Block this stranger?</h2>
          <p>You won't be matched with them again, and this chat will end.</p>
          <div className="stack"><button className="primary" style={{ background: 'var(--danger)' }} onClick={c.block}>Block</button></div>
          <button className="ghost" onClick={() => c.set({ dialog: null })}>Cancel</button>
        </Dialog>
      )}
      {c.dialog === 'friend' && (
        <Dialog>
          <h2>Not strangers anymore?</h2>
          <p>If you both accept, you'll become friends and can swap anonymous friend codes — no phone or email needed.</p>
          <div className="stack"><button className="primary" onClick={() => { c.socket.emit('friend-accept'); toast('Waiting for them to accept…'); }}>Stay in touch</button></div>
          <button className="ghost" onClick={() => c.set({ dialog: null })}>No thanks</button>
        </Dialog>
      )}
    </section>
  );

  return (
    <section className={'card' + (view === 'searching' || view === 'over' || view === 'banned' ? ' center' : '')}>
      {view === 'landing' && !gate && (<>
        <Logo />
        <h1>Talk to one<br />random stranger.</h1>
        <p className="muted">Text only. No signup. Play Scribble, Truth or Dare &amp; more together.</p>
        <p className="muted">একজন অচেনা মানুষের সাথে কথা বলুন।</p>
        <p style={{ margin: '18px 0' }}><span className="dot" />{c.online} strangers online now</p>
        <button className="primary" onClick={() => setGate(true)}>Start chatting →</button>
        <p className="small" style={{ marginTop: 14 }}>
          Chats are deleted as soon as you both leave. Only a reported chat is kept, for safety review. You must be 18+.
        </p>
      </>)}

      {view === 'landing' && gate && (<>
        <h2>Before you start</h2>
        <p className="muted">A few ground rules so this stays a decent place to talk.</p>
        <ul style={{ lineHeight: 1.9, paddingLeft: 20, margin: '8px 0' }}>{RULES.map((r) => <li key={r}>{r}</li>)}</ul>
        <h3>Who do you want to meet?</h3>
        <div className="stack" style={{ gridTemplateColumns: '1fr 1fr', margin: '8px 0' }}>
          {[['world', 'Worldwide'], ['bd', 'Only Bangladesh']].map(([v, l]) => (
            <button key={v} className="btn" style={scope === v ? { background: 'var(--accent)', color: '#fff' } : null} onClick={() => setScope(v)}>{l}</button>
          ))}
        </div>
        <label style={{ display: 'block', margin: '12px 0', cursor: 'pointer' }}>
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /> I am 18 or older and agree to the rules,{' '}
          <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>
        </label>
        <button className="primary" disabled={!agreed} onClick={() => { setGate(false); c.find(scope); }}>Start chatting</button>
        <button className="ghost" onClick={() => setGate(false)}>← Back</button>
      </>)}

      {view === 'searching' && (<>
        <div className="spinner" />
        <h2>Finding a stranger…</h2>
        <p className="muted">{c.online} people online. Hang tight.</p>
        <button className="ghost" onClick={c.cancel}>Cancel</button>
      </>)}

      {view === 'banned' && (<>
        <h2>You can't chat right now</h2>
        <p className="muted">
          {c.banUntil ? `You are temporarily banned until ${new Date(c.banUntil).toLocaleString()} for breaking the rules.` : 'You are temporarily banned for breaking the rules.'}
        </p>
        <form onSubmit={appeal}>
          <textarea className="field" name="message" required placeholder="Appeal: tell us what happened" />
          <button className="primary">Send appeal</button>
        </form>
        <button className="ghost" onClick={() => c.set({ view: 'landing' })}>← Home</button>
      </>)}

      {view === 'over' && (<>
        <h2>Chat over. Talk to someone new?</h2>
        <div className="stack"><button className="primary" onClick={() => c.find(scope)}>New chat</button></div>
        <button className="ghost" onClick={() => c.set({ view: 'landing' })}>Home</button>
      </>)}
    </section>
  );
}
