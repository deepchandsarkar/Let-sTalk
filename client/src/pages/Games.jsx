import { Link } from 'react-router-dom';
import { useChat } from '../chat.jsx';
import { ToD, Wyr } from '../games/Cards.jsx';
import Scribble from '../games/Scribble.jsx';
import Ttt from '../games/Ttt.jsx';

const GAMES = {
  scribble: ['🎨', 'Scribble', 'One draws, one guesses. Team up for 6 rounds.', Scribble],
  tod: ['😈', 'Truth or Dare', 'Take turns picking a card.', ToD],
  wyr: ['🤔', 'Would You Rather', 'Vote, then compare answers.', Wyr],
  ttt: ['❌', 'Tic-Tac-Toe', 'Three in a row wins.', Ttt],
};

/* Game state lives in these components, which stay mounted (see App.jsx), so switching tabs never loses a game. */
export default function Games() {
  const c = useChat();
  const G = c.play && GAMES[c.play];
  const Game = G && G[3];
  return (
    <section className="card">
      {G ? (<>
        <div className="gbar"><h2>{G[0]} {G[1]}</h2><button className="chip" onClick={c.stop}>Exit</button></div>
        <Game key={c.play} />
      </>) : (<>
        <h2>Games</h2>
        {!c.inChat
          ? <><p className="muted">Start a chat first — games are played with your stranger.</p><div className="stack"><Link className="primary" to="/">Find a stranger</Link></div></>
          : <><p className="muted">{c.invited ? `Waiting for the stranger to accept ${GAMES[c.invited][1]}…` : 'Pick a game and invite your stranger.'}</p>
            <div className="tiles">{Object.entries(GAMES).map(([id, [icon, name, blurb]]) => (
              <button key={id} className="tile" disabled={!!c.invited} onClick={() => c.ask(id)}><big>{icon}</big><b>{name}</b><span>{blurb}</span></button>
            ))}</div>
            {c.invited && <button className="ghost" onClick={c.stop}>Cancel invite</button>}</>}
      </>)}
    </section>
  );
}
