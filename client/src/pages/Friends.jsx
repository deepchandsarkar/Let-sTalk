import { useChat } from '../chat.jsx';
import { friendCode } from '../lib/storage.js';
import { useSettings } from '../settings.jsx';

export default function Friends() {
  const { friends } = useChat();
  const { toast } = useSettings();
  const copy = (code) => navigator.clipboard?.writeText(code).then(() => toast('Copied!'));
  return (
    <section className="card">
      <h2>Friends</h2>
      <p className="muted">Anonymous codes, saved only on this device.</p>
      <h3>Your code</h3>
      <button className="btn" onClick={() => copy(friendCode)}>{friendCode} · tap to copy</button>
      <h3>Friends you made</h3>
      {friends.length
        ? friends.map((f) => <div className="row" key={f}><code>{f}</code><button className="chip" onClick={() => copy(f)}>Copy</button></div>)
        : <p className="small">Nobody yet. After ~10 messages you'll be asked if you want to stay in touch.</p>}
    </section>
  );
}
