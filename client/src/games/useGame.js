import { useEffect, useRef } from 'react';
import { useChat } from '../chat.jsx';

/* Subscribe a game to its own relayed messages. send(a, data) goes to the stranger. */
export function useGame(id, handler) {
  const { socket, first, game, stop } = useChat();
  const h = useRef(handler); h.current = handler;
  useEffect(() => {
    const on = (m) => m.g === id && h.current(m);
    socket.on('game', on);
    return () => socket.off('game', on);
  }, []);
  return { first, stop, send: (a, d) => game(id, a, d) };
}
