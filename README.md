# Let'sTalk

Anonymous 1-to-1 random stranger **text chat + mini games** — no signup, no profile.
Frontend: **React + Vite + one hand-written CSS file** ("sticker on dot-grid paper" design).
Backend: **Node + Express + Socket.IO**.

## Features

- Landing card with real online count, 18+ rules gate, scope: **Worldwide / Only Bangladesh**
- Anonymous matching, typing indicator, Seen, reply-to, emoji reactions
- **Next** (tap twice / Esc twice), End chat, Report, Block, strikes + temporary bans + appeal
- Message filter (phones, emails, links, socials, banned words → `***`)
- **Games with your stranger** (invite → accept): 🎨 Scribble, 😈 Truth or Dare, 🤔 Would You Rather, ❌ Tic-Tac-Toe
- Friend codes, save chat as picture, dark/light theme, sound + browser alerts
- **Video calling between friends** (WebRTC, peer-to-peer): online dot + 📹 Call on the Friends tab
- **Same navigation everywhere:** bottom tab bar on phones, the same bar as a left rail on laptop/desktop

## Video calling (friends only)

When two people become friends, the Friends tab shows who is **online** and a
**📹 Call** button. Calls are 1-to-1 WebRTC: audio/video go peer-to-peer and
never touch the server, which only relays invite/accept/decline/end and the
offer/answer/ICE signaling between the two paired friends. In-call controls:
mute, camera on/off, call timer, end call, and report & block.

- **Both friends must be online** at the same time; offline/busy/declined/
  no-answer (30s ring) are handled with a message.
- **HTTPS is required** for camera/mic in browsers (Render provides it);
  `http://localhost` also works for local testing.
- A public Google **STUN** server is used to find a direct path. On strict /
  symmetric NATs (some mobile networks) a direct path may fail — for reliable
  public calling, add a **TURN** server (e.g. coturn, Twilio, Metered) to the
  `iceServers` list in `client/src/call.jsx`.
- **18+ safety:** calls are friends-only (never random strangers), keep
  personal details private, and report & block is available during a call.

## Run locally (step 1)

You need Node.js 18 or newer.

```bash
cd Let-sTalk
npm install
npm run dev
```

`npm run dev` runs both together: the Express/Socket.IO server on
http://localhost:3000 and the Vite React dev server on
http://localhost:5173 (it proxies `/api` and `/socket.io` to :3000, with
hot reload). Open http://localhost:5173 in **two browser windows** (or
phone + laptop) to test matching: Start chatting → tick 18+ → both
windows pair up.

Production build (what Render runs):

```bash
npm run build   # builds the React app into client/dist
npm start       # node server.js serves client/dist + API + sockets on :3000
```

## Launch step by step

### Step 2 — Put it on GitHub

```bash
git init
git add .
git commit -m "Let'sTalk"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/lets-talk.git
git push -u origin main
```

(Create the empty repository on github.com first. `node_modules/` and `.env`
are already ignored.)

### Step 3 — Deploy on Render (frontend + backend together)

One Render **Web Service** serves everything — no separate frontend deploy.

1. Go to https://render.com → **New → Web Service** → connect your GitHub repo.
2. Settings:
   - **Runtime:** Node
   - **Build command:** `npm install && npm run build`
   - **Start command:** `npm start`
   - **Instance type:** Free to start (it sleeps when idle; upgrade before real traffic)
3. **Environment variables** (Render → Environment):
   - `NODE_ENV` = `production`
   - `BAN_MINUTES` = `60` (optional)
   - `MAX_STRIKES` = `6` (optional)
   - Do **not** set `PORT` — Render provides it automatically.
4. Deploy. Your site will be live at `https://your-service.onrender.com`.
5. Every `git push` to `main` auto-deploys the update.

> Socket.IO needs a host that keeps connections open. Render, Railway, Fly.io
> and a small VPS all work. Plain static hosts (GitHub Pages, Netlify static)
> do **not** — there is no server for matching there.

### Step 4 — Custom domain

1. Buy a domain (e.g. from Cloudflare, Namecheap, or a `.bd` registrar).
2. Render → your service → **Settings → Custom Domains → Add** your domain.
3. At your DNS provider, add the CNAME/A records Render shows you.
4. Wait for DNS + the free HTTPS certificate Render issues automatically.

### Step 5 — Before public launch (important)

This foundation keeps everything **in memory**: online users, queue, blocks,
strikes, bans, reports and form submissions reset when the server restarts,
and it only works on **one** server instance. Before inviting the public:

1. **Database** — move bans/blocks/reports/feedback to Postgres (Render has a
   free Postgres) or MongoDB Atlas, so they survive restarts.
2. **Moderation** — expand the banned-word list in `server.js`
   (`BANNED_WORDS`), add Bangla/Banglish terms, and actually read reports:
   today they only print to the server log (`[report]` / `[inbox]`).
   Wire help/feedback/appeal forms to your email.
3. **Rate limiting & bot check** — add per-IP connection/message limits and a
   bot check (e.g. Cloudflare Turnstile) on the Start button.
4. **Scaling** — if you run more than one instance, Socket.IO needs the Redis
   adapter so matching works across servers.
5. **Legal/safety** — review Terms/Privacy text, set a real contact email,
   and keep the 18+ gate. Anonymous chat attracts abuse; plan who reviews
   reports and how fast.

## Project structure

```
server.js                 # Express + Socket.IO: matching, chat, filter, bans, game relay
client/src/
├── main.jsx / App.jsx    # providers, tab shell + bottom nav / side rail
├── chat.jsx              # ChatProvider: ALL socket state (chat, invites, game on/off)
├── call.jsx              # CallProvider + CallUI: friend presence + WebRTC video calls
├── settings.jsx          # theme / sound / alerts / toast
├── index.css             # the whole design system (tokens, layout, components)
├── components/           # Icon (SVG set + Logo), Dialog
├── games/                # Scribble, Cards (Truth or Dare + Would You Rather), Ttt, useGame hook
├── pages/                # Chat, Games, Friends, More, Info (help/feedback/terms/privacy/safety)
└── lib/                  # socket.js, storage.js
```

### Adding a game
1. Add its id to `GAMES` in `server.js`.
2. Write a component using `useGame('id', onMessage)` → `{ first, send, stop }`.
3. Register it in `GAMES` in `client/src/pages/Games.jsx`.

## Environment variables

| Variable      | Default | Meaning                                   |
|---------------|---------|-------------------------------------------|
| `PORT`        | `3000`  | Port to listen on (Render sets this)      |
| `MAX_STRIKES` | `6`     | Strikes before a temporary ban            |
| `BAN_MINUTES` | `60`    | Temporary ban length                      |
| `CORS_ORIGIN` | _(empty)_ | Comma-separated allowed origins, only if the frontend is hosted elsewhere |
