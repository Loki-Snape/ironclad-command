import { useState } from 'react';
import AuthScreen from './components/AuthScreen';
import MatchmakingScreen from './components/MatchmakingScreen';

function App() {
  const [user, setUser] = useState(null);
  const [gameData, setGameData] = useState(null);

  return (
    <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center">
      {user ? (
        gameData ? (
          <div className="text-center text-[#00FF66]">
            <h1 className="text-4xl font-bold">Match Found! Room: {gameData.roomId}</h1>
          </div>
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
