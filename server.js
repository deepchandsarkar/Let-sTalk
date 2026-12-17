'use strict';
/**
 * Let'sTalk — anonymous 1-to-1 random text chat + mini games.
 * Foundation version: everything is in-memory (resets on restart).
 * Before public launch add a database + stronger moderation (see README).
 */
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3000;
const MAX_STRIKES = Number(process.env.MAX_STRIKES || 6);
const BAN_MS = Number(process.env.BAN_MINUTES || 60) * 60 * 1000;

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));
const DIST = path.join(__dirname, 'client', 'dist');
app.use(express.static(DIST, { maxAge: '1h' }));

const server = http.createServer(app);
const io = new Server(server, {
  cors: process.env.CORS_ORIGIN
    ? { origin: process.env.CORS_ORIGIN.split(',').map(s => s.trim()) }
    : undefined,
});

/* ---------------- state (in-memory) ---------------- */
const users = new Map();      // socketId -> user
const queue = [];             // waiting socketIds
const bans = new Map();       // deviceId -> bannedUntil (ms)
const strikes = new Map();    // deviceId -> count
const blocks = new Map();     // deviceId -> Set<deviceId>
const reports = [];           // {at, reporter, reported, reason, chatId}
const inbox = [];             // help / feedback / appeals
const byCode = new Map();     // friendCode -> Set<socketId> (presence + calls)
let chatSeq = 0;
const GAMES = new Set(['scribble', 'tod', 'wyr', 'ttt']);

const onlineCount = () => users.size;
function broadcastOnline() { io.emit('online', onlineCount()); }

function isBanned(deviceId) {
  const until = bans.get(deviceId);
  if (until && until > Date.now()) return until;
  if (until) bans.delete(deviceId);
  return 0;
}
function addStrike(deviceId, socket) {
  const n = (strikes.get(deviceId) || 0) + 1;
  strikes.set(deviceId, n);
  if (socket) socket.emit('strike', { count: n, max: MAX_STRIKES });
  if (n >= MAX_STRIKES) {
    bans.set(deviceId, Date.now() + BAN_MS);
    strikes.set(deviceId, 0);
    if (socket) socket.emit('banned', { until: bans.get(deviceId) });
    return true;
  }
  return false;
}
function blockedPair(a, b) {
  return (blocks.get(a) && blocks.get(a).has(b)) ||
         (blocks.get(b) && blocks.get(b).has(a));
}

/* ---------------- friend presence + video calls ---------------- */
const CALL_RING_MS = 30000;
function onlineCodes(codes) {
  return (codes || []).filter((c) => byCode.has(c) && byCode.get(c).size > 0);
}
function pushPresence() {
  for (const u of users.values()) {
    if (u.watchCodes && u.watchCodes.length) {
      io.to(u.socketId).emit('presence', { online: onlineCodes(u.watchCodes) });
    }
  }
}
function clearCall(user, reason, notifyPeer = true) {
  const peer = user.callPeer ? users.get(user.callPeer) : null;
  clearTimeout(user.callTimer);
  user.callPeer = null; user.callState = null; user.callTimer = null;
  if (peer) {
    clearTimeout(peer.callTimer);
    peer.callPeer = null; peer.callState = null; peer.callTimer = null;
    if (notifyPeer) io.to(peer.socketId).emit('call:ended', { reason: reason || 'ended' });
  }
  return peer;
}

/* ---------------- message filtering ---------------- */
const BANNED_WORDS = ['fuck', 'bitch', 'nude', 'sex chat', 'send pic'];
function filterMessage(raw) {
  let text = String(raw || '').slice(0, 1000);
  let flagged = false;
  const patterns = [
    /(\+?880|0)?1[3-9]\d{8}/g,                 // BD mobile numbers
    /\b\d{7,}\b/g,                              // long number runs
    /[\w.+-]+@[\w-]+\.[\w.]+/g,                 // emails
    /https?:\/\/\S+|www\.\S+/gi,                // links
    /\b[\w-]+\.(com|net|org|bd|io|me|xyz)\b/gi, // bare domains
    /(facebook|instagram|whatsapp|telegram|tiktok|snapchat)[\s:.-]*@?[\w.]+/gi,
  ];
  for (const p of patterns) {
    if (p.test(text)) { flagged = true; text = text.replace(p, '***'); }
  }
  for (const w of BANNED_WORDS) {
    const re = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    if (re.test(text)) { flagged = true; text = text.replace(re, '***'); }
  }
  return { text: text.trim(), flagged };
}

