const { calculateElo } = require('../utils/elo');
const pool = require('../config/db');
const { UNIT_TYPES, createUnit, DEFAULT_SQUAD, validateDeck, getAbility, getThreatRange, hasHealTarget, planBlastAbsorption } = require('../config/units');
const { applyMove, applyAttack, applyHeal, applyEndTurn, applyDetonate, finishDetonation } = require('../engine/actions');
const { chooseAction, chooseAbsorb, wantsDraw } = require('../engine/botAI');
const { profileFor, BOT_LEVELS } = require('../engine/botProfiles');
const { findPair, botDelayMs } = require('../engine/matchmaking');
const { balanceBots } = require('../engine/botBalance');
const { counterDeck } = require('../engine/counterDecks');
const { verifySocketToken } = require('../utils/socketToken');
const { startReplay, addEntry, recordFrame, takeReplay, saveReplay } = require('../engine/replays');
const { createLimiter } = require('../utils/rateLimit');
const { debugEventsEnabled, registerDebugEvents } = require('./debugEvents');

// Local tests only: lets a socket without a token name its own userId. Ignored in production.
const ALLOW_TEST_SOCKETS = process.env.ALLOW_TEST_SOCKETS === 'true' && process.env.NODE_ENV !== 'production';
const IDENTITY_EVENTS = new Set(['FIND_MATCH', 'PLAY_BOT', 'REJOIN_GAME']);

let matchmakingQueue = [];
const pendingTosses = {};
const activeGames = {};
const userRooms = {};        // userId -> roomId (set when paired, cleared when the match ends or is cancelled)
const userSockets = {};      // userId -> latest socket.id
const disconnectTimers = {}; // roomId -> { [userId]: Timeout }. NEVER store timers inside the game object, because STATE_UPDATED serializes the game and Timeout objects are circular.
const disconnectDeadlines = {}; // roomId -> { [userId]: timestamp in ms when the grace period ends }
const endingRooms = new Set();
const GRACE_SECONDS = parseInt(process.env.DISCONNECT_GRACE_SECONDS, 10) || 45;

// Draw rules (Phase 2)
const GRID_SIZE = 11;
const NO_DAMAGE_TURN_LIMIT = 2 * GRID_SIZE; // 22 turns on 11x11. Re-tune after playtesting.
const IDLE_TURN_LIMIT = 4;   // A skips, B skips, A skips, B skips
const REPETITION_LIMIT = 5;  // same position, same player to move (5 so the mutual-skip rule fires first when players only press End Turn)
const positionCounts = {};   // roomId -> { [positionKey]: count }. NEVER store this inside the game object.
const gameLogs = {};         // roomId -> { turnNumber, nextId, entries }. NEVER store this inside the game object.
const MAX_LOG_ENTRIES = 300;
const playerInfos = {};      // roomId -> { [userId]: { elo, rank } }, a snapshot taken when the match is paired. NEVER store this inside the game object.
const pendingDrawOffers = {}; // roomId -> { from: userId, timer: Timeout }
const drawOfferStats = {};    // roomId -> { [userId]: { count: 0, blockedUntilOwnTurns: 0 } }
const DRAW_OFFER_TIMEOUT_MS = 30000;
const MAX_DRAW_OFFERS = 3;
const DRAW_OFFER_COOLDOWN_TURNS = 3;
const pendingChoices = {};    // roomId -> a detonation waiting for the defender to pick. NEVER store this inside the game object.
const botRooms = {};   // roomId -> { userId, username } of the bot. Never sent to clients.
const botTimers = {};  // roomId -> Timeout for the bot's next step

let practiceBotId = 0;  // Tuk-Tuk gets a new negative id for every practice match, so matches never clash
const ABSORB_CHOICE_SECONDS = parseInt(process.env.ABSORB_CHOICE_SECONDS, 10) || 20;
const LOCKED_WHILE_CHOOSING = new Set(['MOVE_UNIT', 'ATTACK_UNIT', 'END_TURN', 'USE_ABILITY', 'OFFER_DRAW', 'RESPOND_DRAW', 'DEBUG_SET_UNITS']);
const LAST = GRID_SIZE - 1;
const MID = Math.floor(GRID_SIZE / 2);
const P1_SPAWNS = [[0, 0], [MID, 0], [LAST, 0]];
const P2_SPAWNS = [[LAST, LAST], [MID, LAST], [0, LAST]];

function stopSpectating(socket) {
  if (!socket.data.spectating) return;
  socket.leave(socket.data.spectating);
  delete socket.data.spectating;
}

// Matches that can be watched. Practice matches are private.
// A match that is ending has no log any more, so it is left out.
function listLiveGames() {
  return Object.entries(activeGames)
    .filter(([roomId, game]) => !game.practice && !endingRooms.has(roomId) && gameLogs[roomId])
    .slice(0, 20)
    .map(([roomId, game]) => {
      const info = playerInfos[roomId] || {};
      const describe = (p) => ({ username: p.username, elo: info[p.userId]?.elo ?? null });
      return { roomId, p1: describe(game.players.p1), p2: describe(game.players.p2), turnNumber: gameLogs[roomId].turnNumber };
    });
}

