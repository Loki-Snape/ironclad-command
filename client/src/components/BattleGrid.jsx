import { useState, useEffect, useRef } from 'react';
import { socket } from '../socket';
import Grave from './Grave';
import UnitIcon from './UnitIcon';
import PlayerCard from './PlayerCard';
import UnitDetailsPanel from './UnitDetailsPanel';
import MoveHistory from './MoveHistory';
import { UNIT_META, getUnitMeta, getEffectiveStats } from '../config/unitMeta';
import AbsorbChoiceModal from './AbsorbChoiceModal';

const CELL = 44; // cell size in pixels
const ABILITY_REJECT_TEXT = {
  not_implemented: 'That ability is not available yet.',
  full_hp: 'That ally is already at full HP.',
  not_ally: 'You can only heal your own mechs.',
  not_adjacent: 'The target must be directly next to the Doctor.',
  self: 'A Doctor cannot heal itself.',
  no_heals_left: 'This Doctor has no heals left.',
};

function abilityRejectText(reason, abilityId) {
  if (reason === 'not_enough_ap') {
    return abilityId === 'heal'
      ? 'Heal costs 2 Action Points.'
      : 'Detonate needs all 3 Action Points, so it must be the first thing you do in a turn.';
  }
  if (reason === 'bad_target') {
    return abilityId === 'heal'
      ? 'Pick a hurt ally, or the grave of a fallen ally, next to the Doctor.'
      : 'Pick the bomber itself, or an empty tile next to it.';
  }
  return ABILITY_REJECT_TEXT[reason] || 'Ability could not be used.';
}

/**
 * BattleGrid component renders the main 5x5 battlefield with HUD and legend.
 * Props:
 *   - gameData: { roomId: string, gameState: object }
 *   - currentUserId: id of the logged‑in player
 *   - onGameOver: callback invoked with enriched payload when the server emits 'GAME_OVER'
 */
