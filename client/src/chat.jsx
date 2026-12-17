import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSocket } from './lib/socket.js';
import { loadFriends, saveFriend } from './lib/storage.js';
import { useSettings } from './settings.jsx';

/* All socket plumbing lives here (not in a page), so chat + game state survive tab switches. */
const Ctx = createContext(null);
export const useChat = () => useContext(Ctx);

const sys = (text, red) => ({ kind: 'system', text, red });
const NO_GAME = { play: null, invite: null, invited: null };
const END = { ended: true, typing: false, ...NO_GAME };
const GAME_NAMES = { scribble: 'Scribble', tod: 'Truth or Dare', wyr: 'Would You Rather', ttt: 'Tic-Tac-Toe' };

export function ChatProvider({ children }) {
  const socket = getSocket();
  const nav = useNavigate();
  const cfg = useSettings();
  const live = useRef(cfg); live.current = cfg;

  const [s, setS] = useState({
    view: 'landing', ended: true, online: '–', first: false, banUntil: null, dialog: null,
    messages: [], typing: false, friends: loadFriends(), ...NO_GAME,
  });
  const set = (p) => setS((o) => ({ ...o, ...(typeof p === 'function' ? p(o) : p) }));
  const typingTimer = useRef();

  useEffect(() => {
    const toast = (t) => live.current.toast(t);
    const add = (m) => set((o) => ({ messages: [...o.messages.filter((x) => x.kind !== 'seen'), m] }));
    const on = {
      online: (online) => set({ online }),
      banned: ({ until }) => set({ view: 'banned', banUntil: until, ...END }),
      strike: ({ count, max }) => toast(`Warning: strike ${count} of ${max}. Keep it kind and private.`),
      searching: () => set({ view: 'searching' }),
      matched: ({ first }) => set({
        view: 'chat', ended: false, first, typing: false, dialog: null, ...NO_GAME,
        messages: [sys('You are now chatting with a stranger. Say hi!')],
      }),
      'chat-ended': ({ reason }) => {
        set((o) => o.ended ? o : {
          ...END,
          messages: [...o.messages, sys(reason === 'next' ? 'Stranger skipped to someone new.' : 'Stranger left the chat.', true)],
        });
        setTimeout(() => set((o) => (o.ended && o.view === 'chat' ? { view: 'over' } : o)), 900);
      },
      'blocked-done': () => { set({ view: 'over', ...END }); toast('Blocked. You will not meet them again.'); },
      message: (m) => {
        add({ kind: 'msg', ...m });
        if (m.mine) return;
        socket.emit('seen');
        live.current.beep();
        if (live.current.settings.alerts && document.hidden && Notification?.permission === 'granted') {
          new Notification('New message from a stranger');
        }
      },
      seen: () => add({ kind: 'seen' }),
      typing: (t) => {
        set({ typing: !!t });
        clearTimeout(typingTimer.current);
        if (t) typingTimer.current = setTimeout(() => set({ typing: false }), 3000);
      },
      react: ({ msgId, emoji }) => set((o) => ({
        messages: o.messages.map((m) => (m.id === msgId ? { ...m, reaction: emoji } : m)),
      })),
      'friend-prompt': () => set({ dialog: 'friend' }),
      'friend-added': ({ code }) => {
        set({ dialog: null, friends: saveFriend(code) });
        toast('You are friends now! Code saved on this device.');
      },
      game: (m) => {           // invite / accept / decline / stop are handled here; the rest go to the game itself
        if (m.a === 'invite') set({ invite: m.g });
        else if (m.a === 'accept') set({ play: m.g, invited: null });
        else if (m.a === 'decline') { set({ invited: null }); toast('Stranger said no thanks.'); }
        else if (m.a === 'stop') { set(NO_GAME); toast('Stranger ended the game.'); }
      },
    };
    for (const [e, h] of Object.entries(on)) socket.on(e, h);
    return () => { for (const [e, h] of Object.entries(on)) socket.off(e, h); };
  }, []);

  const go = (view, ev, data) => { socket.emit(ev, data); set({ view, ...END }); };
  const game = (g, a, d) => socket.emit('game', { g, a, ...d });
  const act = {
    find: (scope) => go('searching', 'find', { scope }),
    next: () => go('searching', 'next'),
    end: () => go('over', 'end'),
    report: (reason) => { go('searching', 'report', { reason }); set({ dialog: null }); live.current.toast('Reported. Finding you someone new.'); },
    block: () => { socket.emit('block'); set({ dialog: null }); },
    cancel: () => { socket.emit('cancel-search'); set({ view: 'landing' }); },
    send: (text, replyTo) => socket.emit('message', { text, replyTo }),
    ask: (g) => { game(g, 'invite'); set({ invited: g }); },
    accept: () => { game(s.invite, 'accept'); set({ play: s.invite, invite: null }); nav('/games'); },
    decline: () => { game(s.invite, 'decline'); set({ invite: null }); },
    stop: () => { game(s.play || s.invited, 'stop'); set(NO_GAME); },
    game,
  };

  return <Ctx.Provider value={{ ...s, ...act, socket, set, inChat: s.view === 'chat' && !s.ended, GAME_NAMES }}>{children}</Ctx.Provider>;
}