function initGameSockets(io) {
  setInterval(() => matchTick(io), 500);
  io.use((socket, next) => {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    const who = verifySocketToken(token);
    if (who) {
      socket.data.userId = who.userId;
      socket.data.username = who.username;
      return next();
    }
    if (!token && ALLOW_TEST_SOCKETS) return next();
    next(new Error('unauthorized'));
  });
  io.on('connection', (socket) => {
    console.log('Socket connected:', socket.id);

    // Drops floods, and events without a payload object (a handler would crash on them).
    const events = createLimiter(30, 5000);
    socket.use(([event, payload], next) => {
      if (!events.hit('all')) return;
      if (event !== 'CANCEL_MATCH' && (!payload || typeof payload !== 'object')) return;
      next();
    });

    // The identity comes from the token, never from the payload.
    socket.use(([event, payload], next) => {
      if (socket.data.userId !== undefined && IDENTITY_EVENTS.has(event)) {
        if (!payload || typeof payload !== 'object') return;
        payload.userId = socket.data.userId;
        payload.username = socket.data.username;
      }
      next();
    });

    // While a defender is choosing, drop every event that would change the match. RESIGN still works.
    socket.use(([event, payload], next) => {
      if (LOCKED_WHILE_CHOOSING.has(event) && payload && pendingChoices[payload.roomId]) return;
      next();
    });

    socket.on('FIND_MATCH', ({ userId, username }) => {
      stopSpectating(socket);
      socket.userId = userId;
      socket.username = username;
      userSockets[userId] = socket.id;

      matchmakingQueue = matchmakingQueue.filter(p => {
        const stillConnected = io.sockets.sockets.get(p.socketId);
        return stillConnected && p.userId !== userId;
      });

      const now = Date.now();
      const entry = { socketId: socket.id, userId, username, elo: null, since: now, botAt: now + botDelayMs() };
      matchmakingQueue.push(entry);
      loadElo(userId).then((elo) => {
        entry.elo = elo;
        tryMatch(io);
      });
    });

    // Practice against a bot level: starts at once and is never saved to the database.
    socket.on('PLAY_BOT', ({ userId, username, level }) => {
      stopSpectating(socket);
      if (userRooms[userId]) return;
      socket.userId = userId;
      socket.username = username;
      userSockets[userId] = socket.id;
      matchmakingQueue = matchmakingQueue.filter(p => p.userId !== userId);
      startPractice(io, { socketId: socket.id, userId, username }, level);
    });

    socket.on('CANCEL_MATCH', () => {
      matchmakingQueue = matchmakingQueue.filter(p => p.socketId !== socket.id);
    });

    socket.on('SUBMIT_GUESS', ({ roomId, guess }) => {
      submitGuess(io, roomId, socket.userId, guess);
    });

    socket.on('MOVE_UNIT', ({ roomId, unitId, targetX, targetY }) => {
      const game = activeGames[roomId];
      if (!game || endingRooms.has(roomId)) return;
      const result = applyMove(game, socket.userId, { unitId, targetX, targetY });
      if (result) publishAction(io, roomId, game, result);
    });

    socket.on('ATTACK_UNIT', ({ roomId, attackerId, targetId }) => {
      const game = activeGames[roomId];
      if (!game || endingRooms.has(roomId)) return;
      const result = applyAttack(game, socket.userId, { attackerId, targetId });
      if (result) publishAction(io, roomId, game, result);
    });

    socket.on('END_TURN', ({ roomId }) => {
      const game = activeGames[roomId];
      if (!game || endingRooms.has(roomId)) return;
      finishTurn(io, roomId, game, socket.userId);
    });

    socket.on('RESIGN', ({ roomId }) => {
      const game = activeGames[roomId];
      if (!game || endingRooms.has(roomId)) return;
      const p1Id = game.players.p1.userId;
      const p2Id = game.players.p2.userId;
      if (socket.userId !== p1Id && socket.userId !== p2Id) return;
      const opponentId = socket.userId === p1Id ? p2Id : p1Id;
      endGame(io, roomId, game, opponentId, socket.userId, 'resign');
    });

    socket.on('OFFER_DRAW', ({ roomId }) => {
      const game = activeGames[roomId];
      if (!game || endingRooms.has(roomId)) return;
      const p1Id = game.players.p1.userId;
      const p2Id = game.players.p2.userId;
      if (socket.userId !== p1Id && socket.userId !== p2Id) return;
      const senderId = socket.userId;
      const senderStats = drawOfferStats[roomId]?.[senderId];
      if (!senderStats) return;

      if (senderStats.count >= MAX_DRAW_OFFERS) {
        socket.emit('DRAW_OFFER_REJECTED', { reason: 'limit' });
        return;
      }
      if (senderStats.blockedUntilOwnTurns > 0) {
        socket.emit('DRAW_OFFER_REJECTED', { reason: 'cooldown' });
        return;
      }

      const existing = pendingDrawOffers[roomId];
      if (existing) {
        if (existing.from !== senderId) {
          clearDrawOffer(roomId);
          endGameDraw(io, roomId, game, 'agreement');
        }
        return;
      }

      senderStats.count += 1;
      const timer = setTimeout(() => {
        if (!pendingDrawOffers[roomId] || pendingDrawOffers[roomId].from !== senderId) return;
        clearDrawOffer(roomId);
        senderStats.blockedUntilOwnTurns = DRAW_OFFER_COOLDOWN_TURNS;
        io.to(roomId).emit('DRAW_OFFER_EXPIRED');
      }, DRAW_OFFER_TIMEOUT_MS);
      pendingDrawOffers[roomId] = { from: senderId, timer };
      io.to(roomId).emit('DRAW_OFFERED', { from: senderId });
      botAnswerDraw(io, roomId, senderId);
    });

    socket.on('RESPOND_DRAW', ({ roomId, accept }) => {
      const game = activeGames[roomId];
      if (!game || endingRooms.has(roomId)) return;
      const p1Id = game.players.p1.userId;
      const p2Id = game.players.p2.userId;
      if (socket.userId !== p1Id && socket.userId !== p2Id) return;
      const offer = pendingDrawOffers[roomId];
      if (!offer || offer.from === socket.userId) return;

      if (accept === true) {
        clearDrawOffer(roomId);
        endGameDraw(io, roomId, game, 'agreement');
      } else {
        const offererId = offer.from;
        clearDrawOffer(roomId);
        if (drawOfferStats[roomId]?.[offererId]) {
          drawOfferStats[roomId][offererId].blockedUntilOwnTurns = DRAW_OFFER_COOLDOWN_TURNS;
        }
        io.to(roomId).emit('DRAW_DECLINED');
      }
    });

    socket.on('USE_ABILITY', ({ roomId, unitId, abilityId, target }) => {
      const game = activeGames[roomId];
      if (!game || endingRooms.has(roomId) || game.turn !== socket.userId) return;
      const unit = game.units.find(u => u.id === unitId && u.owner === socket.userId);
      if (!unit || unit.hp <= 0) return;
      const ability = getAbility(unit.type, abilityId);
      if (!ability || (abilityId !== 'detonate' && abilityId !== 'heal')) {
        socket.emit('ABILITY_REJECTED', { unitId, abilityId, reason: 'not_implemented' });
        return;
      }
      if (!target || !Number.isInteger(target.x) || !Number.isInteger(target.y)) {
        socket.emit('ABILITY_REJECTED', { unitId, abilityId, reason: 'bad_target' });
        return;
      }
      if (game.actionPoints < ability.cost) {
        socket.emit('ABILITY_REJECTED', { unitId, abilityId, reason: 'not_enough_ap' });
        return;
      }
      if (abilityId === 'heal') {
        const healResult = applyHeal(game, socket.userId, { unitId, target });
        if (!healResult) return;
        if (healResult.error) {
          socket.emit('ABILITY_REJECTED', { unitId, abilityId, reason: healResult.error });
          return;
        }
        publishAction(io, roomId, game, healResult);
        return;
      }
      const blast = applyDetonate(game, socket.userId, { unitId, target });
      if (!blast) return;
      if (blast.error) {
        socket.emit('ABILITY_REJECTED', { unitId, abilityId, reason: blast.error });
        return;
      }
      if (blast.needsChoice) {
        const { unit: bomber, result, plan, cost } = blast.needsChoice;
        requestAbsorbChoice(io, roomId, game, bomber, result, plan, cost);
        return;
      }
      publishAction(io, roomId, game, blast);
    });

    socket.on('CHOOSE_ABSORB', ({ roomId, unitIds } = {}) => {
      const pending = pendingChoices[roomId];
      const game = activeGames[roomId];
      if (!pending || !game || endingRooms.has(roomId)) return;
      if (socket.userId !== pending.defenderId) {
        socket.emit('ABSORB_CHOICE_REJECTED', { reason: 'not_defender' });
        return;
      }
      const bomber = game.units.find(u => u.id === pending.bomberId);
      const plan = planBlastAbsorption(game.units, bomber, pending.result.hits, unitIds);
      if (plan.needsChoice) {
        socket.emit('ABSORB_CHOICE_REJECTED', { reason: 'invalid_choice' });
        return;
      }
      finishAbsorbChoice(io, roomId, plan, false);
    });

    if (debugEventsEnabled()) registerDebugEvents(socket, { io, activeGames, endGameDraw });

    socket.on('REJOIN_GAME', ({ userId }) => {
      stopSpectating(socket);
      if (userId === undefined || userId === null) return;
      const roomId = userRooms[userId];
      const game = roomId ? activeGames[roomId] : null;
      if (!game) {
        socket.emit('REJOIN_FAILED', { reason: 'no_active_game' });
        return;
      }
      const p1Id = game.players.p1.userId;
      const p2Id = game.players.p2.userId;
      if (userId !== p1Id && userId !== p2Id) {
        socket.emit('REJOIN_FAILED', { reason: 'not_a_player' });
        return;
      }
      const otherId = userId === p1Id ? p2Id : p1Id;

      socket.userId = userId;
      socket.username = userId === p1Id ? game.players.p1.username : game.players.p2.username;
      userSockets[userId] = socket.id;
      socket.join(roomId);

      const timers = disconnectTimers[roomId];
      if (timers && timers[userId]) {
        clearTimeout(timers[userId]);
        delete timers[userId];
        if (disconnectDeadlines[roomId]) delete disconnectDeadlines[roomId][userId];
        socket.to(roomId).emit('OPPONENT_RECONNECTED', { userId });
        console.log('User', userId, 'rejoined room', roomId, 'grace timer cancelled');
      }

      let opponentDisconnected = null;
      const deadline = disconnectDeadlines[roomId] && disconnectDeadlines[roomId][otherId];
      if (deadline) {
        opponentDisconnected = { secondsLeft: Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) };
      }

      socket.emit('REJOINED', {
        roomId,
        gameState: game,
        opponentDisconnected,
        pendingDrawOffer: pendingDrawOffers[roomId] ? { from: pendingDrawOffers[roomId].from } : null,
        log: gameLogs[roomId] ? gameLogs[roomId].entries : [],
        playerInfo: playerInfos[roomId] || {},
        pendingChoice: choicePayload(roomId)
      });
    });

    socket.on('LIST_GAMES', () => {
      socket.emit('GAMES_LIST', { games: listLiveGames() });
    });

    socket.on('SPECTATE_GAME', ({ roomId }) => {
      stopSpectating(socket);
      const viewerId = socket.data.userId ?? socket.userId;
      if (userRooms[viewerId]) {
        socket.emit('SPECTATE_FAILED', { reason: 'in_a_match' });
        return;
      }
      if (!listLiveGames().some((g) => g.roomId === roomId)) {
        socket.emit('SPECTATE_FAILED', { reason: 'not_found' });
        return;
      }
      socket.join(roomId);
      socket.data.spectating = roomId;
      socket.emit('SPECTATE_STARTED', {
        roomId,
        gameState: activeGames[roomId],
        log: gameLogs[roomId].entries,
        playerInfo: playerInfos[roomId] || {},
        pendingChoice: choicePayload(roomId)
      });
    });

    socket.on('STOP_SPECTATING', () => {
      stopSpectating(socket);
    });

    socket.on('disconnect', () => {
      matchmakingQueue = matchmakingQueue.filter(p => p.socketId !== socket.id);
      console.log('Socket disconnected:', socket.id);

      const userId = socket.userId;
      if (userId === undefined) return;
      if (userSockets[userId] !== socket.id) return; // a newer socket exists for this user
      const roomId = userRooms[userId];
      if (!roomId) return;

      // Case A: disconnect during the toss -> cancel, no ELO change
      const toss = pendingTosses[roomId];
      if (toss) {
        io.to(roomId).emit('MATCH_CANCELLED', { reason: 'opponent_left_toss' });
        delete pendingTosses[roomId];
        delete playerInfos[roomId];
        delete userRooms[toss.players.p1.userId];
        delete userRooms[toss.players.p2.userId];
        console.log('Toss cancelled (disconnect) for room:', roomId);
        clearBot(roomId);
        return;
      }

      // Case B: disconnect mid-game -> grace period
      const game = activeGames[roomId];
      if (!game) return;
      if (!disconnectTimers[roomId]) disconnectTimers[roomId] = {};
      if (disconnectTimers[roomId][userId]) return;

      const otherId = game.players.p1.userId === userId ? game.players.p2.userId : game.players.p1.userId;

      // Both players gone -> cancel, no ELO change
      if (disconnectTimers[roomId][otherId]) {
        clearDisconnectTimers(roomId);
        clearDrawOffer(roomId);
        clearPendingChoice(roomId);
        delete positionCounts[roomId];
        delete gameLogs[roomId];
        takeReplay(roomId);
        delete playerInfos[roomId];
        delete drawOfferStats[roomId];
        delete activeGames[roomId];
        delete userRooms[userId];
        delete userRooms[otherId];
        io.to(roomId).emit('MATCH_CANCELLED', { reason: 'both_disconnected' });
        console.log('Match cancelled (both disconnected):', roomId);
        return;
      }

      clearDrawOffer(roomId);
      io.to(roomId).emit('DRAW_OFFER_CANCELLED');

      io.to(roomId).emit('OPPONENT_DISCONNECTED', { userId, secondsLeft: GRACE_SECONDS });
      console.log('Grace timer started for user', userId, 'in', roomId);
      disconnectTimers[roomId][userId] = setTimeout(() => {
        const g = activeGames[roomId];
        if (!g) return;
        console.log('Forfeit: user', userId, 'did not return, room', roomId);
        endGame(io, roomId, g, otherId, userId, 'forfeit');
      }, GRACE_SECONDS * 1000);
      if (!disconnectDeadlines[roomId]) disconnectDeadlines[roomId] = {};
      disconnectDeadlines[roomId][userId] = Date.now() + GRACE_SECONDS * 1000;
    });
  });
}

