import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import Dialog from './components/Dialog.jsx';
import Icon, { Logo } from './components/Icon.jsx';
import { useChat } from './chat.jsx';
import { CallUI } from './call.jsx';
import Chat from './pages/Chat.jsx';
import Friends from './pages/Friends.jsx';
import Games from './pages/Games.jsx';
import Info from './pages/Info.jsx';
import More from './pages/More.jsx';

const TABS = [['/', 'Chat', 'chat'], ['/games', 'Games', 'games'], ['/friends', 'Friends', 'users'], ['/more', 'More', 'more']];

/* Chat and Games stay mounted (just hidden) so a live chat / game survives tab switches. */
export default function App() {
  const p = useLocation().pathname;
  const c = useChat();
  return (
    <div className="app">
      <main>
        <div className="page fill" hidden={p !== '/'}><Chat /></div>
        <div className="page" hidden={p !== '/games'}><Games /></div>
        {p !== '/' && p !== '/games' && (
          <div className="page">
            <Routes>
              <Route path="friends" element={<Friends />} />
              <Route path="more" element={<More />} />
              <Route path=":page" element={<Info />} />
            </Routes>
          </div>
        )}
      </main>

      <nav>
        <Logo />
        {TABS.map(([to, label, icon]) => (
          <NavLink key={to} to={to} end className={({ isActive }) => (isActive ? 'on' : '')}>
            <i><Icon n={icon} /></i>{label}
            {to === '/games' && (c.play || c.invite) && <b />}
          </NavLink>
        ))}
      </nav>

      <CallUI />

      {c.invite && (
        <Dialog>
          <h2>🎮 Game invite</h2>
          <p>The stranger wants to play <b>{c.GAME_NAMES[c.invite]}</b>.</p>
          <div className="stack"><button className="primary" onClick={c.accept}>Let's play</button></div>
          <button className="ghost" onClick={c.decline}>No thanks</button>
        </Dialog>
      )}
    </div>
  );
}