/* ---------------- matching ---------------- */
function removeFromQueue(socketId) {
  const i = queue.indexOf(socketId);
  if (i >= 0) queue.splice(i, 1);
}
function tryMatch(user) {
  for (let i = 0; i < queue.length; i++) {
    const other = users.get(queue[i]);
    if (!other || other.socketId === user.socketId) continue;
    // Scope rule: "bd" only matches "bd"; "world" matches anyone.
    const scopeOk = !(user.scope === 'bd' || other.scope === 'bd') ||
                    (user.scope === 'bd' && other.scope === 'bd');
    if (!scopeOk) continue;
    if (blockedPair(user.deviceId, other.deviceId)) continue;
    queue.splice(i, 1);
    startChat(user, other);
    return true;
  }
  if (!queue.includes(user.socketId)) queue.push(user.socketId);
  return false;
}
function startChat(a, b) {
  const chatId = 'chat-' + (++chatSeq);
  for (const [me, peer] of [[a, b], [b, a]]) {
    me.partnerId = peer.socketId;
    me.chatId = chatId;
    me.msgCount = 0;
    me.friendWants = false;
    me.friendPrompted = false;
    io.to(me.socketId).emit('matched', { chatId, first: me === a });
  }
}
function endChat(user, reason) {
  removeFromQueue(user.socketId);
  const partner = user.partnerId ? users.get(user.partnerId) : null;
  if (partner) {
    partner.partnerId = null;
    partner.chatId = null;
    io.to(partner.socketId).emit('chat-ended', { reason: reason || 'left' });
  }
  user.partnerId = null;
  user.chatId = null;
}

/* ---------------- HTTP API ---------------- */
app.get('/api/health', (_req, res) => res.json({ ok: true, online: onlineCount() }));
app.get('/api/online', (_req, res) => res.json({ online: onlineCount() }));
for (const kind of ['help', 'feedback', 'appeal']) {
  app.post('/api/' + kind, (req, res) => {
    const message = String((req.body && req.body.message) || '').slice(0, 2000).trim();
    if (!message) return res.status(400).json({ error: 'Message is required' });
    inbox.push({
      kind,
      type: String(req.body.type || '').slice(0, 60),
      email: String(req.body.email || '').slice(0, 120),
      message,
      at: new Date().toISOString(),
    });
    // TODO before launch: email these to yourself / save in a database.
    console.log('[inbox]', kind, message.slice(0, 120));
    res.json({ ok: true });
  });
}
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
// SPA fallback: React Router pages (/help, /terms, ...) load the app shell.
app.get('*', (_req, res) => res.sendFile(path.join(DIST, 'index.html')));