// The player's saved deck, or the default squad if there is none or it cannot be read.
async function loadDeck(userId) {
  try {
    const result = await pool.query('SELECT slot1, slot2, slot3 FROM user_decks WHERE user_id = $1', [userId]);
    const row = result.rows[0];
    const deck = row ? [row.slot1, row.slot2, row.slot3] : null;
    if (deck && validateDeck(deck).ok) return deck;
  } catch (error) {
    console.error('loadDeck error:', error.message);
  }
  return DEFAULT_SQUAD;
}

function buildSquad(deck, prefix, owner, spawns) {
  return deck.map((type, i) => createUnit(type, prefix + '_' + (i + 1), owner, spawns[i][0], spawns[i][1]));
}

async function loadPlayerInfo(roomId, userIds) {
  try {
    const info = {};
    for (const id of userIds) {
      const result = await pool.query(
        'SELECT elo_rating, (SELECT COUNT(*) + 1 FROM users u2 WHERE u2.elo_rating > users.elo_rating) AS rank FROM users WHERE id = $1',
        [id]
      );
      if (result.rowCount > 0) {
        info[id] = { elo: result.rows[0].elo_rating, rank: parseInt(result.rows[0].rank, 10) };
      }
    }
    if (pendingTosses[roomId] || activeGames[roomId]) playerInfos[roomId] = info;
  } catch (error) {
    console.error('loadPlayerInfo error:', error);
  }
}

