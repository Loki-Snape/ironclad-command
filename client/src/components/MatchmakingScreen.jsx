import { useEffect, useState } from 'react';
import { socket } from '../socket';

const formatTime = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export default function MatchmakingScreen({ user, practice, level, onTossStart, onCancel }) {
  // Only an estimate for show, picked once per search. It does not affect matchmaking.
  const [expected] = useState(() => 15 + Math.floor(Math.random() * 31));
  const [elapsed, setElapsed] = useState(0);

  // Counted from the start time, so a background tab does not fall behind.
  useEffect(() => {
    const startedAt = Date.now();
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 250);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!socket.connected) {
      socket.connect();
    }
    socket.emit(practice ? 'PLAY_BOT' : 'FIND_MATCH', { userId: user.id, username: user.username, level });

    const handleTossStart = (data) => {
      onTossStart(data);
    };
    socket.on('TOSS_START', handleTossStart);

    return () => {
      socket.off('TOSS_START', handleTossStart);
      socket.emit('CANCEL_MATCH', { userId: user.id });
    };
  }, [user, practice, level, onTossStart]);

  return (
    <div className="min-h-screen bg-[#0B0E14] flex flex-col items-center justify-center space-y-6">
      <h1 className="text-4xl font-bold text-[#00D2FF]">IRONCLAD COMMAND</h1>
      <div className="text-[#FFB800] animate-pulse text-lg">
        {practice ? `Starting match against ${level}...` : 'Searching for opponent...'}
      </div>
      <div className="text-white">
        {user.username} (ELO: {user.elo_rating})
      </div>
      {!practice && (
        <div className="text-center">
          <p className="text-white text-3xl font-bold tabular-nums">{formatTime(elapsed)}</p>
          <p className="text-gray-400 text-sm">Expected wait: {formatTime(expected)}</p>
        </div>
      )}
      <div className="border-4 border-[#00D2FF] rounded-full w-12 h-12 animate-spin"></div>
      <button
        className="mt-4 px-4 py-2 bg-[#1A202C] border border-[#FF2E63] text-[#FF2E63] rounded hover:bg-[#FF2E63] hover:text-[#0B0E14] transition"
        onClick={() => {
          socket.emit('CANCEL_MATCH', { userId: user.id });
          if (onCancel) onCancel();
        }}
      >
        Cancel Search
      </button>
    </div>
  );
}
