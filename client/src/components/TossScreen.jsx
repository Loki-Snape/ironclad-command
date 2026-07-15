import { useEffect, useState } from 'react';
import { socket } from '../socket';

export default function TossScreen({ tossData, currentUserId, onGameStarted }) {
  const [guess, setGuess] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const handleResult = (payload) => {
      setResult(payload);
    };
    const handleGameStarted = (payload) => {
      onGameStarted(payload);
    };
    socket.on('TOSS_RESULT', handleResult);
    socket.on('GAME_STARTED', handleGameStarted);
    return () => {
      socket.off('TOSS_RESULT', handleResult);
      socket.off('GAME_STARTED', handleGameStarted);
    };
  }, [onGameStarted]);

  const isValid = () => {
    const n = parseInt(guess, 10);
    return !isNaN(n) && n >= 1 && n <= 100;
  };

  const lockIn = () => {
    if (!isValid()) return;
    socket.emit('SUBMIT_GUESS', { roomId: tossData.roomId, guess: Number(guess) });
    setSubmitted(true);
  };

  const { players } = tossData;
  const p1 = players.p1;
  const p2 = players.p2;
  const winnerUsername =
    result && result.winnerId === p1.userId ? p1.username :
    result && result.winnerId === p2.userId ? p2.username : '';

  return (
    <div className="min-h-screen bg-[#0B0E14] flex flex-col items-center justify-center text-center space-y-4">
      <h1 className="text-4xl font-bold text-[#00D2FF] mb-4">DETERMINING FIRST TURN</h1>

      {!submitted && (
        <div className="flex flex-col items-center gap-3 w-64">
          <input
            type="number"
            min="1"
            max="100"
            placeholder="Enter a number 1-100"
            value={guess}
            onChange={(e) => setGuess(e.target.value)}
            className="w-full px-3 py-2 bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] rounded focus:outline-none"
          />
          <button
            className="w-full bg-[#00D2FF] text-[#0B0E14] font-semibold py-2 rounded hover:bg-[#00B2FF] transition disabled:opacity-50"
            onClick={lockIn}
            disabled={!isValid()}
          >
            LOCK IN GUESS
          </button>
        </div>
      )}

      {submitted && !result && (
        <div className="text-[#FFB800] animate-pulse text-lg">Waiting for opponent...</div>
      )}

      {result && (
        <div className="bg-[#1A202C] border border-cyan-500/20 rounded-lg p-6 w-80 text-center">
          <p className="text-white text-xl mb-2">Target Number: {result.target}</p>
          <p className={p1.userId === result.winnerId ? 'text-[#00FF66]' : 'text-gray-400'}>{p1.username}: {result.p1Guess}</p>
          <p className={p2.userId === result.winnerId ? 'text-[#00FF66]' : 'text-gray-400'}>{p2.username}: {result.p2Guess}</p>
          <p className="text-[#00D2FF] font-bold text-xl mt-4">{winnerUsername} goes first!</p>
          <p className="text-gray-500 animate-pulse mt-2">Starting battle...</p>
        </div>
      )}
    </div>
  );
}
