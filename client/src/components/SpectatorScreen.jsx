import { useEffect, useState } from 'react';
import { socket } from '../socket';
import Grave from './Grave';
import UnitIcon from './UnitIcon';
import PlayerCard from './PlayerCard';
import MoveHistory from './MoveHistory';

const FAIL_TEXT = {
  not_found: 'This match is no longer live.',
  in_a_match: 'You cannot watch while you are in a match.',
};

export default function SpectatorScreen({ roomId, onBack }) {
  const [view, setView] = useState(null);
  const [log, setLog] = useState([]);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [choosing, setChoosing] = useState(false);
  const [goneId, setGoneId] = useState(null);

  useEffect(() => {
    const join = () => socket.emit('SPECTATE_GAME', { roomId });
    const handlers = {
      connect: join,
      SPECTATE_STARTED: (data) => {
        setView({ game: data.gameState, playerInfo: data.playerInfo || {} });
        setLog(data.log || []);
        setChoosing(!!data.pendingChoice);
        setError(null);
      },
      SPECTATE_FAILED: ({ reason }) => setError(FAIL_TEXT[reason] || 'Could not watch this match.'),
      STATE_UPDATED: (game) => setView((v) => (v ? { ...v, game } : v)),
      LOG_ENTRY: ({ entry }) =>
        setLog((prev) => (prev.some((e) => e.id === entry.id) ? prev : [...prev, entry].slice(-300))),
      GAME_OVER: ({ winnerId }) => setResult({ winnerId }),
      GAME_DRAW: () => setResult({ draw: true }),
      MATCH_CANCELLED: () => setResult({ cancelled: true }),
      ABSORB_CHOICE_REQUIRED: () => setChoosing(true),
      ABSORB_CHOICE_RESOLVED: () => setChoosing(false),
      OPPONENT_DISCONNECTED: ({ userId }) => setGoneId(userId),
      OPPONENT_RECONNECTED: () => setGoneId(null),
    };
    Object.entries(handlers).forEach(([event, handler]) => socket.on(event, handler));
    if (socket.connected) join();
    else socket.connect();
    return () => {
      Object.entries(handlers).forEach(([event, handler]) => socket.off(event, handler));
      socket.emit('STOP_SPECTATING', {});
    };
  }, [roomId]);

  const back = (
    <button
      className="self-start bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] text-sm px-3 py-1.5 rounded hover:bg-[#252b3d] transition"
      onClick={onBack}
    >
      &lt; Back
    </button>
  );

  if (!view) {
    return (
      <div className="min-h-screen bg-[#0B0E14] flex flex-col items-center p-4 gap-6">
        {back}
        <p className="text-gray-300">{error || 'Joining match...'}</p>
      </div>
    );
  }

  const { game, playerInfo } = view;
  const p1 = game.players.p1;
  const p2 = game.players.p2;
  const size = game.gridSize;
  const nameOf = (userId) => (userId === p1.userId ? p1.username : p2.username);

  let status = `${nameOf(game.turn)}'s turn - ${game.actionPoints} AP`;
  if (choosing) status = 'Defender is choosing which unit to shield...';
  if (goneId !== null) status = `${nameOf(goneId)} disconnected`;
  if (error) status = error;
  if (result?.winnerId !== undefined) status = `${nameOf(result.winnerId)} wins!`;
  if (result?.draw) status = 'DRAW';
  if (result?.cancelled) status = 'Match cancelled';

  const card = (side, player) => (
    <PlayerCard
      side={side}
      username={player.username}
      isYou={false}
      isTurn={!result && game.turn === player.userId}
      unitsAlive={game.units.filter((u) => u.owner === player.userId && u.hp > 0).length}
      unitsTotal={game.units.filter((u) => u.owner === player.userId).length}
      elo={playerInfo[player.userId]?.elo}
      rank={playerInfo[player.userId]?.rank}
    />
  );

  const renderUnit = (unit) => {
    const color = unit.owner === p1.userId ? '#00D2FF' : '#FF2E63';
    if (unit.hp <= 0) return <Grave ownerColor={color} />;
    const ratio = unit.maxHp ? unit.hp / unit.maxHp : 0;
    return (
      <div className="relative flex items-center justify-center w-[82%] aspect-square rounded-full" style={{ backgroundColor: color }}>
        <UnitIcon type={unit.type} />
        <div className="absolute -bottom-0.5 left-0 right-0 h-1.5 bg-gray-700 rounded">
          <div
            className="h-full rounded"
            style={{ width: `${ratio * 100}%`, backgroundColor: ratio > 0.5 ? '#00FF66' : ratio > 0.25 ? '#FFB800' : '#FF2E63' }}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="p-2 sm:p-4 bg-[#0B0E14] min-h-screen flex flex-col items-center gap-3">
      {back}
      <p className="text-gray-500 text-xs tracking-wider">SPECTATING</p>
      <p className="text-[#FFB800] font-semibold text-center">{status}</p>
      <div className="w-full max-w-[504px] grid grid-cols-2 gap-2">
        {card('BLUE', p1)}
        {card('RED', p2)}
      </div>
      <div className="w-full max-w-[504px] grid" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, gap: '2px' }}>
        {Array.from({ length: size * size }, (_, i) => {
          const x = i % size;
          const y = Math.floor(i / size);
          const unit = game.units.find((u) => u.x === x && u.y === y);
          return (
            <div key={i} className="aspect-square min-w-0 min-h-0 flex items-center justify-center border border-cyan-500/20 bg-[#1A202C]">
              {unit && renderUnit(unit)}
            </div>
          );
        })}
      </div>
      <div className="w-full max-w-[504px] h-64">
        <MoveHistory log={log} players={game.players} />
      </div>
    </div>
  );
}