// When an enemy Protector has fewer absorptions left than there are hits to absorb, this picks which hits get absorbed:
// the most damaged units (lowest HP) first. `plan` is a planBlastAbsorption result with needsChoice: true.
function autoAbsorbChoice(units, plan) {
  return plan.options
    .map((id) => units.find((u) => u.id === id))
    .sort((a, b) => a.hp - b.hp)
    .slice(0, plan.count)
    .map((u) => u.id);
}

function clearPendingChoice(roomId) {
  const pending = pendingChoices[roomId];
  if (pending) {
    clearTimeout(pending.timer);
    delete pendingChoices[roomId];
  }
}

// What clients are told about a pending choice (also sent in REJOINED), or null.
function choicePayload(roomId) {
  const pending = pendingChoices[roomId];
  const game = activeGames[roomId];
  if (!pending || !game) return null;
  return {
    roomId,
    defenderId: pending.defenderId,
    count: pending.count,
    options: pending.options.map((id) => {
      const u = game.units.find((x) => x.id === id);
      return { unitId: u.id, unitType: u.type, hp: u.hp, maxHp: u.maxHp };
    }),
    secondsLeft: Math.max(0, Math.ceil((pending.deadline - Date.now()) / 1000))
  };
}

// Pauses a detonation: nothing is applied until the defender chooses or the time runs out.
function requestAbsorbChoice(io, roomId, game, unit, result, plan, cost) {
  const protector = game.units.find((u) => u.id === plan.protectorId);
  const timer = setTimeout(() => {
    const pending = pendingChoices[roomId];
    const g = activeGames[roomId];
    if (!pending || !g || endingRooms.has(roomId)) return;
    const bomber = g.units.find((u) => u.id === pending.bomberId);
    const autoPlan = planBlastAbsorption(g.units, bomber, pending.result.hits, autoAbsorbChoice(g.units, pending));
    finishAbsorbChoice(io, roomId, autoPlan, true);
  }, ABSORB_CHOICE_SECONDS * 1000);
  pendingChoices[roomId] = {
    defenderId: protector.owner,
    bomberId: unit.id,
    result,
    cost,
    options: plan.options,
    count: plan.count,
    timer,
    deadline: Date.now() + ABSORB_CHOICE_SECONDS * 1000
  };
  io.to(roomId).emit('ABSORB_CHOICE_REQUIRED', choicePayload(roomId));
  botAnswerChoice(io, roomId, protector.owner);
}

