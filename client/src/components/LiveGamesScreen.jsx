import { useEffect, useState } from 'react';
import { socket } from '../socket';

export default function LiveGamesScreen({ onWatch, onBack }) {
  const [games, setGames] = useState(null);

  useEffect(() => {
    const load = () => socket.emit('LIST_GAMES', {});
    const onList = (data) => setGames(data.games);
    socket.on('GAMES_LIST', onList);
    socket.on('connect', load);
    if (socket.connected) load();
    else socket.connect();
    const id = setInterval(() => {
      if (socket.connected) load();
    }, 5000);
    return () => {
      clearInterval(id);
      socket.off('GAMES_LIST', onList);
      socket.off('connect', load);
    };
  }, []);

  const name = (p) => `${p.username} (${p.elo ?? '--'})`;

  return (
    <div className="board-bg min-h-screen px-2 pb-10">
      <button
        className="fixed top-4 left-4 bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] text-sm px-3 py-1.5 rounded hover:bg-[#252b3d] transition z-50"
        onClick={onBack}
      >
        &lt; Back
      </button>
      <h1 className="text-4xl font-bold text-[#00D2FF] text-center pt-16 mb-2">LIVE MATCHES</h1>
      <p className="text-center text-gray-400 text-sm mb-6">The list refreshes every 5 seconds</p>
      <div className="max-w-2xl mx-auto flex flex-col gap-2">
        {games === null && <p className="text-center text-gray-400">Loading matches...</p>}
        {games !== null && games.length === 0 && (
          <p className="text-center text-gray-400">No matches are being played right now.</p>
        )}
        {games?.map((game) => (
          <div key={game.roomId} className="flex items-center gap-3 bg-[#1A202C] border border-cyan-500/20 border-t-4 border-t-[#00D2FF] rounded-lg px-4 py-3">
            <div className="flex-1 min-w-0">
              <p className="text-[#00D2FF] text-sm truncate">{name(game.p1)}</p>
              <p className="text-[#FF2E63] text-sm truncate">{name(game.p2)}</p>
              <p className="text-gray-500 text-xs">Turn {game.turnNumber}</p>
            </div>
            <button
              className="bg-[#00D2FF] text-[#0B0E14] font-semibold px-4 py-2 rounded"
              onClick={() => onWatch(game.roomId)}
            >
              WATCH
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