export default function BattleGrid({ gameData, currentUserId, onGameOver, onGameDraw }) {
  // Initialise from the snapshot we received when the screen was shown
  const [game, setGame] = useState(gameData.gameState);
  const [selectedUnit, setSelectedUnit] = useState(null);
  const [actionMode, setActionMode] = useState('all'); // 'all' | 'move' | 'attack' | 'ability'
  const [log, setLog] = useState(gameData.log || []);
  const [opponentGone, setOpponentGone] = useState(
    gameData.opponentDisconnected ? { secondsLeft: gameData.opponentDisconnected.secondsLeft } : null
  );
  const [opponentBack, setOpponentBack] = useState(false);
  const backTimerRef = useRef(null);
  const [drawOffer, setDrawOffer] = useState(gameData.pendingDrawOffer || null);
  const [confirmingResign, setConfirmingResign] = useState(false);
  const [drawNotice, setDrawNotice] = useState(null);  // short string or null
  const noticeTimerRef = useRef(null);

  const showDrawNotice = (text) => {
    setDrawNotice(text);
    clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setDrawNotice(null), 4000);
  };

  // ---------------------------------------------------------------------
  // Socket listeners
  // ---------------------------------------------------------------------
  useEffect(() => {
    const handleStateUpdated = (updatedGame) => {
      setGame(updatedGame);
    };
    const handleGameOver = (payload) => {
      // payload contains: winnerId, loserId, eloChanges (e.g., { p1: 15, p2: -15 })
      const { winnerId, loserId, eloChanges, reason } = payload;
      const winnerUsername =
        winnerId === game.players?.p1?.userId ? game.players?.p1?.username : game.players?.p2?.username;
      const loserUsername =
        loserId === game.players?.p1?.userId ? game.players?.p1?.username : game.players?.p2?.username;
      const isCurrentUserWinner = winnerId === currentUserId;
      const isP1 = currentUserId === game.players?.p1?.userId;
      onGameOver({
        winnerId,
        loserId,
        winnerUsername,
        loserUsername,
        eloChanges,
        reason,
        isCurrentUserWinner,
        isP1,
      });
    };
    const handleGameDraw = (payload) => {
      const isP1 = currentUserId === game.players?.p1?.userId;
      onGameDraw({ reason: payload.reason, eloChanges: payload.eloChanges, isP1 });
    };
    socket.on('STATE_UPDATED', handleStateUpdated);
    socket.on('GAME_OVER', handleGameOver);
    socket.on('GAME_DRAW', handleGameDraw);
    return () => {
      socket.off('STATE_UPDATED', handleStateUpdated);
      socket.off('GAME_OVER', handleGameOver);
      socket.off('GAME_DRAW', handleGameDraw);
    };
  }, [onGameOver, onGameDraw, currentUserId, game.players]);

  // Going back to "show all" whenever a different unit is selected or the selection is cleared
  useEffect(() => {
    setActionMode('all');
  }, [selectedUnit]);

  // Auto end turn when action points deplete
  useEffect(() => {
    if (game?.actionPoints <= 0 && game?.turn === currentUserId) {
      const timer = setTimeout(() => {
        socket.emit('END_TURN', { roomId: gameData.roomId });
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [game?.actionPoints, game?.turn, currentUserId, gameData.roomId]);

  useEffect(() => {
    const onGone = ({ userId, secondsLeft }) => {
      if (userId === currentUserId) return;
      setOpponentBack(false);
      setOpponentGone({ secondsLeft });
    };
    const onBack = ({ userId }) => {
      if (userId === currentUserId) return;
      setOpponentGone(null);
      setOpponentBack(true);
      clearTimeout(backTimerRef.current);
      backTimerRef.current = setTimeout(() => setOpponentBack(false), 3000);
    };
    socket.on('OPPONENT_DISCONNECTED', onGone);
    socket.on('OPPONENT_RECONNECTED', onBack);
    return () => {
      socket.off('OPPONENT_DISCONNECTED', onGone);
      socket.off('OPPONENT_RECONNECTED', onBack);
      clearTimeout(backTimerRef.current);
    };
  }, [currentUserId]);

  const opponentIsGone = opponentGone !== null;
  useEffect(() => {
    if (!opponentIsGone) return;
    const id = setInterval(() => {
      setOpponentGone((prev) => (prev ? { secondsLeft: Math.max(0, prev.secondsLeft - 1) } : prev));
    }, 1000);
    return () => clearInterval(id);
  }, [opponentIsGone]);

  useEffect(() => {
    const onDrawOffered = ({ from }) => {
      setDrawOffer({ from });
    };
    const onDrawOfferExpired = () => {
      setDrawOffer(null);
      showDrawNotice('Draw offer expired.');
    };
    const onDrawDeclined = () => {
      setDrawOffer(null);
      showDrawNotice('Draw declined.');
    };
    const onDrawOfferCancelled = () => {
      setDrawOffer(null);
      showDrawNotice('Draw offer cancelled.');
    };
    const onDrawOfferRejected = ({ reason }) => {
      if (reason === 'limit') showDrawNotice('You have used all 3 draw offers for this match.');
      if (reason === 'cooldown') showDrawNotice('Wait a few more of your turns before offering a draw again.');
    };
    socket.on('DRAW_OFFERED', onDrawOffered);
    socket.on('DRAW_OFFER_EXPIRED', onDrawOfferExpired);
    socket.on('DRAW_DECLINED', onDrawDeclined);
    socket.on('DRAW_OFFER_CANCELLED', onDrawOfferCancelled);
    socket.on('DRAW_OFFER_REJECTED', onDrawOfferRejected);
    return () => {
      socket.off('DRAW_OFFERED', onDrawOffered);
      socket.off('DRAW_OFFER_EXPIRED', onDrawOfferExpired);
      socket.off('DRAW_DECLINED', onDrawDeclined);
      socket.off('DRAW_OFFER_CANCELLED', onDrawOfferCancelled);
      socket.off('DRAW_OFFER_REJECTED', onDrawOfferRejected);
      clearTimeout(noticeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onLogEntry = ({ entry }) => {
      setLog((prev) => (prev.some((e) => e.id === entry.id) ? prev : [...prev, entry].slice(-300)));
    };
    socket.on('LOG_ENTRY', onLogEntry);
    return () => {
      socket.off('LOG_ENTRY', onLogEntry);
    };
  }, []);

  useEffect(() => {
    const onAbilityRejected = ({ reason, abilityId }) => {
      showDrawNotice(abilityRejectText(reason, abilityId));
    };
    socket.on('ABILITY_REJECTED', onAbilityRejected);
    return () => {
      socket.off('ABILITY_REJECTED', onAbilityRejected);
    };
  }, []);

  // ---------------------------------------------------------------------
  // Helper functions
  // ---------------------------------------------------------------------
  const getUnitAt = (x, y) =>
    game?.units?.find((u) => u.x === x && u.y === y) || null;

  const isCurrentPlayerTurn = () => game?.turn === currentUserId;

  const isOwnedByCurrentPlayer = (unit) => unit && unit.owner === currentUserId;

  const manhattanDist = (a, b) =>
    Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

  // True if `unit` may move to (x, y): 1 tile, or 2 tiles if its first-move bonus is available
  // and at least one cell on the way is free. Mirrors isValidMove in backend/config/units.js.
  const canReach = (unit, x, y) => {
    if (getUnitAt(x, y)) return false;
    const dx = Math.abs(unit.x - x);
    const dy = Math.abs(unit.y - y);
    const dist = dx + dy;
    if (dist === 1) return true;
    if (dist === 2 && unit.firstMoveAvailable === true) {
      let mids;
      if (dx === 2) mids = [[(unit.x + x) / 2, unit.y]];
      else if (dy === 2) mids = [[unit.x, (unit.y + y) / 2]];
      else mids = [[x, unit.y], [unit.x, y]];
      return mids.some(([mx, my]) => !getUnitAt(mx, my));
    }
    return false;
  };

  // Move validation – exactly one tile away, empty, owned unit, and player's turn
  const isValidMoveTarget = (x, y) => {
    if (actionMode === 'attack' || actionMode === 'ability') return false;
    if (!selectedUnit) return false;
    const unit = game.units.find((u) => u.id === selectedUnit);
    if (!unit) return false;
    if (!isOwnedByCurrentPlayer(unit)) return false;
    if (!isCurrentPlayerTurn()) return false;
    return canReach(unit, x, y);
  };

  // Attack validation – enemy unit alive and within attacker's range
  const isValidAttackTarget = (enemy) => {
    if (actionMode === 'move' || actionMode === 'ability') return false;
    if (!selectedUnit) return false;
    const attacker = game.units.find((u) => u.id === selectedUnit);
    if (!attacker) return false;
    if (!isCurrentPlayerTurn()) return false;
    if (enemy.owner === currentUserId) return false; // not enemy
    if (enemy.hp <= 0) return false; // dead
    const distance = manhattanDist({ x: attacker.x, y: attacker.y }, { x: enemy.x, y: enemy.y });
    return distance <= getEffectiveStats(attacker).range;
  };

  // Ability mode: which cells can be clicked for the selected unit's ability.
  // detonate: the bomber's own cell, or an empty tile next to it.
  // heal: a hurt living ally, or the grave of a dead ally, directly next to the Doctor.
  const isAbilityTarget = (x, y) => {
    if (actionMode !== 'ability') return false;
    if (!selectedUnit) return false;
    if (!isCurrentPlayerTurn()) return false;
    const unit = game.units.find((u) => u.id === selectedUnit);
    if (!unit || unit.hp <= 0 || !isOwnedByCurrentPlayer(unit)) return false;
    const abilities = getUnitMeta(unit.type).abilities || [];
    const adjacent = Math.abs(unit.x - x) + Math.abs(unit.y - y) === 1;
    if (abilities.some((a) => a.id === 'detonate')) {
      if (x === unit.x && y === unit.y) return true;
      return adjacent && !getUnitAt(x, y);
    }
    if (abilities.some((a) => a.id === 'heal')) {
      if (!adjacent) return false;
      const target = getUnitAt(x, y);
      return !!target && target.id !== unit.id && target.owner === unit.owner && (target.hp <= 0 || target.hp < target.maxHp);
    }
    return false;
  };

  // ---------------------------------------------------------------------
  // Click handling
  // ---------------------------------------------------------------------
  const handleCellClick = (x, y) => {
    const unit = getUnitAt(x, y);
    if (!selectedUnit) {
      // Select own living unit if it's the player's turn
      if (unit && unit.hp > 0 && isOwnedByCurrentPlayer(unit) && isCurrentPlayerTurn()) {
        setSelectedUnit(unit.id);
      }
      return;
    }

    // Ability mode: send the click to the server as an ability target (the server decides if it is valid).
    // This comes BEFORE the deselect check so the unit's own cell can be used as a target (detonate in place).
    if (actionMode === 'ability') {
      const meta = getUnitMeta(game.units.find((u) => u.id === selectedUnit)?.type);
      const ability = meta.abilities?.[0];
      if (ability && isAbilityTarget(x, y)) {
        socket.emit('USE_ABILITY', {
          roomId: gameData.roomId,
          unitId: selectedUnit,
          abilityId: ability.id,
          target: { x, y, unitId: unit ? unit.id : null },
        });
        setSelectedUnit(null);
      }
      return;
    }

    // Deselect if clicking the selected unit again
    if (unit && unit.id === selectedUnit) {
      setSelectedUnit(null);
      return;
    }

    // Attack handling
    if (unit && isValidAttackTarget(unit)) {
      socket.emit('ATTACK_UNIT', {
        roomId: gameData.roomId,
        attackerId: selectedUnit,
        targetId: unit.id,
      });
      setSelectedUnit(null);
      return;
    }

    // Move handling (empty cell)
    if (!unit && isValidMoveTarget(x, y)) {
      socket.emit('MOVE_UNIT', {
        roomId: gameData.roomId,
        unitId: selectedUnit,
        targetX: x,
        targetY: y,
      });
      setSelectedUnit(null);
    }
  };

  const healthBarColor = (hpRatio) => {
    if (hpRatio > 0.5) return '#00FF66'; // green
    if (hpRatio > 0.25) return '#FFB800'; // amber
    return '#FF2E63'; // red
  };

  const renderUnit = (unit) => {
    const ownerColor = unit.owner === game.players?.p1?.userId ? '#00D2FF' : '#FF2E63';
    const isDead = unit.hp <= 0;
    if (isDead) return <Grave ownerColor={ownerColor} />;
    const hpRatio = unit.maxHp ? unit.hp / unit.maxHp : 0;

    return (
      <div
        className="relative flex items-center justify-center w-[82%] aspect-square rounded-full"
        style={{ backgroundColor: ownerColor, opacity: isDead ? 0.3 : 1 }}
      >
        <UnitIcon type={unit.type} />
        {/* Health bar */}
        <div className="absolute -bottom-0.5 left-0 right-0 h-1.5 bg-gray-700 rounded">
          <div
            className="h-full rounded"
            style={{ width: `${hpRatio * 100}%`, backgroundColor: healthBarColor(hpRatio) }}
          />
        </div>
      </div>
    );
  };

  // ---------------------------------------------------------------------
  // Grid rendering
  // ---------------------------------------------------------------------
  const gridSize = game?.gridSize || 11;
  const rows = Array.from({ length: gridSize }, (_, i) => i);
  const cols = Array.from({ length: gridSize }, (_, i) => i);

  // Determine player side color for "YOU ARE" indicator
  const youAreBlue = currentUserId === game?.players?.p1?.userId;
  const youColor = youAreBlue ? '#00D2FF' : '#FF2E63';
  const youSideLabel = youAreBlue ? 'BLUE' : 'RED';
  const selectedInfo = selectedUnit ? game?.units?.find((u) => u.id === selectedUnit && u.hp > 0) : null;
  const p1 = game?.players?.p1;
  const p2 = game?.players?.p2;
  const aliveCount = (userId) => game.units.filter((u) => u.owner === userId && u.hp > 0).length;
  const totalCount = (userId) => game.units.filter((u) => u.owner === userId).length;
  const infoOf = (userId) => gameData.playerInfo?.[userId];
  const boardHeight = gridSize * CELL + (gridSize - 1) * 2;
  const selectedOwnerColor = selectedInfo && selectedInfo.owner === p1?.userId ? '#00D2FF' : '#FF2E63';
  const selectedAbility = selectedInfo ? (getUnitMeta(selectedInfo.type).abilities || [])[0] : null;

  return (
    <div className="p-2 sm:p-4 bg-[#0B0E14] min-h-screen flex flex-col items-center">
      <AbsorbChoiceModal roomId={gameData.roomId} currentUserId={currentUserId} initialChoice={gameData.pendingChoice} />
      {opponentGone && (
        <div className="w-full max-w-md mb-3 px-4 py-2 rounded border border-[#FFB800] bg-[#FFB800]/10 text-[#FFB800] text-sm text-center">
          Opponent disconnected. Auto-win in {opponentGone.secondsLeft}s
        </div>
      )}
      {opponentBack && (
        <div className="w-full max-w-md mb-3 px-4 py-2 rounded border border-[#00FF66] bg-[#00FF66]/10 text-[#00FF66] text-sm text-center">
          Opponent returned!
        </div>
      )}
      {/* HUD */}
      <div className="w-full max-w-4xl px-2 mb-2 text-sm flex flex-col items-center gap-2 md:grid md:grid-cols-[1fr_auto_1fr]">
        {/* Left side: YOU ARE + Turn indicator */}
        <div className="flex items-center space-x-2 md:justify-self-start">
          <div className="flex items-center space-x-1">
            <div className="w-4 h-4 rounded-full" style={{ backgroundColor: youColor }} />
            <span className="text-xs" style={{ color: youColor }}>{`YOU: ${youSideLabel}`}</span>
          </div>
          <div className={`font-bold ${game?.turn === currentUserId ? 'text-[#00FF66] animate-pulse' : 'text-[#FF2E63]'}`}>
            {game?.turn === currentUserId ? 'YOUR TURN' : 'ENEMY TURN'}
          </div>
        </div>
        {/* Center: Action Points badge */}
        <div className="px-3 py-1 bg-[#1A202C] border border-cyan-500/20 rounded-full font-semibold text-[#00D2FF]">
          Action Points: {game?.actionPoints ?? 0} / 3
        </div>
        {/* Match buttons */}
        <div className="flex items-center gap-2 md:justify-self-end">
          <button
            className={`bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] px-3 py-1 rounded ${drawOffer !== null ? 'opacity-40 cursor-not-allowed' : ''}`}
            disabled={drawOffer !== null}
            onClick={() => socket.emit('OFFER_DRAW', { roomId: gameData.roomId })}
          >
            OFFER DRAW
          </button>
          <button
            className="bg-[#1A202C] border border-cyan-500/20 text-[#FF2E63] px-3 py-1 rounded"
            onClick={() => setConfirmingResign(true)}
          >
            RESIGN
          </button>
          <button
            className={`px-3 py-1 rounded bg-[#00D2FF] text-white ${game?.turn === currentUserId ? '' : 'opacity-40 cursor-not-allowed'}`}
            disabled={game?.turn !== currentUserId}
            onClick={() => {
              socket.emit('END_TURN', { roomId: gameData.roomId });
            }}
          >
            END TURN
          </button>
        </div>
      </div>

      <div className="w-full max-w-md mb-2 flex flex-col items-center gap-2 empty:hidden">
        {confirmingResign && (
          <div className="border border-[#FF2E63] bg-[#FF2E63]/10 text-[#FF2E63] text-sm rounded px-4 py-2 w-full text-center">
            <p className="mb-2">Resign and lose the match?</p>
            <div className="flex justify-center gap-2">
              <button
                className="bg-[#FF2E63] text-[#0B0E14] font-semibold px-3 py-1 rounded"
                onClick={() => {
                  socket.emit('RESIGN', { roomId: gameData.roomId });
                  setConfirmingResign(false);
                }}
              >
                YES, RESIGN
              </button>
              <button
                className="bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] px-3 py-1 rounded"
                onClick={() => setConfirmingResign(false)}
              >
                CANCEL
              </button>
            </div>
          </div>
        )}
        {drawOffer && drawOffer.from === currentUserId && (
          <p className="text-[#FFB800] text-sm">Draw offer sent. Waiting for opponent...</p>
        )}
        {drawOffer && drawOffer.from !== currentUserId && (
          <div className="border border-[#FFB800] bg-[#FFB800]/10 text-[#FFB800] text-sm rounded px-4 py-2 w-full text-center">
            <p className="mb-2">Your opponent offers a draw.</p>
            <div className="flex justify-center gap-2">
              <button
                className="bg-[#00FF66] text-[#0B0E14] font-semibold px-3 py-1 rounded"
                onClick={() => socket.emit('RESPOND_DRAW', { roomId: gameData.roomId, accept: true })}
              >
                ACCEPT
              </button>
              <button
                className="bg-[#FF2E63] text-[#0B0E14] font-semibold px-3 py-1 rounded"
                onClick={() => {
                  socket.emit('RESPOND_DRAW', { roomId: gameData.roomId, accept: false });
                  setDrawOffer(null);
                }}
              >
                DECLINE
              </button>
            </div>
          </div>
        )}
        {drawNotice && (
          <p className="text-gray-300 text-sm">{drawNotice}</p>
        )}
      </div>

      <div
        className="w-full flex flex-col lg:flex-row items-center lg:items-start justify-center gap-4"
        style={{ '--board-h': `${boardHeight}px` }}
      >
        {/* LEFT: BLUE card, unit details, RED card */}
        <div className="order-2 lg:order-1 w-full max-w-md lg:w-56 lg:max-w-none shrink-0 flex flex-col gap-3 lg:h-[var(--board-h)]">
          <PlayerCard
            side="BLUE"
            username={p1?.username}
            isYou={currentUserId === p1?.userId}
            isTurn={game?.turn === p1?.userId}
            unitsAlive={aliveCount(p1?.userId)}
            unitsTotal={totalCount(p1?.userId)}
            elo={infoOf(p1?.userId)?.elo}
            rank={infoOf(p1?.userId)?.rank}
          />
          <div className="flex-1 min-h-[14rem] lg:min-h-0">
            <UnitDetailsPanel unit={selectedInfo} ownerColor={selectedOwnerColor} units={game.units} />
          </div>
          <PlayerCard
            side="RED"
            username={p2?.username}
            isYou={currentUserId === p2?.userId}
            isTurn={game?.turn === p2?.userId}
            unitsAlive={aliveCount(p2?.userId)}
            unitsTotal={totalCount(p2?.userId)}
            elo={infoOf(p2?.userId)?.elo}
            rank={infoOf(p2?.userId)?.rank}
          />
        </div>

        {/* CENTER: board and action bar */}
        <div className="order-1 lg:order-2 w-full lg:w-[var(--board-h)] min-w-0 lg:shrink-0 flex flex-col items-center">
      {/* Grid */}
      <div className="w-full pb-2">
        <div className="grid w-full mx-auto" style={{ gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))`, gap: '2px', maxWidth: boardHeight }}>
          {rows.map((y) =>
            cols.map((x) => {
              const unit = getUnitAt(x, y);
              const moveHighlight = isValidMoveTarget(x, y);
              const attackHighlight = unit && isValidAttackTarget(unit);
              const abilityHighlight = isAbilityTarget(x, y);
              return (
                <div
                  key={`${x}-${y}`}
                  className={`aspect-square min-w-0 min-h-0 flex items-center justify-center relative border border-cyan-500/20 bg-[#1A202C] cursor-pointer ${moveHighlight ? 'ring-2 ring-[#00FF66]' : ''} ${attackHighlight ? 'ring-2 ring-[#FFB800]' : ''} ${abilityHighlight ? (selectedAbility?.id === 'heal' ? 'ring-2 ring-[#00FF66] animate-pulse' : 'ring-2 ring-[#FF7A00] animate-pulse') : ''}`}
                  onClick={() => handleCellClick(x, y)}
                >
                  {/* optional coordinates */}
                  <span className="hidden sm:block absolute top-0 left-0.5 text-[8px] leading-none text-gray-600 opacity-40 pointer-events-none">
                    {x},{y}
                  </span>
                  {unit && renderUnit(unit)}
                  {/* selected unit outline */}
                  {selectedUnit && unit && unit.id === selectedUnit && (
                    <div className="absolute inset-0 border-2 border-[#00FF66] rounded" />
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="w-full max-w-md mt-4 flex items-center justify-center gap-2">
        {[
          { mode: 'move', label: 'MOVE' },
          { mode: 'attack', label: 'ATTACK' },
          { mode: 'ability', label: 'ABILITY' },
        ].map(({ mode, label }) => {
          const hasAbilities = selectedInfo ? (getUnitMeta(selectedInfo.type).abilities?.length ?? 0) > 0 : false;
          const disabled = !selectedInfo || !isCurrentPlayerTurn() || (mode === 'ability' && !hasAbilities);
          const active = actionMode === mode;
          return (
            <button
              key={mode}
              disabled={disabled}
              title={mode === 'ability' && selectedInfo && !hasAbilities ? 'This unit has no abilities' : ''}
              className={`px-3 py-1.5 rounded text-sm border ${active ? 'bg-[#00D2FF] text-[#0B0E14] border-[#00D2FF] font-semibold' : 'bg-[#1A202C] text-[#00D2FF] border-cyan-500/20'} ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
              onClick={() => setActionMode(active ? 'all' : mode)}
            >
              {label}
            </button>
          );
        })}
      </div>
      <p className="text-gray-500 text-xs mt-1">
        {actionMode === 'all' ? 'Showing all actions' : `Showing ${actionMode} only. Click ${actionMode.toUpperCase()} again to show all.`}
      </p>
      {actionMode === 'ability' && selectedInfo && (getUnitMeta(selectedInfo.type).abilities || []).some((a) => a.id === 'detonate') && (
        <p className="text-[#FF7A00] text-xs mt-1 max-w-md text-center">
          Detonate costs all 3 AP. Click the bomber to blast where it stands, or an empty tile next to it to move 1 tile and blast. Enemies next to the blast die; allies next to it take heavy damage.
        </p>
      )}
      {actionMode === 'ability' && selectedInfo && (getUnitMeta(selectedInfo.type).abilities || []).some((a) => a.id === 'heal') && (
        <p className="text-[#00FF66] text-xs mt-1 max-w-md text-center">
          Heal costs 2 AP. Click a hurt ally next to the Doctor to restore half of its max HP, or click the grave of a fallen ally. Two heals in a row on the same grave bring it back at full HP. Each Doctor has 3 heals per match.
        </p>
      )}
        </div>

        {/* RIGHT: move history */}
        <div className="order-3 w-full max-w-md lg:w-56 lg:max-w-none shrink-0 h-64 lg:h-[var(--board-h)]">
          <MoveHistory log={log} players={game?.players} />
        </div>
      </div>

      {/* Legend */}
      <div className="mt-4 text-gray-300 text-sm w-full max-w-md">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-2">
          {Object.keys(UNIT_META).map((type) => (
            <div key={type} className="flex items-center space-x-1">
              <div className="w-4 h-4 rounded-full bg-[#00D2FF] flex items-center justify-center text-white">
                <UnitIcon type={type} className="w-3 h-3" />
              </div>
              <span>{getUnitMeta(type).label}</span>
            </div>
          ))}
        </div>
        <div className="text-gray-500 text-xs">
          Move: 1 AP | Attack: 2 AP | Graves block movement | Assault's first move can cover 2 tiles
        </div>
      </div>
    </div>
  );
}
