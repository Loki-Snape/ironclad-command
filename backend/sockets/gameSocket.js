const { calculateElo } = require('../utils/elo');
const pool = require('../config/db');
const { createUnit, getUnitConfig, DEFAULT_SQUAD, validateDeck, getAttackProfile, isValidMove, getAbility, getThreatRange, resolveDetonation, resolveHeal, hasHealTarget, absorbsAfterDamage, planAttackRedirect, planBlastAbsorption } = require('../config/units');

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
const ABSORB_CHOICE_SECONDS = parseInt(process.env.ABSORB_CHOICE_SECONDS, 10) || 20;
const LOCKED_WHILE_CHOOSING = new Set(['MOVE_UNIT', 'ATTACK_UNIT', 'END_TURN', 'USE_ABILITY', 'OFFER_DRAW', 'RESPOND_DRAW', 'DEBUG_SET_UNITS']);
const LAST = GRID_SIZE - 1;
const MID = Math.floor(GRID_SIZE / 2);
const P1_SPAWNS = [[0, 0], [MID, 0], [LAST, 0]];
const P2_SPAWNS = [[LAST, LAST], [MID, LAST], [0, LAST]];

function initGameSockets(io) {
  io.on('connection', (socket) => {
    console.log('Socket connected:', socket.id);

    // While a defender is choosing, drop every event that would change the match. RESIGN still works.
    socket.use(([event, payload], next) => {
      if (LOCKED_WHILE_CHOOSING.has(event) && payload && pendingChoices[payload.roomId]) return;
      next();
    });

    socket.on('FIND_MATCH', ({ userId, username }) => {
      socket.userId = userId;
      socket.username = username;
      userSockets[userId] = socket.id;

      matchmakingQueue = matchmakingQueue.filter(p => {
        const stillConnected = io.sockets.sockets.get(p.socketId);
        return stillConnected && p.userId !== userId;
      });

      matchmakingQueue.push({ socketId: socket.id, userId, username });

      if (matchmakingQueue.length >= 2) {
        const p1 = matchmakingQueue.shift();
        const p2 = matchmakingQueue.shift();
        const roomId = `room_${p1.userId}_${p2.userId}_${Date.now()}`;
        userRooms[p1.userId] = roomId; userRooms[p2.userId] = roomId;

        const ioP1 = io.sockets.sockets.get(p1.socketId);
        const ioP2 = io.sockets.sockets.get(p2.socketId);
        if (ioP1) ioP1.join(roomId);
        if (ioP2) ioP2.join(roomId);

        pendingTosses[roomId] = { players: { p1, p2 }, guesses: {}, decks: Promise.all([loadDeck(p1.userId), loadDeck(p2.userId)]) };
        loadPlayerInfo(roomId, [p1.userId, p2.userId]);

        io.to(roomId).emit('TOSS_START', {
          roomId,
          players: {
            p1: { userId: p1.userId, username: p1.username },
            p2: { userId: p2.userId, username: p2.username }
          }
        });
        console.log('Toss started for room:', roomId);
      }
    });

    socket.on('CANCEL_MATCH', () => {
      matchmakingQueue = matchmakingQueue.filter(p => p.socketId !== socket.id);
    });

    socket.on('SUBMIT_GUESS', async ({ roomId, guess }) => {
      const toss = pendingTosses[roomId];
      if (!toss || toss.resolving) return;
      const clampedGuess = Math.max(1, Math.min(100, parseInt(guess, 10) || 1));
      toss.guesses[socket.userId] = clampedGuess;

      const p1Id = toss.players.p1.userId;
      const p2Id = toss.players.p2.userId;

      if (toss.guesses[p1Id] !== undefined && toss.guesses[p2Id] !== undefined) {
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
          gridSize: GRID_SIZE
        };
        recordPosition(roomId, activeGames[roomId]);
        gameLogs[roomId] = { turnNumber: 1, nextId: 1, entries: [] };
        addLog(io, roomId, { type: 'turn', player: winnerId });
        drawOfferStats[roomId] = {
          [p1Id]: { count: 0, blockedUntilOwnTurns: 0 },
          [p2Id]: { count: 0, blockedUntilOwnTurns: 0 }
        };

        io.to(roomId).emit('TOSS_RESULT', {
          target,
          p1Guess: toss.guesses[p1Id],
          p2Guess: toss.guesses[p2Id],
          winnerId
        });

        delete pendingTosses[roomId];

        setTimeout(() => {
          if (!activeGames[roomId]) return;
          io.to(roomId).emit('GAME_STARTED', { roomId, gameState: activeGames[roomId], log: gameLogs[roomId] ? gameLogs[roomId].entries : [], playerInfo: playerInfos[roomId] || {} });
        }, 3000);
      }
    });

    socket.on('MOVE_UNIT', ({ roomId, unitId, targetX, targetY }) => {
      const game = activeGames[roomId];
      if (!game || endingRooms.has(roomId) || game.turn !== socket.userId || game.actionPoints < 1) return;
      if (targetX < 0 || targetX >= GRID_SIZE || targetY < 0 || targetY >= GRID_SIZE) return;
      const unit = game.units.find(u => u.id === unitId && u.owner === socket.userId);
      if (!unit || unit.hp <= 0) return;
      const moveCost = getUnitConfig(unit.type).moveCost;
      if (game.actionPoints < moveCost) return;
      const moveResult = isValidMove(unit, targetX, targetY, game.units, GRID_SIZE);
      if (!moveResult.ok) return;
      const moveFrom = { x: unit.x, y: unit.y };
      unit.x = targetX;
      unit.y = targetY;
      unit.firstMoveAvailable = false;
      game.actionPoints -= moveCost;
      game.actionsThisTurn += 1;
      io.to(roomId).emit('STATE_UPDATED', game);
      addLog(io, roomId, { type: 'move', owner: unit.owner, unitId: unit.id, unitType: unit.type, from: moveFrom, to: { x: targetX, y: targetY } });
    });

    socket.on('ATTACK_UNIT', ({ roomId, attackerId, targetId }) => {
      const game = activeGames[roomId];
      if (!game || endingRooms.has(roomId) || game.turn !== socket.userId || game.actionPoints < 2) return;
      const attacker = game.units.find(u => u.id === attackerId && u.owner === socket.userId);
      const target = game.units.find(u => u.id === targetId);
      if (!attacker || !target || attacker.hp <= 0 || target.hp <= 0) return;
      const attackCost = getUnitConfig(attacker.type).attackCost;
      if (game.actionPoints < attackCost) return;
      if (target.owner === socket.userId) return;
      const profile = getAttackProfile(attacker);
      const dist = Math.abs(attacker.x - target.x) + Math.abs(attacker.y - target.y);
      if (dist > profile.range) return;
      const redirect = planAttackRedirect(game.units, attacker, target);
      if (redirect.redirected) {
        // An enemy Protector absorbs this attack: no damage, but the attacker still pays AP and ammo.
        const protector = game.units.find(u => u.id === redirect.protectorId);
        if (typeof attacker.ammo === 'number' && attacker.ammo > 0) attacker.ammo -= 1;
        game.actionPoints -= attackCost;
        game.actionsThisTurn += 1;
        protector.absorbsLeft = redirect.absorbsAfter;
        if (redirect.protectorDies) protector.hp = 0;
        io.to(roomId).emit('STATE_UPDATED', game);
        addLog(io, roomId, { type: 'absorb', owner: protector.owner, protectorId: protector.id, protectorType: protector.type, attackerId: attacker.id, attackerType: attacker.type, attackerOwner: attacker.owner, targetId: target.id, targetType: target.type, absorbsLeft: protector.absorbsLeft });
        if (redirect.protectorDies) {
          addLog(io, roomId, { type: 'destroyed', unitId: protector.id, unitType: protector.type, owner: protector.owner });
        }
        return;
      }
      const hpBefore = target.hp;
      target.hp = Math.max(0, target.hp - profile.atk);
      if (typeof target.absorbsLeft === 'number') target.absorbsLeft = absorbsAfterDamage(target);
      if (typeof attacker.ammo === 'number' && attacker.ammo > 0) attacker.ammo -= 1;
      game.actionPoints -= attackCost;
      game.actionsThisTurn += 1;
      game.damageThisTurn = true;
      io.to(roomId).emit('STATE_UPDATED', game);
      addLog(io, roomId, { type: 'attack', attackerId: attacker.id, attackerType: attacker.type, attackerOwner: attacker.owner, targetId: target.id, targetType: target.type, targetOwner: target.owner, damage: hpBefore - target.hp, hpBefore, hpAfter: target.hp });
      if (target.hp <= 0) {
        addLog(io, roomId, { type: 'destroyed', unitId: target.id, unitType: target.type, owner: target.owner });
      }
      const p1Alive = game.units.some(u => u.owner === game.players.p1.userId && u.hp > 0);
      const p2Alive = game.units.some(u => u.owner === game.players.p2.userId && u.hp > 0);
      if (!p1Alive || !p2Alive) {
        const winnerId = p1Alive ? game.players.p1.userId : game.players.p2.userId;
        const loserId = p1Alive ? game.players.p2.userId : game.players.p1.userId;
        endGame(io, roomId, game, winnerId, loserId);
      }
    });

    socket.on('END_TURN', ({ roomId }) => {
      const game = activeGames[roomId];
      if (!game || endingRooms.has(roomId) || game.turn !== socket.userId) return;
      game.idleTurns = game.actionsThisTurn === 0 ? game.idleTurns + 1 : 0;
      game.turnsSinceDamage = game.damageThisTurn ? 0 : game.turnsSinceDamage + 1;
      game.actionsThisTurn = 0;
      game.damageThisTurn = false;
      const endedTurnStats = drawOfferStats[roomId]?.[game.turn];
      if (endedTurnStats && endedTurnStats.blockedUntilOwnTurns > 0) {
        endedTurnStats.blockedUntilOwnTurns -= 1;
      }
      game.turn = game.turn === game.players.p1.userId ? game.players.p2.userId : game.players.p1.userId;
      game.actionPoints = 3;
      const positionCount = recordPosition(roomId, game);
      const drawReason = checkDrawReason(game, positionCount);
      if (drawReason) {
        console.log('Draw (' + drawReason + ') in room', roomId);
        endGameDraw(io, roomId, game, drawReason);
        return;
      }
      if (gameLogs[roomId]) gameLogs[roomId].turnNumber += 1;
      addLog(io, roomId, { type: 'turn', player: game.turn });
      io.to(roomId).emit('STATE_UPDATED', game);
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
        const heal = resolveHeal(unit, target.x, target.y, game.units);
        if (!heal.ok) {
          socket.emit('ABILITY_REJECTED', { unitId, abilityId, reason: heal.reason });
          return;
        }
        const healed = game.units.find(u => u.id === heal.targetId);
        if (heal.kind === 'heal' || heal.kind === 'revive') healed.hp = heal.hpAfter;
        unit.healsLeft = heal.healsLeft;
        unit.revive = heal.revive;
        game.actionPoints -= ability.cost;
        game.actionsThisTurn += 1;
        io.to(roomId).emit('STATE_UPDATED', game);
        addLog(io, roomId, { type: heal.kind, owner: unit.owner, unitId: unit.id, unitType: unit.type, targetId: healed.id, targetType: healed.type, amount: heal.amount, hpBefore: heal.hpBefore, hpAfter: heal.hpAfter, healsLeft: heal.healsLeft });
        return;
      }
      const result = resolveDetonation(unit, target.x, target.y, game.units, GRID_SIZE);
      if (!result.ok) {
        socket.emit('ABILITY_REJECTED', { unitId, abilityId, reason: result.reason });
        return;
      }
      // An enemy Protector absorbs hits on its teammates. If it has fewer absorptions left than there are hits,
      // its owner chooses which units it shields.
      const plan = planBlastAbsorption(game.units, unit, result.hits, null);
      if (plan.needsChoice) {
        requestAbsorbChoice(io, roomId, game, unit, result, plan, ability.cost);
        return;
      }
      applyDetonation(io, roomId, game, unit, result, plan, ability.cost);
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

    // DEBUG ONLY: remove before final hardening commit
    socket.on('DEBUG_FORCE_DRAW', ({ roomId }) => {
      if (process.env.ENABLE_DEBUG_DRAW !== 'true') return;
      const game = activeGames[roomId];
      if (!game) return;
      if (socket.userId !== game.players.p1.userId && socket.userId !== game.players.p2.userId) return;
      endGameDraw(io, roomId, game, 'debug');
    });

    // DEBUG ONLY: remove before final hardening commit (#23)
    socket.on('DEBUG_SET_UNITS', ({ roomId, units, actionPoints }) => {
      if (process.env.ENABLE_DEBUG_DRAW !== 'true') return;
      const game = activeGames[roomId];
      if (!game || !Array.isArray(units)) return;
      if (socket.userId !== game.players.p1.userId && socket.userId !== game.players.p2.userId) return;
      try {
        game.units = units.map((u) => {
          const unit = createUnit(u.type, u.id, u.owner, u.x, u.y);
          if (typeof u.hp === 'number') unit.hp = u.hp;
          if (typeof u.ammo === 'number') unit.ammo = u.ammo;
          if (typeof u.healsLeft === 'number') unit.healsLeft = u.healsLeft;
          if (u.revive && typeof u.revive === 'object') unit.revive = u.revive;
          if (typeof u.absorbsLeft === 'number') unit.absorbsLeft = u.absorbsLeft;
          return unit;
        });
      } catch (error) {
        console.error('DEBUG_SET_UNITS error:', error.message);
        return;
      }
      if (typeof actionPoints === 'number') game.actionPoints = actionPoints;
      io.to(roomId).emit('STATE_UPDATED', game);
    });

    socket.on('REJOIN_GAME', ({ userId }) => {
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
}

function finishAbsorbChoice(io, roomId, plan, auto) {
  const pending = pendingChoices[roomId];
  const game = activeGames[roomId];
  const bomber = game.units.find((u) => u.id === pending.bomberId);
  clearPendingChoice(roomId);
  io.to(roomId).emit('ABSORB_CHOICE_RESOLVED', { roomId, defenderId: pending.defenderId, absorbedIds: plan.absorbedIds, auto });
  applyDetonation(io, roomId, game, bomber, pending.result, plan, pending.cost);
}

// Applies a fully decided detonation: moves the bomber, damages units, writes the log and ends the match if needed.
function applyDetonation(io, roomId, game, unit, result, plan, cost) {
  const blastFrom = { x: unit.x, y: unit.y };
  unit.x = result.blastX;
  unit.y = result.blastY;
  const protector = plan.protectorId ? game.units.find(u => u.id === plan.protectorId) : null;
  let remaining = protector ? plan.protectorAbsorbsAfter + plan.absorbedIds.length : 0;
  if (protector) {
    protector.absorbsLeft = plan.protectorAbsorbsAfter;
    if (plan.protectorDies) protector.hp = 0;
  }
  const victims = [];
  for (const hit of plan.appliedHits) {
    const victim = game.units.find(u => u.id === hit.unitId);
    victim.hp = hit.hpAfter;
    if (typeof victim.absorbsLeft === 'number') victim.absorbsLeft = absorbsAfterDamage(victim);
    victims.push({ victim, hit });
  }
  unit.hp = 0;
  game.actionPoints -= cost;
  game.actionsThisTurn += 1;
  if (plan.appliedHits.length > 0) game.damageThisTurn = true;
  io.to(roomId).emit('STATE_UPDATED', game);
  addLog(io, roomId, { type: 'detonate', owner: unit.owner, unitId: unit.id, unitType: unit.type, from: blastFrom, to: { x: result.blastX, y: result.blastY } });
  for (const id of plan.absorbedIds) {
    const absorbedUnit = game.units.find(u => u.id === id);
    remaining -= 1;
    addLog(io, roomId, { type: 'absorb', owner: protector.owner, protectorId: protector.id, protectorType: protector.type, attackerId: unit.id, attackerType: unit.type, attackerOwner: unit.owner, targetId: absorbedUnit.id, targetType: absorbedUnit.type, absorbsLeft: remaining });
  }
  for (const { victim, hit } of victims) {
    addLog(io, roomId, { type: 'blast_hit', unitId: victim.id, unitType: victim.type, owner: victim.owner, enemy: hit.enemy, damage: hit.damage, hpBefore: hit.hpBefore, hpAfter: hit.hpAfter });
  }
  for (const { victim } of victims) {
    if (victim.hp <= 0) addLog(io, roomId, { type: 'destroyed', unitId: victim.id, unitType: victim.type, owner: victim.owner });
  }
  if (protector && protector.hp <= 0 && !victims.some(({ victim }) => victim.id === protector.id)) {
    addLog(io, roomId, { type: 'destroyed', unitId: protector.id, unitType: protector.type, owner: protector.owner });
  }
  addLog(io, roomId, { type: 'destroyed', unitId: unit.id, unitType: unit.type, owner: unit.owner });
  const p1Alive = game.units.some(u => u.owner === game.players.p1.userId && u.hp > 0);
  const p2Alive = game.units.some(u => u.owner === game.players.p2.userId && u.hp > 0);
  if (!p1Alive && !p2Alive) {
    console.log('Draw (mutual_destruction) in room', roomId);
    endGameDraw(io, roomId, game, 'mutual_destruction');
  } else if (!p1Alive || !p2Alive) {
    const winnerId = p1Alive ? game.players.p1.userId : game.players.p2.userId;
    const loserId = p1Alive ? game.players.p2.userId : game.players.p1.userId;
    endGame(io, roomId, game, winnerId, loserId);
  }
}

function addLog(io, roomId, entry) {
  const log = gameLogs[roomId];
  if (!log) return;
  const full = { id: log.nextId, turn: log.turnNumber, ...entry };
  log.nextId += 1;
  log.entries.push(full);
  if (log.entries.length > MAX_LOG_ENTRIES) log.entries.shift();
  io.to(roomId).emit('LOG_ENTRY', { entry: full });
}

function clearDisconnectTimers(roomId) {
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

async function endGame(io, roomId, game, winnerId, loserId, reason = 'normal') {
  if (endingRooms.has(roomId)) return;
  endingRooms.add(roomId);
  clearDisconnectTimers(roomId);
  clearDrawOffer(roomId);
  clearPendingChoice(roomId);
  delete positionCounts[roomId];
  delete gameLogs[roomId];
  delete playerInfos[roomId];
  delete drawOfferStats[roomId];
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
    await pool.query(
      `INSERT INTO match_history (player1_id, player2_id, winner_id, p1_elo_before, p2_elo_before, p1_elo_change, p2_elo_change)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [game.players.p1.userId, game.players.p2.userId, winnerId, p1Elo, p2Elo, eloResult.changeA, eloResult.changeB]
    );
    io.to(roomId).emit('GAME_OVER', {
      winnerId,
      loserId,
      reason,
      eloChanges: { p1: eloResult.changeA, p2: eloResult.changeB }
    });
    delete activeGames[roomId];
    delete userRooms[game.players.p1.userId];
    delete userRooms[game.players.p2.userId];
  } catch (error) {
    console.error('Error ending game:', error);
  } finally {
    endingRooms.delete(roomId);
  }
}

async function endGameDraw(io, roomId, game, reason = 'stalemate') {
  if (endingRooms.has(roomId)) return;
  endingRooms.add(roomId);
  clearDisconnectTimers(roomId);
  clearDrawOffer(roomId);
  clearPendingChoice(roomId);
  delete positionCounts[roomId];
  delete gameLogs[roomId];
  delete playerInfos[roomId];
  delete drawOfferStats[roomId];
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
    await pool.query(
      `INSERT INTO match_history (player1_id, player2_id, winner_id, p1_elo_before, p2_elo_before, p1_elo_change, p2_elo_change)
       VALUES ($1, $2, NULL, $3, $4, $5, $6)`,
      [game.players.p1.userId, game.players.p2.userId, p1Elo, p2Elo, eloResult.changeA, eloResult.changeB]
    );
    io.to(roomId).emit('GAME_DRAW', {
      reason,
      eloChanges: { p1: eloResult.changeA, p2: eloResult.changeB }
    });
    delete activeGames[roomId];
    delete userRooms[game.players.p1.userId];
    delete userRooms[game.players.p2.userId];
  } catch (error) {
    console.error('Error ending game as draw:', error);
  } finally {
    endingRooms.delete(roomId);
  }
}

module.exports = initGameSockets;
initGameSockets.isDeadPosition = isDeadPosition; // exported only for backend/test-draw-logic.js