/* ---------------- sockets ---------------- */
io.on('connection', (socket) => {
  const user = {
    socketId: socket.id,
    deviceId: null,
    friendCode: null,
    scope: 'bd',
    partnerId: null,
    chatId: null,
    msgCount: 0,
    friendWants: false,
    friendPrompted: false,
    lastMsgAt: 0,
    watchCodes: [],
    callPeer: null,
    callState: null, // 'ringing-out' | 'ringing-in' | 'active'
    callTimer: null,
  };
  users.set(socket.id, user);
  broadcastOnline();
  socket.emit('online', onlineCount());

  socket.on('register', ({ deviceId, friendCode } = {}) => {
    user.deviceId = String(deviceId || socket.id).slice(0, 80);
    user.friendCode = String(friendCode || '').slice(0, 40);
    if (user.friendCode) {
      if (!byCode.has(user.friendCode)) byCode.set(user.friendCode, new Set());
      byCode.get(user.friendCode).add(socket.id);
    }
    const until = isBanned(user.deviceId);
    if (until) socket.emit('banned', { until });
    pushPresence();
  });

  socket.on('presence:watch', ({ codes } = {}) => {
    user.watchCodes = Array.isArray(codes)
      ? codes.map((c) => String(c).slice(0, 40)).filter(Boolean).slice(0, 200)
      : [];
    socket.emit('presence', { online: onlineCodes(user.watchCodes) });
  });

  /* Video call signaling. Media is peer-to-peer (WebRTC); the server only
     relays invite/accept/decline/end and offer/answer/ICE between the two
     paired callers. */
  socket.on('call:invite', ({ code } = {}) => {
    const targetCode = String(code || '').slice(0, 40);
    const fail = (reason) => socket.emit('call:failed', { reason, code: targetCode });
    if (!user.friendCode || !targetCode || targetCode === user.friendCode) return fail('offline');
    if (isBanned(user.deviceId)) return fail('banned');
    if (user.callPeer) return fail('busy');
    const ids = byCode.get(targetCode);
    if (!ids || !ids.size) return fail('offline');
    let target = null;
    for (const id of ids) {
      const u = users.get(id);
      if (u && u.socketId !== socket.id) { target = u; break; }
    }
    if (!target) return fail('offline');
    if (target.callPeer) return fail('busy');
    if (blockedPair(user.deviceId, target.deviceId)) return fail('blocked');
    user.callPeer = target.socketId; user.callState = 'ringing-out';
    target.callPeer = socket.id; target.callState = 'ringing-in';
    const timer = setTimeout(() => {
      if (user.callState === 'ringing-out') {
        socket.emit('call:ended', { reason: 'timeout' });
        clearCall(user, 'timeout');
      }
    }, CALL_RING_MS);
    user.callTimer = timer; target.callTimer = timer;
    socket.emit('call:ringing', { code: targetCode });
    io.to(target.socketId).emit('call:incoming', { code: user.friendCode });
  });

  socket.on('call:accept', () => {
    const peer = user.callPeer && users.get(user.callPeer);
    if (!peer || user.callState !== 'ringing-in') return;
    clearTimeout(user.callTimer);
    user.callState = 'active'; peer.callState = 'active';
    user.callTimer = peer.callTimer = null;
    socket.emit('call:accepted', { code: peer.friendCode, initiator: false });
    io.to(peer.socketId).emit('call:accepted', { code: user.friendCode, initiator: true });
  });

  socket.on('call:decline', () => {
    if (user.callState === 'ringing-in') clearCall(user, 'declined');
  });

  socket.on('call:end', () => {
    if (user.callPeer) clearCall(user, 'ended');
  });

  socket.on('call:signal', ({ data } = {}) => {
    if (!user.callPeer || user.callState !== 'active' || !data) return;
    if (JSON.stringify(data).length > 30000) return;
    io.to(user.callPeer).emit('call:signal', { data });
  });

  socket.on('call:report-block', () => {
    const peer = user.callPeer && users.get(user.callPeer);
    if (peer) {
      reports.push({
        at: new Date().toISOString(), reporter: user.deviceId,
        reported: peer.deviceId, reason: 'video-call', chatId: null,
      });
      console.log('[report]', reports[reports.length - 1]);
      if (!blocks.has(user.deviceId)) blocks.set(user.deviceId, new Set());
      blocks.get(user.deviceId).add(peer.deviceId);
      addStrike(peer.deviceId, io.sockets.sockets.get(peer.socketId));
    }
    if (user.callPeer) clearCall(user, 'blocked');
    socket.emit('call:ended', { reason: 'blocked' });
  });

  socket.on('find', ({ scope } = {}) => {
    if (!user.deviceId) user.deviceId = socket.id;
    const until = isBanned(user.deviceId);
    if (until) return socket.emit('banned', { until });
    endChat(user, 'left');
    user.scope = scope === 'world' ? 'world' : 'bd';
    if (!tryMatch(user)) socket.emit('searching');
  });

  socket.on('cancel-search', () => removeFromQueue(socket.id));

  socket.on('message', ({ text, replyTo } = {}) => {
    const partner = user.partnerId && users.get(user.partnerId);
    if (!partner) return;
    const now = Date.now();
    if (now - user.lastMsgAt < 350) return; // simple flood guard
    user.lastMsgAt = now;
    const { text: clean, flagged } = filterMessage(text);
    if (!clean) return;
    if (flagged && addStrike(user.deviceId, socket)) {
      endChat(user, 'left');
      return;
    }
    const msg = {
      id: 'm' + now + '-' + Math.random().toString(36).slice(2, 7),
      text: clean,
      replyTo: replyTo ? String(replyTo).slice(0, 200) : null,
      at: now,
    };
    socket.emit('message', { ...msg, mine: true });
    io.to(partner.socketId).emit('message', { ...msg, mine: false });
    user.msgCount++; partner.msgCount++;
    if (!user.friendPrompted && user.msgCount + partner.msgCount >= 10) {
      user.friendPrompted = partner.friendPrompted = true;
      socket.emit('friend-prompt');
      io.to(partner.socketId).emit('friend-prompt');
    }
  });

  // Mini games: a dumb relay. Game logic lives in the clients; the server only
  // whitelists the game, caps size/rate and runs guesses through the word filter.
  socket.on('game', (m) => {
    if (!m || !user.partnerId || !GAMES.has(m.g) || typeof m.a !== 'string' || m.a.length > 10) return;
    const sec = Math.floor(Date.now() / 1000);
    if (user.gSec !== sec) { user.gSec = sec; user.gN = 0; }
    if (++user.gN > 40 || JSON.stringify(m).length > 4000) return;
    if (m.guess !== undefined) {
      const { text, flagged } = filterMessage(m.guess);
      if (flagged && addStrike(user.deviceId, socket)) { endChat(user, 'left'); return; }
      m.guess = text;
    }
    io.to(user.partnerId).emit('game', m);
  });

  socket.on('typing', (isTyping) => {
    if (user.partnerId) io.to(user.partnerId).emit('typing', !!isTyping);
  });
  socket.on('seen', () => {
    if (user.partnerId) io.to(user.partnerId).emit('seen');
  });
  socket.on('react', ({ msgId, emoji } = {}) => {
    const allowed = ['❤️', '😂', '👍', '😮', '😢', '🔥'];
    if (user.partnerId && allowed.includes(emoji)) {
      io.to(user.partnerId).emit('react', { msgId: String(msgId || ''), emoji });
      socket.emit('react', { msgId: String(msgId || ''), emoji });
    }
  });

  socket.on('next', () => {
    endChat(user, 'next');
    const until = isBanned(user.deviceId);
    if (until) return socket.emit('banned', { until });
    if (!tryMatch(user)) socket.emit('searching');
  });
  socket.on('end', () => endChat(user, 'left'));

  socket.on('report', ({ reason } = {}) => {
    const partner = user.partnerId && users.get(user.partnerId);
    if (partner) {
      reports.push({
        at: new Date().toISOString(),
        reporter: user.deviceId,
        reported: partner.deviceId,
        reason: String(reason || 'other').slice(0, 60),
        chatId: user.chatId,
      });
      console.log('[report]', reports[reports.length - 1]);
      addStrike(partner.deviceId, io.sockets.sockets.get(partner.socketId));
    }
    endChat(user, 'reported');
    if (!tryMatch(user)) socket.emit('searching');
  });

  socket.on('block', () => {
    const partner = user.partnerId && users.get(user.partnerId);
    if (partner) {
      if (!blocks.has(user.deviceId)) blocks.set(user.deviceId, new Set());
      blocks.get(user.deviceId).add(partner.deviceId);
    }
    endChat(user, 'blocked');
    socket.emit('blocked-done');
  });

  socket.on('friend-accept', () => {
    const partner = user.partnerId && users.get(user.partnerId);
    if (!partner) return;
    user.friendWants = true;
    if (partner.friendWants) {
      socket.emit('friend-added', { code: partner.friendCode });
      io.to(partner.socketId).emit('friend-added', { code: user.friendCode });
    }
  });

  socket.on('disconnect', () => {
    if (user.callPeer) clearCall(user, 'disconnected');
    endChat(user, 'left');
    if (user.friendCode && byCode.has(user.friendCode)) {
      byCode.get(user.friendCode).delete(socket.id);
      if (!byCode.get(user.friendCode).size) byCode.delete(user.friendCode);
    }
    users.delete(socket.id);
    broadcastOnline();
    pushPresence();
  });
});

server.listen(PORT, () => console.log(`Let'sTalk running on http://localhost:${PORT}`));