function finishAbsorbChoice(io, roomId, plan, auto) {
  const pending = pendingChoices[roomId];
  const game = activeGames[roomId];
  const bomber = game.units.find((u) => u.id === pending.bomberId);
  clearPendingChoice(roomId);
  io.to(roomId).emit('ABSORB_CHOICE_RESOLVED', { roomId, defenderId: pending.defenderId, absorbedIds: plan.absorbedIds, auto });
  publishAction(io, roomId, game, finishDetonation(game, bomber, pending.result, plan, pending.cost));
}

async function loadElo(userId) {
  try {
    const result = await pool.query('SELECT elo_rating FROM users WHERE id = $1', [userId]);
    if (result.rowCount > 0) return result.rows[0].elo_rating;
  } catch (error) {
    console.error('loadElo error:', error.message);
  }
  return 1200;
}

function startToss(io, a, b) {
  const p1 = { userId: a.userId, username: a.username };
  const p2 = { userId: b.userId, username: b.username };
  const roomId = `room_${p1.userId}_${p2.userId}_${Date.now()}`;
  userRooms[p1.userId] = roomId;
  userRooms[p2.userId] = roomId;
  for (const entry of [a, b]) {
    const joined = io.sockets.sockets.get(entry.socketId);
    if (joined) joined.join(roomId);
  }
  pendingTosses[roomId] = { players: { p1, p2 }, guesses: {}, decks: Promise.all([loadDeck(p1.userId), loadDeck(p2.userId)]) };
  loadPlayerInfo(roomId, [p1.userId, p2.userId]);
  io.to(roomId).emit('TOSS_START', { roomId, players: { p1, p2 } });
  console.log('Toss started for room:', roomId);
  return roomId;
}

function tryMatch(io) {
  let pair = findPair(matchmakingQueue, Date.now());
  while (pair) {
    const [a, b] = pair;
    matchmakingQueue = matchmakingQueue.filter(p => p !== a && p !== b);
    startToss(io, a, b);
    pair = findPair(matchmakingQueue, Date.now());
  }
}

function matchTick(io) {
  tryMatch(io);
  const now = Date.now();
  for (const entry of matchmakingQueue) {
    if (entry.elo !== null && !entry.joining && now >= entry.botAt) joinBot(io, entry);
  }
}

// Pairs a waiting player with one of the three free bots closest to their rating.
async function joinBot(io, entry) {
  entry.joining = true;
  try {
    const busy = Object.keys(userRooms).map(Number).filter(Number.isInteger);
    const result = await pool.query(
      'SELECT id, username FROM users WHERE is_bot AND NOT (id = ANY($1::int[])) ORDER BY ABS(elo_rating - $2) LIMIT 3',
      [busy, entry.elo]
    );
    if (!matchmakingQueue.includes(entry)) return;
    const free = result.rows.filter((row) => !userRooms[row.id]);
    if (free.length === 0) return;
    const bot = free[Math.floor(Math.random() * free.length)];
    matchmakingQueue = matchmakingQueue.filter(p => p !== entry);
    const roomId = startToss(io, entry, { userId: bot.id, username: bot.username });
    botRooms[roomId] = { userId: bot.id, username: bot.username };
    botTimers[roomId] = setTimeout(() => {
      submitGuess(io, roomId, bot.id, 1 + Math.floor(Math.random() * 100));
    }, 1500 + Math.random() * 2500);
  } catch (error) {
    console.error('joinBot error:', error.message);
  } finally {
    entry.joining = false;
    entry.botAt = Date.now() + 5000;
  }
}

function randomDeck() {
  return Object.keys(UNIT_TYPES).sort(() => Math.random() - 0.5).slice(0, DEFAULT_SQUAD.length);
}

function startPractice(io, human, level) {
  practiceBotId -= 1;
  const bot = { userId: practiceBotId, username: BOT_LEVELS.includes(level) ? level : 'Tuk-Tuk' };
  const roomId = startToss(io, human, bot);
  pendingTosses[roomId].practice = true;
  const humanDeck = loadDeck(human.userId);
  // Only the boss level looks at your deck.
  const botDeck = bot.username === 'Tuk-Tuk' ? humanDeck.then(counterDeck) : randomDeck();
  pendingTosses[roomId].decks = Promise.all([humanDeck, botDeck]);
  botRooms[roomId] = bot;
  botTimers[roomId] = setTimeout(() => {
    submitGuess(io, roomId, bot.userId, 1 + Math.floor(Math.random() * 100));
  }, 500);
}

