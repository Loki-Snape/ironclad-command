import { useState, useEffect } from 'react';
import AuthScreen from './components/AuthScreen';
import HomeScreen from './components/HomeScreen';
import MatchmakingScreen from './components/MatchmakingScreen';
import TossScreen from './components/TossScreen';
import BattleGrid from './components/BattleGrid';
import LeaderboardScreen from './components/LeaderboardScreen';
import ProfileScreen from './components/ProfileScreen';
import { checkSession, logout } from './api/auth';
import { socket } from './socket';

function App() {
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [screen, setScreen] = useState('home');
  const [tossData, setTossData] = useState(null);
  const [gameData, setGameData] = useState(null);
  const [gameResult, setGameResult] = useState(null);

  useEffect(() => {
    checkSession()
      .then((u) => setUser(u))
      .catch(() => setUser(null))
      .finally(() => setCheckingSession(false));
  }, []);

  const getEloChange = () => {
    if (!gameResult || !user) return null;
    const isP1 = gameResult.isP1;
    return isP1 ? gameResult.eloChanges?.p1 : gameResult.eloChanges?.p2;
  };

  const handleLogout = async () => {
    await logout();
    if (socket.connected) socket.disconnect();
    setUser(null);
    setScreen('home');
    setTossData(null);
    setGameData(null);
    setGameResult(null);
  };

  const handleGameStarted = (data) => {
    setGameData(data);
    setScreen('battle');
  };

  const handleGameOver = (result) => {
    setGameResult(result);
    setScreen('gameover');
  };

  const handlePlayAgain = () => {
    setGameData(null);
    setGameResult(null);
    setScreen('home');
  };

  const handleCancelSearch = () => {
    setScreen('home');
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center">
        <p className="text-[#00D2FF] text-2xl">Loading...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthSuccess={(u) => { setUser(u); setScreen('home'); }} />;
  }

  if (screen === 'battle' && gameData) {
    return (
      <BattleGrid
        gameData={gameData}
        currentUserId={user.id}
        onGameOver={handleGameOver}
      />
    );
  }

  if (screen === 'gameover' && gameResult) {
    const change = getEloChange();
    const positive = change > 0;
    return (
      <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center">
        <button
          className="fixed top-4 right-4 bg-[#1A202C] border border-cyan-500/20 text-[#FF2E63] text-sm px-3 py-1.5 rounded hover:bg-[#252b3d] transition z-50"
          onClick={handleLogout}
        >
          Logout
        </button>
        <div className="text-center flex flex-col items-center">
          <h1
            className="text-5xl font-bold mb-4"
            style={{ color: gameResult.isCurrentUserWinner ? '#00FF66' : '#FF2E63' }}
          >
            {gameResult.isCurrentUserWinner ? 'VICTORY!' : 'DEFEAT'}
          </h1>
          <p className="text-xl text-[#00D2FF] mb-2">{gameResult.winnerUsername} wins!</p>
          {change != null && (
            <p className="text-lg font-semibold" style={{ color: positive ? '#00FF66' : '#FF2E63' }}>
              {positive ? `+${change}` : `${change}`} ELO
            </p>
          )}
          <button
            className="bg-[#00D2FF] text-[#0B0E14] font-semibold px-6 py-3 rounded-lg hover:bg-[#00B2FF] transition mt-4"
            onClick={handlePlayAgain}
          >
            PLAY AGAIN
          </button>
        </div>
      </div>
    );
  }

  if (screen === 'toss' && tossData) {
    return (
      <TossScreen
        tossData={tossData}
        currentUserId={user.id}
        onGameStarted={handleGameStarted}
      />
    );
  }

  if (screen === 'matchmaking') {
    return (
      <MatchmakingScreen
        user={user}
        onTossStart={(data) => { setTossData(data); setScreen('toss'); }}
        onCancel={handleCancelSearch}
      />
    );
  }

  if (screen === 'leaderboard') {
    return (
      <LeaderboardScreen
        currentUserId={user.id}
        onBack={() => setScreen('home')}
      />
    );
  }

  if (screen === 'profile') {
    return (
      <ProfileScreen
        userId={user.id}
        onBack={() => setScreen('home')}
      />
    );
  }

  return (
    <HomeScreen
      user={user}
      onFindMatch={() => setScreen('matchmaking')}
      onViewLeaderboard={() => setScreen('leaderboard')}
      onViewProfile={() => setScreen('profile')}
      onLogout={handleLogout}
    />
  );
}

export default App;
