# Ironclad Command
### Tactical 3v3 Mech Squad Warfare

A real-time, turn-based multiplayer tactics game. Build a 3-unit deck, get
matched with another player and fight on an 11x11 board. The server checks
every move, and results feed an ELO leaderboard.

**Play it:** https://ironclad-command.vercel.app
(The first request can take 30-60 seconds while the free server wakes up.)

---

## Table of Contents

1. [Overview](#overview)
2. [Documentation](#documentation)
3. [Features](#features)
4. [Tech Stack](#tech-stack)
5. [How to Play](#how-to-play)
6. [Folder Structure](#folder-structure)
7. [Local Setup](#local-setup)
8. [Environment Variables](#environment-variables)
9. [Database](#database)
10. [Testing](#testing)
11. [Deployment](#deployment)
12. [Development Journey](#development-journey)
13. [Bugs Faced & How They Were Fixed](#bugs-faced--how-they-were-fixed)
14. [Ideation & Design Decisions](#ideation--design-decisions)
15. [Future Scope](#future-scope)
16. [Author](#author)

---

## Overview

Year 2104. After the Mechanical Schism, rogue commanders duel in tactical
combat arenas. Two players are paired from a live queue, decide who starts
with a number-guessing toss, then battle with squads of three mechs.

I built it end to end: database, REST API, WebSocket game server and React
client.

---

## Documentation

- [Game Rules](docs/GAME_RULES.md): rules, units, draws and ratings.
- [Unit Almanac](docs/ALMANAC.md): how to use and counter each unit.
- [Architecture](docs/ARCHITECTURE.md): request flow, socket events, database.

---

## Features

- Accounts with hashed passwords and sessions that survive a refresh.
- Real-time matchmaking and a transparent toss for the first turn.
- Six unit types: Assault, Sniper, Support, Suicide Bomber, Doctor, Protector.
- Deck builder: pick 3 different units, saved to your account.
- 11x11 board with 3 Action Points per turn.
- Abilities: detonate, heal and revive, and a shield that absorbs attacks.
- Draws by agreement, inactivity, repetition, no legal moves or mutual
  destruction.
- Draw offers and resigning.
- Disconnect grace period with rejoin on refresh.
- Move history and unit details during the match.
- ELO ratings, leaderboard and player profiles.

---

## Tech Stack

- **Client:** React, Vite, Tailwind CSS, Socket.io client, Oxlint
- **Server:** Node.js, Express, Socket.io, bcryptjs, express-session,
  connect-pg-simple
- **Database:** PostgreSQL on Neon
- **Hosting:** Vercel (client) and Render (server)

---

## How to Play

1. Sign up or log in.
2. Optional: open **My Profile** and save a deck.
3. Click **Find Match** and guess a number from 1 to 100.
4. On your turn, click one of your mechs, then a highlighted tile or enemy.
   Use the **Ability** button for the Bomber and Doctor.
5. Destroy all enemy mechs to win.

---

## Folder Structure

    ironclad-command/
      backend/
        config/        db.js, units.js (unit data and rules)
        routes/        auth.js (REST API)
        sockets/       gameSocket.js (matches)
        utils/         elo.js
        test-*.js      test scripts
        schema.sql
        server.js
      client/
        src/
          api/         REST helpers
          components/  screens and battle UI
          config/      unitMeta.js
          App.jsx      screen state machine
          socket.js
        vercel.json
      docs/            GAME_RULES.md, ALMANAC.md, ARCHITECTURE.md

---

## Local Setup

### Prerequisites
- Node.js (v18+ recommended)
- A PostgreSQL database (e.g., a free Neon.tech project)

### 1. Clone the repository
```bash
git clone <your-repo-url>
cd ironclad-command
```

### 2. Backend setup
```bash
cd backend
npm install
```
Create a `.env` file in `backend/` (see [Environment Variables](#environment-variables) below).

Run the schema against your PostgreSQL database (paste `schema.sql` into your database's SQL editor, or use `psql`).

Start the backend:
```bash
node server.js
```
The server runs on `http://localhost:5000` by default.

### 3. Frontend setup
Open a new terminal:
```bash
cd client
npm install
```
Create a `.env` file in `client/` (see below).

Start the frontend:
```bash
npm run dev
```
The app runs on `http://localhost:5173` by default.

### 4. Play
Open two browser windows (one normal, one incognito) at `http://localhost:5173`, sign up two accounts, and find a match against yourself to test.

---

## Environment Variables

### backend/.env

PORT=5000
NODE_ENV=development
DATABASE_URL=postgresql://<user>:<password>@<host>/<database>?sslmode=require
JWT_SECRET=your_secret_key_here
SESSION_SECRET=your_session_secret_here


### client/.env

VITE_SOCKET_URL=http://localhost:5000
VITE_API_URL=http://localhost:5000/api


---

## Deployment

**Live demo:** https://ironclad-command.vercel.app

| Layer | Platform | URL |
|---|---|---|
| Database | Neon.tech (serverless PostgreSQL) | n/a |
| Backend (Express + Socket.io) | Render (free tier) | https://ironclad-command.onrender.com |
| Frontend (React/Vite) | Vercel | https://ironclad-command.vercel.app |

> **Cold-start note:** the backend runs on Render's free tier, which spins down after inactivity. The first request after a quiet period can take 30-60 seconds. If login seems slow the first time, just wait a moment.

**How requests flow in production**
- The frontend calls the API at the relative path `/api`. A rewrite rule in `client/vercel.json` forwards `/api/*` to the Render backend, so the browser sees API calls as same-origin and the session cookie is first-party (this keeps login working even in incognito and browsers that block third-party cookies).
- Socket.io connects directly to the Render backend (`VITE_SOCKET_URL`), since WebSockets are not proxied through the rewrite.
- The backend trusts Render's proxy (`trust proxy`) so secure cookies work behind HTTPS termination.

**Production environment variables**

| Where | Variable | Value |
|---|---|---|
| Render | `DATABASE_URL` | Neon direct connection string |
| Render | `SESSION_SECRET`, `JWT_SECRET` | long random strings |
| Render | `NODE_ENV` | `production` |
| Render | `FRONTEND_URL` | `https://ironclad-command.vercel.app` (no trailing slash) |
| Vercel | `VITE_API_URL` | `/api` |
| Vercel | `VITE_SOCKET_URL` | `https://ironclad-command.onrender.com` |

Vite variables are baked in at build time, so Vercel must be redeployed after changing them.

---

## Development Journey

This project was built incrementally, commit by commit, following a deliberately modular approach to catch bugs early rather than debugging a large tangle of code at the end:

1. Project scaffolding and Git setup
2. Backend server foundation (Express + Socket.io skeleton)
3. Database schema design and ELO calculator (unit tested in isolation)
4. PostgreSQL connection to Neon, verified with a dedicated test route before building on top of it
5. Authentication routes (signup/login) with bcrypt password hashing, tested via curl before frontend integration
6. Socket.io game logic (matchmaking, movement, combat, ELO resolution), tested with a standalone Socket.io client script before touching the UI
7. React + Vite + Tailwind frontend scaffolding, with a color-palette sanity check before building real screens
8. Login/Signup screen wired to the backend
9. Real-time matchmaking screen
10. The full tactical battle grid — movement, attacks, health bars, turn HUD
11. Session persistence (so refreshing doesn't log you out) and a proper Home dashboard
12. Global leaderboard and detailed player profile screens
13. UI/UX bug fixes (see below)
14. Pre-match toss feature for determining first turn

At each stage, changes were verified with real output (server logs, curl responses, or live two-browser-window tests) before moving forward, rather than trusting that generated code worked without proof.

---

## Bugs Faced & How They Were Fixed

Building this project surfaced a number of real-world engineering problems:

**Windows file encoding corruption**
Early file-creation commands (`echo. > file.js` in PowerShell) silently wrote UTF-16 BOM-prefixed files, causing `SyntaxError: Invalid or unexpected token` on the very first line. Fixed by explicitly deleting and recreating files with clean UTF-8 encoding rather than patching around the corruption.

**Accidentally committed `node_modules`**
An early commit tracked the entire `node_modules` directory before `.gitignore` was correctly in place. Fixed with `git rm -r --cached` to untrack the folder without deleting it locally, followed by a clean `.gitignore`.

**CORS blocking all API requests**
The frontend (`localhost:5173`, Vite's default port) was rejected by a backend CORS policy hardcoded to `localhost:3000`. Fixed by aligning the CORS origin. A second, subtler issue followed: requests using `credentials: 'include'` (required for session cookies) were still blocked because the server's CORS config didn't set `credentials: true` — browsers require both sides to explicitly agree to credentialed cross-origin requests.

**Neon/PostgreSQL SSL handshake failure**
`pg` repeatedly threw `"The server does not support SSL connections"` despite a correctly formatted connection string. Root-caused through a bare-bones isolated connection script (bypassing Express entirely) to rule out application-level bugs. The fix required switching from Neon's pooled connection string to its direct connection string, simplifying the `ssl` option to `'require'`, and removing the `channel_binding=require` parameter, which an older `pg` version didn't handle correctly.

**A poisoned terminal environment variable**
A one-off `set DATABASE_URL=...` command in a Windows terminal silently overrode the `.env` file's value for the rest of that terminal session (environment variables take priority over `.env` by default), causing every subsequent fix to appear not to work. Diagnosed by testing in a completely fresh terminal window.

**Data shape mismatches between backend and frontend**
The initial battle grid component assumed a nested `unit.position.x/y` and `unit.ownerUserId` shape, and expected `STATE_UPDATED` events to arrive wrapped in a `.gameState` property. The actual backend sent flat `unit.x/y`, `unit.owner`, and an unwrapped game object. Fixed by cross-referencing the actual Socket.io emit calls in the backend against the frontend's assumptions.

**"Play Again" pairing players with a ghost opponent**
After finishing a match and clicking Play Again, players were sometimes matched into a broken game with no real opponent. Root cause: React's `StrictMode` (enabled by default in Vite's React template) intentionally double-invokes effects in development, causing `FIND_MATCH`/`CANCEL_MATCH` Socket.io events to fire twice in rapid succession and corrupt the shared in-memory matchmaking queue. Fixed by removing `StrictMode` and hardening the backend queue-cleanup logic to filter out stale or duplicate entries before matching.

**White page background bleeding through on scroll**
Pages taller than the viewport (e.g., the leaderboard) revealed the browser's default white background below the themed content, because only individual components set a dark background rather than the root HTML/body. Fixed with global `html`, `body`, and `#root` background rules in the global stylesheet.

**Incomplete toss feature implementation**
An early attempt to add the pre-match toss feature resulted in mismatched event names between frontend and backend (`SUBMIT_GUESS` vs `SUBMIT_TOSS`), a completely different Rock-Paper-Scissors-style mechanic being built instead of the intended number-guessing toss, and a JSX syntax error from a stray character. Fixed by discarding the incorrect implementation and rebuilding all four affected files from an exact, verified specification, confirming each file's contents individually before integration testing.

**Cross-site session cookies in production**
With the frontend on Vercel and the API on Render, the session cookie was a third-party cookie, which browsers increasingly block (especially in incognito). Fixed by proxying `/api/*` through a Vercel rewrite so the cookie is first-party, enabling `trust proxy` on the backend, and setting the cookie to `secure` in production with `httpOnly` and `sameSite: lax`.

**CORS origin mismatch from a trailing slash**
A `FRONTEND_URL` ending in `/` never matches the browser's `Origin` header, which silently breaks every credentialed request. The backend now normalizes the value by stripping trailing slashes before using it for CORS and Socket.io.

**App stuck on "Loading..." when the backend is unreachable**
The initial session check had no error handling, so a failed request (for example during a Render cold start) left the app on the loading screen forever. Added `.catch` and `.finally` so the app always falls through to the login screen.

---

## Ideation & Design Decisions

- **Server-authoritative architecture**: all combat and movement rules are validated on the server, not the client, so a modified client cannot cheat — a deliberate choice mirroring how real multiplayer games are built.
- **In-memory game state**: active matches are held in server memory rather than the database for performance (a database write on every single move/attack would add unnecessary latency); only final match results are persisted.
- **ELO over a simpler win/loss counter**: chosen to give matches long-term competitive stakes and make the leaderboard meaningful, rather than just counting wins.
- **The toss mechanic**: added specifically to remove any perceived unfairness in who gets the first-move advantage, while keeping the mechanism transparent (both guesses are always revealed) rather than a hidden coin-flip.
- **Screen-based state machine in the frontend** (`home` / `matchmaking` / `toss` / `battle` / `gameover` / `leaderboard` / `profile`) rather than a routing library, since the entire app is a single continuous session flow with no need for shareable URLs per screen.

---

## Future Scope

### Deck-Building System
Players select a custom 3-unit deck from a pool of 6 unit types before matchmaking, adding a strategic layer before combat even begins.

**Board expansion**: grid size increases from 5x5 to 11x11 to accommodate the larger unit roster and more tactical positioning. Fixed spawn columns per squad (e.g., columns 1, 6, and 11).

**New unit types (alongside the existing Assault, Sniper, Support):**

- **Doctor** — no combat power; can move and heal. Each heal restores 50% of a target's max HP, limited to 3 heals total before becoming useless. If an ally is fully dead, reviving it requires 2 consecutive heals in a row and brings it back at full health only (cannot revive to half health).
- **Protector** — absorbs the first 3 attacks directed at the team and dies after; while alive, the Protector's ability determines whether other units can be targeted at all (exact targeting rules to be finalized).
- **Sniper (revised)** — retains long range but is limited to 6 total shots; once out of ammo, can only make short-range attacks at reduced damage.
- **Suicide Bomber** — detonates on command, dealing damage to any unit (ally or enemy) directly adjacent (up/down/left/right), then is destroyed itself.

**Tie/draw resolution**: a formal draw condition for cases with no clear winner (e.g., mutual destruction from a bomber's blast, or a stalemate between units with no offensive capability), including an ELO adjustment formula for drawn matches.

**Disconnect Handling**
Currently, if a player disconnects or closes their tab mid-match, their opponent is left stuck in an unresponsive game with no way to proceed. Planned fix: detect mid-game disconnects via Socket.io's `disconnect` event, start a short grace-period timer (e.g., 30-60 seconds) to allow for reconnection, and if the player doesn't return in time, automatically award the win to the remaining player, update their ELO/stats accordingly, and clean up the abandoned match from server memory.

### Other Future Ideas
- Spectator mode for watching ongoing matches
- Match history log with replay of past games
- Matchmaking by ELO range (currently first-come-first-served)
- Mobile-responsive layout improvements
- In-game chat between matched players
- Rate limiting and additional server-side abuse protection ahead of public deployment

---

## Author

Built by Mridul Jha(GitHub: Loki-Snape)