// A practice match ends without touching ELO, stats or match history.
function closePractice(roomId, game) {
  delete activeGames[roomId];
  delete userRooms[game.players.p1.userId];
  delete userRooms[game.players.p2.userId];
  endingRooms.delete(roomId);
}

async function submitGuess(io, roomId, userId, guess) {
  const toss = pendingTosses[roomId];
  if (!toss || toss.resolving) return;
  toss.guesses[userId] = Math.max(1, Math.min(100, parseInt(guess, 10) || 1));
  const p1Id = toss.players.p1.userId;
  const p2Id = toss.players.p2.userId;
  if (toss.guesses[p1Id] === undefined || toss.guesses[p2Id] === undefined) return;

  const target = Math.floor(Math.random() * 100) + 1;
  const p1Diff = Math.abs(toss.guesses[p1Id] - target);
  const p2Diff = Math.abs(toss.guesses[p2Id] - target);
  let winnerId;
  if (p1Diff < p2Diff) winnerId = p1Id;
  else if (p2Diff < p1Diff) winnerId = p2Id;
  else winnerId = Math.random() < 0.5 ? p1Id : p2Id;

  toss.resolving = true;
  const [p1Deck, p2Deck] = await toss.decks;
  if (pendingTosses[roomId] !== toss) return; // cancelled while the decks were loading

  activeGames[roomId] = {
    players: toss.players,
    turn: winnerId,
    actionPoints: 3,
    units: [
      ...buildSquad(p1Deck, 'p1', p1Id, P1_SPAWNS),
      ...buildSquad(p2Deck, 'p2', p2Id, P2_SPAWNS)
    ],
    actionsThisTurn: 0,
    damageThisTurn: false,
    idleTurns: 0,
    turnsSinceDamage: 0,
    noDamageLimit: NO_DAMAGE_TURN_LIMIT,
    gridSize: GRID_SIZE,
    practice: toss.practice === true
  };
  recordPosition(roomId, activeGames[roomId]);
  gameLogs[roomId] = { turnNumber: 1, nextId: 1, entries: [] };
  if (!toss.practice) startReplay(roomId, activeGames[roomId]);
  addLog(io, roomId, { type: 'turn', player: winnerId });
  recordFrame(roomId, activeGames[roomId]);
  drawOfferStats[roomId] = {
    [p1Id]: { count: 0, blockedUntilOwnTurns: 0 },
    [p2Id]: { count: 0, blockedUntilOwnTurns: 0 }
  };
  io.to(roomId).emit('TOSS_RESULT', { target, p1Guess: toss.guesses[p1Id], p2Guess: toss.guesses[p2Id], winnerId });
  delete pendingTosses[roomId];

  setTimeout(() => {
    if (!activeGames[roomId]) return;
    io.to(roomId).emit('GAME_STARTED', { roomId, gameState: activeGames[roomId], log: gameLogs[roomId] ? gameLogs[roomId].entries : [], playerInfo: playerInfos[roomId] || {} });
    scheduleBot(io, roomId);
  }, 3000);
}

function finishTurn(io, roomId, game, userId) {
  if (!applyEndTurn(game, userId)) return;
  const stats = drawOfferStats[roomId]?.[userId];
  if (stats && stats.blockedUntilOwnTurns > 0) stats.blockedUntilOwnTurns -= 1;
  const positionCount = recordPosition(roomId, game);
  const drawReason = checkDrawReason(game, positionCount);
  if (drawReason) {
    console.log('Draw (' + drawReason + ') in room', roomId);
    endGameDraw(io, roomId, game, drawReason);
    return;
  }
  if (gameLogs[roomId]) gameLogs[roomId].turnNumber += 1;
  addLog(io, roomId, { type: 'turn', player: game.turn });
  recordFrame(roomId, game);
  io.to(roomId).emit('STATE_UPDATED', game);
  scheduleBot(io, roomId);
}

function scheduleBot(io, roomId) {
  if (!botRooms[roomId]) return;
  clearTimeout(botTimers[roomId]);
  botTimers[roomId] = setTimeout(() => botStep(io, roomId), 700 + Math.random() * 900);
}

// One action for the bot, if it is its turn.
function botStep(io, roomId) {
  const game = activeGames[roomId];
  const bot = botRooms[roomId];
  if (!game || !bot || endingRooms.has(roomId) || pendingChoices[roomId] || game.turn !== bot.userId) return;
  try {
    const action = chooseAction(game, bot.userId, profileFor(bot.username));
    let result = null;
    if (action.kind === 'move') result = applyMove(game, bot.userId, action.args);
    else if (action.kind === 'attack') result = applyAttack(game, bot.userId, action.args);
    else if (action.kind === 'heal') result = applyHeal(game, bot.userId, action.args);
    else if (action.kind === 'detonate') result = applyDetonate(game, bot.userId, action.args);
    if (!result || result.error) {
      finishTurn(io, roomId, game, bot.userId);
    } else if (result.needsChoice) {
      const { unit, result: blast, plan, cost } = result.needsChoice;
      requestAbsorbChoice(io, roomId, game, unit, blast, plan, cost);
    } else {
      publishAction(io, roomId, game, result);
    }
  } catch (error) {
    console.error('botStep error:', error);
    finishTurn(io, roomId, game, bot.userId);
  }
}

