# Ironclad Command - Architecture

## Overview

| Part     | Technology                     | Hosted on |
|----------|--------------------------------|-----------|
| Client   | React, Vite, Tailwind CSS      | Vercel    |
| Server   | Node.js, Express, Socket.io    | Render    |
| Database | PostgreSQL                     | Neon      |

## Request flow

    Browser -- /api/* --> Vercel rewrite --> Express (REST) --> Postgres
    Browser -- Socket.io (direct) ---------> Express (game)  --> Postgres

The rewrite in client/vercel.json makes API calls same-origin, so the session
cookie is first-party. Sessions are stored in Postgres.

## Code layout

- backend/server.js: Express, sessions, CORS and Socket.io setup.
- backend/sockets/gameSocket.js: matchmaking, toss, turns, draws, disconnects.
- backend/config/units.js: unit stats and pure rule functions.
- backend/routes/auth.js: accounts, leaderboard, profile, deck and feedback API.
- backend/utils/elo.js: rating calculation.
- backend/engine/actions.js: game actions shared by sockets and bots.
- backend/engine/botAI.js, botProfiles.js: how bots choose moves.
- backend/engine/counterDecks.js: the deck Tuk-Tuk uses against each player deck.
- backend/engine/matchmaking.js: rating window and bot join delay.
- backend/engine/replays.js: records matches and removes old replays.
- backend/engine/botBalance.js: keeps bot ratings in range.
- client/src/App.jsx: screen state machine (no router).
- client/src/components: screens and battle UI.
- client/src/config/unitMeta.js: client copy of unit data, updated by hand.
- client/src/config/almanac.js: Almanac page data, checked against units.js
  by backend/test-almanac.js.
- client/src/config/creator.js: About the Creator text and links.

## Match lifecycle

1. FIND_MATCH puts a player in the queue, which pairs close ratings or adds a
   bot. PLAY_BOT (`{ level }`) starts a practice match at once. An unknown
   level becomes Tuk-Tuk.
2. TOSS_START is sent. Both decks and player ratings are loaded.
3. Both send SUBMIT_GUESS. The server sends TOSS_RESULT, then GAME_STARTED
   after 3 seconds.
4. Each action is checked on the server. The server then sends the whole game
   object (STATE_UPDATED) and a log entry (LOG_ENTRY).
5. When the match ends, ratings, history and the replay are saved, then
   GAME_OVER or GAME_DRAW is sent.

## Server state

Live matches are kept in memory: the queue, pending tosses, active games, and
per-room maps for logs, repeated positions, draw offers, disconnect timers and
pending Protector choices. Timers are never stored inside the game object,
because that object is sent to clients. A server restart loses live matches.

## Socket events

Client to server:

- FIND_MATCH, CANCEL_MATCH, PLAY_BOT, SUBMIT_GUESS
- MOVE_UNIT, ATTACK_UNIT, USE_ABILITY, CHOOSE_ABSORB, END_TURN
- RESIGN, OFFER_DRAW, RESPOND_DRAW, REJOIN_GAME
- LIST_GAMES (`{}`): requests up to 20 live, non-practice matches.
- SPECTATE_GAME (`{ roomId }`): joins a live match room to watch only.
- STOP_SPECTATING (`{}`): leaves the currently spectated match room.

Server to client:

- TOSS_START, TOSS_RESULT, GAME_STARTED, STATE_UPDATED, LOG_ENTRY
- GAME_OVER, GAME_DRAW, MATCH_CANCELLED, REJOINED, REJOIN_FAILED
- OPPONENT_DISCONNECTED, OPPONENT_RECONNECTED
- DRAW_OFFERED, DRAW_DECLINED, DRAW_OFFER_EXPIRED, DRAW_OFFER_CANCELLED,
  DRAW_OFFER_REJECTED
- ABILITY_REJECTED, ABSORB_CHOICE_REQUIRED, ABSORB_CHOICE_RESOLVED,
  ABSORB_CHOICE_REJECTED
- GAMES_LIST (`{ games }`): returns `{ roomId, p1: { username, elo }, p2: { username, elo }, turnNumber }` entries.
- SPECTATE_STARTED (`{ roomId, gameState, log, playerInfo, pendingChoice }`): sends initial state and log to a spectator.
- SPECTATE_FAILED (`{ reason }`): sent when spectating is rejected (`in_a_match` or `not_found`).

## REST API

All paths start with /api/auth.

| Method | Path             | Purpose                 |
|--------|------------------|-------------------------|
| POST   | /signup          | Create an account (email optional in the API, required by the signup form) |
| POST   | /login           | Start a session; `username` may be a username or an email |
| POST   | /logout          | End the session         |
| GET    | /me              | Current user            |
| GET    | /leaderboard     | Top 50 players          |
| GET    | /profile/:userId | Stats for one player    |
| GET    | /profile/:userId/history | Last 10 matches, no auth (returns `{ success, matches }` with `id`, `playedAt`, `opponent`, `result`, `eloChange`, `eloAfter`, `hasReplay`) |
| GET    | /replay/:matchId | One recorded match, for logged-in players |
| GET    | /deck            | Saved or default deck   |
| PUT    | /deck            | Save a deck             |
| GET    | /socket-token    | Signed token for the game socket |
| POST   | /feedback        | Send a bug report or feedback |

## Database

- users: name, email (optional, unique ignoring capitals), password hash, ELO, wins, losses, draws, is_bot, bot_home_elo.
- match_history: both players, winner (empty for a draw), ELO before and change.
- match_replays: one row per recorded match. Kept while the match is in the
  last 10 of a real player in it. Practice matches are not recorded.
- user_decks: one row per user with three unit slots.
- session: login sessions, created automatically.
- feedback: user, type (bug or feedback), message (up to 2000 characters).

## Design decisions

- The server decides every move, so changing the client cannot break the rules.
- Rule functions are separate from socket code, so they can be tested without a
  running server.
- Live games stay in memory to avoid a database write on every action.
- A disconnected player gets a grace period and can rejoin the match.
- A guard stops the same match from being ended twice.

## Known limitations

- Client move highlights copy the server rules by hand.
- A database error while a match is ending can leave that match stuck.
- Email addresses are not verified, and there is no password reset.

## Security

- Socket identity: on every connect the client gets a signed token, valid for
  60 seconds, from GET /api/auth/socket-token. The server overwrites any userId
  sent in an event with the one in the token.
- Rate limits, kept in memory and cleared on restart: 10 failed logins per
  account per 5 minutes, 30 signups per 10 minutes in total, 5 feedback messages per user per hour,
  and 30 socket events per connection per 5 seconds.
- Debug events are in backend/sockets/debugEvents.js and are off in production.
