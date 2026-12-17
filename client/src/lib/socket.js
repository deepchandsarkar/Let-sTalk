import { io } from 'socket.io-client';
import { deviceId, friendCode } from './storage.js';

/* One shared socket for the whole app. In dev, Vite proxies
   /socket.io to the Express server on :3000. */
let socket = null;

export function getSocket() {
  if (!socket) {
    socket = io();
    socket.on('connect', () => socket.emit('register', { deviceId, friendCode }));
  }
  return socket;
}