// The bot is defending against a blast and picks which units its Protector saves.
function botAnswerChoice(io, roomId, defenderId) {
  if (!botRooms[roomId] || botRooms[roomId].userId !== defenderId) return;
  setTimeout(() => {
    const pending = pendingChoices[roomId];
    const game = activeGames[roomId];
    if (!pending || !game || endingRooms.has(roomId)) return;
    const bomber = game.units.find((u) => u.id === pending.bomberId);
    const picked = chooseAbsorb(game.units, pending.options, pending.count);
    finishAbsorbChoice(io, roomId, planBlastAbsorption(game.units, bomber, pending.result.hits, picked), false);
  }, 1500 + Math.random() * 2000);
}

function botAnswerDraw(io, roomId, senderId) {
  if (!botRooms[roomId]) return;
  setTimeout(() => {
    const offer = pendingDrawOffers[roomId];
    const game = activeGames[roomId];
    if (!offer || offer.from !== senderId || !game || !botRooms[roomId] || endingRooms.has(roomId)) return;
    // Wait for a pending blast choice to finish before judging the position.
    if (pendingChoices[roomId]) {
      botAnswerDraw(io, roomId, senderId);
      return;
    }
    clearDrawOffer(roomId);
    if (wantsDraw(game, botRooms[roomId].userId)) {
      endGameDraw(io, roomId, game, 'agreement');
      return;
    }
    const stats = drawOfferStats[roomId]?.[senderId];
    if (stats) stats.blockedUntilOwnTurns = DRAW_OFFER_COOLDOWN_TURNS;
    io.to(roomId).emit('DRAW_DECLINED');
  }, 2000 + Math.random() * 3000);
}

function clearBot(roomId) {
  clearTimeout(botTimers[roomId]);
  delete botTimers[roomId];
  delete botRooms[roomId];
}

function publishAction(io, roomId, game, result) {
  io.to(roomId).emit('STATE_UPDATED', game);
  for (const entry of result.logs) addLog(io, roomId, entry);
  recordFrame(roomId, game);
  if (result.winnerId !== undefined) endGame(io, roomId, game, result.winnerId, result.loserId);
  if (result.draw) {
    console.log('Draw (' + result.draw + ') in room', roomId);
    endGameDraw(io, roomId, game, result.draw);
  }
  scheduleBot(io, roomId);
}

function addLog(io, roomId, entry) {
  const log = gameLogs[roomId];
  if (!log) return;
  const full = { id: log.nextId, turn: log.turnNumber, ...entry };
  log.nextId += 1;
  log.entries.push(full);
  addEntry(roomId, full);
  if (log.entries.length > MAX_LOG_ENTRIES) log.entries.shift();
  io.to(roomId).emit('LOG_ENTRY', { entry: full });
}

function clearDisconnectTimers(roomId) {
  clearBot(roomId);
  const t = disconnectTimers[roomId];
  if (t) {
    Object.values(t).forEach(clearTimeout);
    delete disconnectTimers[roomId];
  }
  delete disconnectDeadlines[roomId];
}

function clearDrawOffer(roomId) {
  const offer = pendingDrawOffers[roomId];
  if (offer) {
    clearTimeout(offer.timer);
    delete pendingDrawOffers[roomId];
  }
}

function positionKey(game) {
  const parts = game.units
    .filter(u => u.hp > 0)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map(u => [u.id, u.x, u.y, u.hp, u.ammo, u.healsLeft, u.absorbsLeft, u.revive ? u.revive.unitId + '/' + u.revive.count : ''].join(':'));
  return game.turn + '|' + parts.join(';');
}

function recordPosition(roomId, game) {
  if (!positionCounts[roomId]) positionCounts[roomId] = {};
  const key = positionKey(game);
  positionCounts[roomId][key] = (positionCounts[roomId][key] || 0) + 1;
  return positionCounts[roomId][key];
}

function hasLegalAction(game, userId) {
  const mine = game.units.filter(u => u.owner === userId && u.hp > 0);
  const enemies = game.units.filter(u => u.owner !== userId && u.hp > 0);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const u of mine) {
    if (getAbility(u.type, 'detonate')) return true; // a bomber can always detonate
    if (hasHealTarget(u, game.units)) return true; // a Doctor with heals left and a hurt or dead ally next to it can act
    for (const [dx, dy] of dirs) {
      const nx = u.x + dx;
      const ny = u.y + dy;
      if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) continue;
      if (!game.units.some(o => o.x === nx && o.y === ny)) return true; // any unit, alive or dead, blocks a cell
    }
    if (enemies.some(e => Math.abs(u.x - e.x) + Math.abs(u.y - e.y) <= getThreatRange(u))) return true;
  }
  return false;
}

function enemyCanEverAttack(game, userId) {
  // userId is the stuck player. Graves and this player's living units are walls (they never move).
  const targets = game.units.filter(u => u.owner === userId && u.hp > 0);
  const enemies = game.units.filter(u => u.owner !== userId && u.hp > 0);
  const blocked = new Set(game.units.filter(u => u.hp <= 0 || u.owner === userId).map(u => u.x + ',' + u.y));
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const e of enemies) {
    const seen = new Set([e.x + ',' + e.y]);
    const queue = [[e.x, e.y]];
    while (queue.length > 0) {
      const [cx, cy] = queue.shift();
      if (targets.some(t => Math.abs(cx - t.x) + Math.abs(cy - t.y) <= getThreatRange(e))) return true;
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        const key = nx + ',' + ny;
        if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) continue;
        if (blocked.has(key) || seen.has(key)) continue;
        seen.add(key);
        queue.push([nx, ny]);
      }
    }
  }
  return false;
}

function isDeadPosition(game, userId) {
  return !hasLegalAction(game, userId) && !enemyCanEverAttack(game, userId);
}

