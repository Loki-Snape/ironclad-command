import { useEffect } from 'react';
import { socket } from '../socket';

export default function MatchmakingScreen({ user, onGameStarted, onCancel }) {
  useEffect(() => {
    if (!socket.connected) {
      socket.connect();
    }
    // Emit request to find a match
    socket.emit('FIND_MATCH', { userId: user.id, username: user.username });

    const handleGameStarted = (data) => {
      onGameStarted(data);
    };
    socket.on('GAME_STARTED', handleGameStarted);

    // Cleanup listener on unmount (keep socket connection alive)
    return () => {
      socket.off('GAME_STARTED', handleGameStarted);
    };
  }, [user, onGameStarted]);

  return (
    <div className="min-h-screen bg-[#0B0E14] flex flex-col items-center justify-center space-y-6">
      <h1 className="text-4xl font-bold text-[#00D2FF]">IRONCLAD COMMAND</h1>
      <div className="text-[#FFB800] animate-pulse text-lg">
        Searching for opponent...
      </div>
      <div className="text-white">
        {user.username} (ELO: {user.elo_rating})
      </div>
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
