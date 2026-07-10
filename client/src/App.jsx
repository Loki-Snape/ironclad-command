import { useState } from 'react';
import AuthScreen from './components/AuthScreen';
import MatchmakingScreen from './components/MatchmakingScreen';
import BattleGrid from './components/BattleGrid';

function App() {
  const [user, setUser] = useState(null);
  const [gameData, setGameData] = useState(null);
  const [gameResult, setGameResult] = useState(null);

  // Helper to get ELO change for current user
  const getEloChange = () => {
    if (!gameResult || !user) return null;
    const isP1 = gameResult.isP1; // set in enriched payload
    const change = isP1 ? gameResult.eloChanges?.p1 : gameResult.eloChanges?.p2;
    return change;
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center">
      {user ? (
        gameData ? (
          gameResult ? (
            <div className="text-center flex flex-col items-center">
  <h1
    className="text-5xl font-bold mb-4"
    style={{ color: gameResult.isCurrentUserWinner ? '#00FF66' : '#FF2E63' }}
  >
    {gameResult.isCurrentUserWinner ? 'VICTORY!' : 'DEFEAT'}
  </h1>
  <p className="text-xl text-[#00D2FF] mb-2">
    {gameResult.winnerUsername} wins!
  </p>
  {(() => {
    const change = getEloChange();
    if (change == null) return null;
    const positive = change > 0;
    return (
      <p
        className="text-lg font-semibold"
        style={{ color: positive ? '#00FF66' : '#FF2E63' }}
      >
        {positive ? `+${change}` : `${change}`} ELO
      </p>
    );
  })()}
  <button
    className="bg-[#00D2FF] text-[#0B0E14] font-semibold px-6 py-3 rounded-lg hover:bg-[#00B2FF] transition mt-4"
    onClick={() => {
      setGameData(null);
      setGameResult(null);
    }}
  >
    PLAY AGAIN
  </button>
</div>
          ) : (
            <BattleGrid
              gameData={gameData}
              currentUserId={user.id}
              onGameOver={setGameResult}
            />
          )
        ) : (
          <MatchmakingScreen user={user} onGameStarted={setGameData} />
        )
      ) : (
        <AuthScreen onAuthSuccess={setUser} />
      )}
    </div>
  );
}

export default App;
