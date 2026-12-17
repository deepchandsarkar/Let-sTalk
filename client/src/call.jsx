import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Dialog from './components/Dialog.jsx';
import { useChat } from './chat.jsx';
import { getSocket } from './lib/socket.js';
import { useSettings } from './settings.jsx';

/* Friend video calling (WebRTC, peer-to-peer).
   The server only relays signaling (invite/accept/decline/end + offer/
   answer/ICE) between the two paired friends; audio/video never touch it.
   Camera/mic need HTTPS (Render provides it) or localhost. */
const Ctx = createContext(null);
export const useCall = () => useContext(Ctx);

const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export function CallProvider({ children }) {
  const socket = getSocket();
  const { friends } = useChat();
  const { toast } = useSettings();
  const toastRef = useRef(toast); toastRef.current = toast;

  const [online, setOnline] = useState([]);
  const [phase, setPhase] = useState('idle'); // idle | outgoing | incoming | active
  const [peer, setPeer] = useState(null);     // friend code
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);

  const pcRef = useRef(null);
  const localRef = useRef(null);
  const pendingIce = useRef([]);
  const phaseRef = useRef(phase); phaseRef.current = phase;

  /* presence: which of my friends are online right now */
  useEffect(() => {
    const watch = () => socket.emit('presence:watch', { codes: friends });
    watch();
    socket.on('connect', watch);
    return () => socket.off('connect', watch);
  }, [friends, socket]);

  const cleanup = useCallback(() => {
    if (pcRef.current) { pcRef.current.close(); pcRef.current = null; }
    if (localRef.current) {
      localRef.current.getTracks().forEach((t) => t.stop());
      localRef.current = null;
    }
    pendingIce.current = [];
    setLocalStream(null); setRemoteStream(null);
    setPhase('idle'); setPeer(null);
    setMuted(false); setCamOff(false); setSeconds(0);
  }, []);

  const getMedia = useCallback(async () => {
    if (localRef.current) return localRef.current;
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    localRef.current = stream;
    setLocalStream(stream);
    return stream;
  }, []);

  const makePc = useCallback(() => {
    const pc = new RTCPeerConnection(ICE);
    pcRef.current = pc;
    localRef.current?.getTracks().forEach((t) => pc.addTrack(t, localRef.current));
    pc.ontrack = (e) => setRemoteStream(e.streams[0]);
    pc.onicecandidate = (e) => {
      if (e.candidate) socket.emit('call:signal', { data: { ice: e.candidate } });
    };
    pc.onconnectionstatechange = () => {
      if (['failed', 'disconnected', 'closed'].includes(pc.connectionState) && phaseRef.current === 'active') {
        toastRef.current('Call connection lost.');
        socket.emit('call:end');
        cleanup();
      }
    };
    return pc;
  }, [socket, cleanup]);

  useEffect(() => {
    const on = {
      presence: ({ online: list }) => setOnline(list || []),
      'call:incoming': ({ code }) => {
        if (phaseRef.current !== 'idle') { socket.emit('call:decline'); return; }
        setPeer(code); setPhase('incoming');
      },
      'call:ringing': ({ code }) => { setPeer(code); setPhase('outgoing'); },
      'call:accepted': async ({ code, initiator }) => {
        setPeer(code); setPhase('active'); setSeconds(0);
        try {
          await getMedia();
          const pc = makePc();
          if (initiator) {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            socket.emit('call:signal', { data: { sdp: pc.localDescription } });
          }
        } catch {
          toastRef.current('Camera/mic blocked. Allow permission and try again.');
          socket.emit('call:end'); cleanup();
        }
      },
      'call:signal': async ({ data }) => {
        const pc = pcRef.current;
        if (!pc || !data) return;
        try {
          if (data.sdp) {
            await pc.setRemoteDescription(data.sdp);
            for (const c of pendingIce.current) await pc.addIceCandidate(c).catch(() => {});
            pendingIce.current = [];
            if (data.sdp.type === 'offer') {
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              socket.emit('call:signal', { data: { sdp: pc.localDescription } });
            }
          } else if (data.ice) {
            if (pc.remoteDescription) await pc.addIceCandidate(data.ice).catch(() => {});
            else pendingIce.current.push(data.ice);
          }
        } catch { /* ignore stale signaling */ }
      },
      'call:failed': ({ reason }) => {
        toastRef.current({
          offline: 'That friend is offline right now.',
          busy: 'That friend is busy on another call.',
          blocked: 'You cannot call this friend.',
          banned: 'You cannot call while banned.',
        }[reason] || 'Call could not start.');
        cleanup();
      },
      'call:ended': ({ reason }) => {
        if (phaseRef.current !== 'idle') {
          toastRef.current({
            declined: 'Call declined.',
            timeout: 'No answer.',
            disconnected: 'Friend disconnected.',
            blocked: 'Reported and blocked. Call ended.',
          }[reason] || 'Call ended.');
        }
        cleanup();
      },
    };
    for (const [e, h] of Object.entries(on)) socket.on(e, h);
    return () => { for (const [e, h] of Object.entries(on)) socket.off(e, h); };
  }, [socket, cleanup, getMedia, makePc]);

  useEffect(() => {
    if (phase !== 'active') return undefined;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const call = useCallback(async (code) => {
    if (phaseRef.current !== 'idle') return;
    try {
      await getMedia(); // ask permission before ringing them
    } catch {
      toastRef.current('Camera/mic blocked. Allow permission and try again.');
      return;
    }
    setPeer(code); setPhase('outgoing');
    socket.emit('call:invite', { code });
  }, [socket, getMedia]);

  const accept = useCallback(async () => {
    try {
      await getMedia();
      socket.emit('call:accept');
    } catch {
      toastRef.current('Camera/mic blocked. Allow permission and try again.');
      socket.emit('call:decline'); cleanup();
    }
  }, [socket, getMedia, cleanup]);

  const decline = useCallback(() => { socket.emit('call:decline'); cleanup(); }, [socket, cleanup]);
  const end = useCallback(() => { socket.emit('call:end'); cleanup(); }, [socket, cleanup]);
  const reportBlock = useCallback(() => { socket.emit('call:report-block'); cleanup(); }, [socket, cleanup]);

  const toggleMute = useCallback(() => {
    const track = localRef.current?.getAudioTracks()[0];
    if (track) { track.enabled = !track.enabled; setMuted(!track.enabled); }
  }, []);
  const toggleCam = useCallback(() => {
    const track = localRef.current?.getVideoTracks()[0];
    if (track) { track.enabled = !track.enabled; setCamOff(!track.enabled); }
  }, []);

  const value = {
    online, phase, peer, muted, camOff, seconds, localStream, remoteStream,
    busy: phase !== 'idle', call, accept, decline, end, reportBlock, toggleMute, toggleCam,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/* Incoming-call dialog + outgoing/in-call overlay. Render once in App. */
export function CallUI() {
  const c = useCall();
  const remoteRef = useRef(null);
  const localVideoRef = useRef(null);

  useEffect(() => {
    if (remoteRef.current && c.remoteStream) remoteRef.current.srcObject = c.remoteStream;
  }, [c.remoteStream, c.phase]);
  useEffect(() => {
    if (localVideoRef.current && c.localStream) localVideoRef.current.srcObject = c.localStream;
  }, [c.localStream, c.phase]);

  if (c.phase === 'idle') return null;

  if (c.phase === 'incoming') {
    return (
      <Dialog>
        <h2>📹 Video call</h2>
        <p>Your friend <code>{c.peer}</code> is calling you.</p>
        <p className="small">18+ only. Never share personal details. You can report &amp; block during the call.</p>
        <div className="stack">
          <button className="primary" onClick={c.accept}>Accept</button>
          <button className="btn bad" onClick={c.decline}>Decline</button>
        </div>
      </Dialog>
    );
  }

  return (
    <div className="callui" role="dialog" aria-label="Video call">
      {c.remoteStream
        ? <video ref={remoteRef} className="call-remote" autoPlay playsInline />
        : <div className="call-waiting"><div className="spinner" /><p>Calling <code>{c.peer}</code>…</p></div>}
      <video ref={localVideoRef} className="call-local" autoPlay playsInline muted />
      <div className="call-top">
        <span className="pill"><span className="dot" />{c.peer}</span>
        <span className="pill">{c.phase === 'active' ? fmt(c.seconds) : 'Ringing…'}</span>
      </div>
      <div className="call-controls">
        <button className="chip" onClick={c.toggleMute}>{c.muted ? '🔇 Unmute' : '🎙️ Mute'}</button>
        <button className="chip" onClick={c.toggleCam}>{c.camOff ? '📷 Camera on' : '🚫 Camera off'}</button>
        <button className="chip bad" onClick={c.reportBlock}>Report &amp; block</button>
        <button className="call-end" onClick={c.end}>End call</button>
      </div>
      <p className="call-safety">18+ only · keep personal details private</p>
    </div>
  );
}