function checkDrawReason(game, positionCount) {
  const p1 = game.players.p1.userId;
  const p2 = game.players.p2.userId;
  if (isDeadPosition(game, p1) || isDeadPosition(game, p2)) return 'no_moves';
  if (positionCount >= REPETITION_LIMIT) return 'repetition';
  if (game.idleTurns >= IDLE_TURN_LIMIT) return 'mutual_skip';
  if (game.turnsSinceDamage >= NO_DAMAGE_TURN_LIMIT) return 'no_damage';
  return null;
}

// After a rated match, pulls bot ratings back if any drifted too far. Bots that are playing are skipped.
function rebalanceBots() {
  balanceBots(Object.keys(userRooms).map(Number))
    .catch((error) => console.error('balanceBots error:', error.message));
}

async function endGame(io, roomId, game, winnerId, loserId, reason = 'normal') {
  if (endingRooms.has(roomId)) return;
  endingRooms.add(roomId);
  const replay = takeReplay(roomId);
  clearDisconnectTimers(roomId);
  clearDrawOffer(roomId);
  clearPendingChoice(roomId);
  delete positionCounts[roomId];
  delete gameLogs[roomId];
  delete playerInfos[roomId];
  delete drawOfferStats[roomId];

  if (game.practice) {
    io.to(roomId).emit('GAME_OVER', { winnerId, loserId, reason, eloChanges: null });
    closePractice(roomId, game);
    return;
  }
  try {
    const p1Result = await pool.query('SELECT elo_rating FROM users WHERE id = $1', [game.players.p1.userId]);
    const p2Result = await pool.query('SELECT elo_rating FROM users WHERE id = $1', [game.players.p2.userId]);
    const p1Elo = p1Result.rows[0].elo_rating;
    const p2Elo = p2Result.rows[0].elo_rating;
    const p1Won = winnerId === game.players.p1.userId ? 1 : 0;
    const eloResult = calculateElo(p1Elo, p2Elo, p1Won);
    await pool.query(
      'UPDATE users SET elo_rating = $1, wins = wins + $2, losses = losses + $3 WHERE id = $4',
      [eloResult.newRatingA, p1Won, p1Won ? 0 : 1, game.players.p1.userId]
    );
    await pool.query(
      'UPDATE users SET elo_rating = $1, wins = wins + $2, losses = losses + $3 WHERE id = $4',
      [eloResult.newRatingB, p1Won ? 0 : 1, p1Won, game.players.p2.userId]
    );
    const saved = await pool.query(
      `INSERT INTO match_history (player1_id, player2_id, winner_id, p1_elo_before, p2_elo_before, p1_elo_change, p2_elo_change)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [game.players.p1.userId, game.players.p2.userId, winnerId, p1Elo, p2Elo, eloResult.changeA, eloResult.changeB]
    );
    await saveReplay(saved.rows[0].id, replay, game.players, winnerId, reason);
    io.to(roomId).emit('GAME_OVER', {
      winnerId,
      loserId,
      reason,
      eloChanges: { p1: eloResult.changeA, p2: eloResult.changeB }
    });
    delete activeGames[roomId];
    delete userRooms[game.players.p1.userId];
    delete userRooms[game.players.p2.userId];
    rebalanceBots();
  } catch (error) {
    console.error('Error ending game:', error);
  } finally {
    endingRooms.delete(roomId);
  }
}

async function endGameDraw(io, roomId, game, reason = 'stalemate') {
  if (endingRooms.has(roomId)) return;
  endingRooms.add(roomId);
  const replay = takeReplay(roomId);
  clearDisconnectTimers(roomId);
  clearDrawOffer(roomId);
  clearPendingChoice(roomId);
  delete positionCounts[roomId];
  delete gameLogs[roomId];
  delete playerInfos[roomId];
  delete drawOfferStats[roomId];

  if (game.practice) {
    io.to(roomId).emit('GAME_DRAW', { reason, eloChanges: null });
    closePractice(roomId, game);
    return;
  }
  try {
    const p1Result = await pool.query('SELECT elo_rating FROM users WHERE id = $1', [game.players.p1.userId]);
    const p2Result = await pool.query('SELECT elo_rating FROM users WHERE id = $1', [game.players.p2.userId]);
    const p1Elo = p1Result.rows[0].elo_rating;
    const p2Elo = p2Result.rows[0].elo_rating;
    const eloResult = calculateElo(p1Elo, p2Elo, 0.5);
    await pool.query(
      'UPDATE users SET elo_rating = $1, draws = draws + 1 WHERE id = $2',
      [eloResult.newRatingA, game.players.p1.userId]
    );
    await pool.query(
      'UPDATE users SET elo_rating = $1, draws = draws + 1 WHERE id = $2',
      [eloResult.newRatingB, game.players.p2.userId]
    );
    const saved = await pool.query(
      `INSERT INTO match_history (player1_id, player2_id, winner_id, p1_elo_before, p2_elo_before, p1_elo_change, p2_elo_change)
       VALUES ($1, $2, NULL, $3, $4, $5, $6) RETURNING id`,
      [game.players.p1.userId, game.players.p2.userId, p1Elo, p2Elo, eloResult.changeA, eloResult.changeB]
    );
    await saveReplay(saved.rows[0].id, replay, game.players, null, reason);
    io.to(roomId).emit('GAME_DRAW', {
      reason,
      eloChanges: { p1: eloResult.changeA, p2: eloResult.changeB }
    });
    delete activeGames[roomId];
    delete userRooms[game.players.p1.userId];
    delete userRooms[game.players.p2.userId];
    rebalanceBots();
  } catch (error) {
    console.error('Error ending game as draw:', error);
  } finally {
    endingRooms.delete(roomId);
  }
}

module.exports = initGameSockets;
initGameSockets.isDeadPosition = isDeadPosition; // exported only for backend/test-draw-logic.js
