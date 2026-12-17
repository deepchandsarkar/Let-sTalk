import { useCall } from '../call.jsx';
import { useChat } from '../chat.jsx';
import { friendCode } from '../lib/storage.js';
import { useSettings } from '../settings.jsx';

export default function Friends() {
  const { friends } = useChat();
  const { online, busy, call } = useCall();
  const { toast } = useSettings();
  const copy = (code) => navigator.clipboard?.writeText(code).then(() => toast('Copied!'));
  return (
    <section className="card">
      <h2>Friends</h2>
      <p className="muted">Anonymous codes, saved only on this device. When a friend is online, you can video call them.</p>
      <h3>Your code</h3>
      <button className="btn" onClick={() => copy(friendCode)}>{friendCode} · tap to copy</button>
      <h3>Friends you made</h3>
      {friends.length
        ? friends.map((f) => {
            const isOnline = online.includes(f);
            return (
              <div className="row" key={f}>
                <span>
                  <span className={isOnline ? 'dot' : 'dot off'} />
                  <code>{f}</code>
                  <span className="small"> {isOnline ? 'online' : 'offline'}</span>
                </span>
                <span className="rowbtns">
                  <button
                    className="chip"
                    disabled={!isOnline || busy}
                    title={isOnline ? 'Video call this friend' : 'Friend is offline'}
                    onClick={() => call(f)}
                  >
                    📹 Call
                  </button>
                  <button className="chip" onClick={() => copy(f)}>Copy</button>
                </span>
              </div>
            );
          })
        : <p className="small">Nobody yet. After ~10 messages you'll be asked if you want to stay in touch.</p>}
    </section>
  );
}
