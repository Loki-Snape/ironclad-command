import { useState, useEffect, useRef } from 'react';
import AuthScreen from './components/AuthScreen';
import HomeScreen from './components/HomeScreen';
import MatchmakingScreen from './components/MatchmakingScreen';
import TossScreen from './components/TossScreen';
import BattleGrid from './components/BattleGrid';
import LeaderboardScreen from './components/LeaderboardScreen';
import ProfileScreen from './components/ProfileScreen';
import LiveGamesScreen from './components/LiveGamesScreen';
import SpectatorScreen from './components/SpectatorScreen';
import HowToPlayScreen from './components/HowToPlayScreen';
import AlmanacScreen from './components/AlmanacScreen';
import FeedbackScreen from './components/FeedbackScreen';
import BotLevelScreen from './components/BotLevelScreen';
import CreatorScreen from './components/CreatorScreen';
import ReplayScreen from './components/ReplayScreen';
import { checkSession, logout } from './api/auth';
import { socket } from './socket';

const ROOM_KEY = 'ironclad_active_room';
const saveRoom = (roomId) => { try { sessionStorage.setItem(ROOM_KEY, String(roomId)); } catch { /* ignore */ } };
const clearRoom = () => { try { sessionStorage.removeItem(ROOM_KEY); } catch { /* ignore */ } };
const hasRoom = () => { try { return !!sessionStorage.getItem(ROOM_KEY); } catch { return false; } };
const DRAW_REASON_TEXT = {
  mutual_skip: 'Both players passed their turns twice in a row.',
  no_damage: 'No damage was dealt for too many turns.',
  repetition: 'The same position repeated too many times.',
  no_moves: 'A player is trapped with no possible moves, and no enemy can ever reach them.',
  agreement: 'Both players agreed to a draw.',
  mutual_destruction: 'Both squads were wiped out by the same blast.',
  debug: 'Draw triggered by a debug command.',
};

function App() {
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [screen, setScreen] = useState('home');
  const [practice, setPractice] = useState(false);  // true while playing with bots
  const [botLevel, setBotLevel] = useState('Tuk-Tuk');
  const [tossData, setTossData] = useState(null);
  const [gameData, setGameData] = useState(null);
  const [gameResult, setGameResult] = useState(null);
  const [drawResult, setDrawResult] = useState(null);
  const [notice, setNotice] = useState(null);   // { title, message } for the 'notice' screen
  const [battleKey, setBattleKey] = useState(0);
  const userIdRef = useRef(null);
  const [watchRoomId, setWatchRoomId] = useState(null);
  const [replayId, setReplayId] = useState(null);
  const [showHelp, setShowHelp] = useState(false);
  const [showAlmanac, setShowAlmanac] = useState(false);
  const [showCreator, setShowCreator] = useState(false);
  const watchingRef = useRef(false);
  useEffect(() => { watchingRef.current = screen === 'watch'; }, [screen]);
  const refreshUser = () => { checkSession().then((u) => { if (u) setUser(u); }).catch(() => {}); };

  useEffect(() => {
    checkSession()
      .then((u) => {
        setUser(u);
        if (u) {
          userIdRef.current = u.id;
          if (hasRoom()) {
            if (!socket.connected) socket.connect();
            else socket.emit('REJOIN_GAME', { userId: u.id });
          }
        }
      })
      .catch(() => setUser(null))
      .finally(() => setCheckingSession(false));
  }, []);

  useEffect(() => {
    const onConnect = () => {
      if (hasRoom() && userIdRef.current != null) socket.emit('REJOIN_GAME', { userId: userIdRef.current });
    };
    const onRejoined = (payload) => {
      saveRoom(payload.roomId);
      setPractice(!!payload.gameState.practice);
      if (payload.gameState.practice) setBotLevel(payload.gameState.players.p2.username);
      setGameData({ roomId: payload.roomId, gameState: payload.gameState, opponentDisconnected: payload.opponentDisconnected, pendingDrawOffer: payload.pendingDrawOffer, log: payload.log || [], playerInfo: payload.playerInfo || {}, pendingChoice: payload.pendingChoice });
      setBattleKey((k) => k + 1);
      setShowHelp(false);
      setShowAlmanac(false);
      setShowCreator(false);
      setScreen('battle');
    };
    const onRejoinFailed = () => {
      refreshUser();
      clearRoom();
      setGameData(null);
      setTossData(null);
      setNotice({ title: 'MATCH ENDED', message: 'Your previous match is no longer active. It may have ended in a forfeit or a draw while you were away.' });
      setScreen('notice');
    };
    const onMatchCancelled = ({ reason }) => {
      if (watchingRef.current) return;
      clearRoom();
      setGameData(null);
      setTossData(null);
      setNotice({ title: 'MATCH CANCELLED', message: reason === 'opponent_left_toss' ? 'Your opponent left during the toss. No ELO was changed.' : 'Both players disconnected. No ELO was changed.' });
      setScreen('notice');
    };

    const onConnectError = (err) => {
      if (err.message !== 'unauthorized') return;
      socket.sendBuffer = [];
      clearRoom();
      userIdRef.current = null;
      setGameData(null);
      setTossData(null);
      setScreen('home');
      setUser(null);
    };

    socket.on('connect', onConnect);
    socket.on('connect_error', onConnectError);
    socket.on('REJOINED', onRejoined);
    socket.on('REJOIN_FAILED', onRejoinFailed);
    socket.on('MATCH_CANCELLED', onMatchCancelled);

    return () => {
      socket.off('connect', onConnect);
      socket.off('connect_error', onConnectError);
      socket.off('REJOINED', onRejoined);
      socket.off('REJOIN_FAILED', onRejoinFailed);
      socket.off('MATCH_CANCELLED', onMatchCancelled);
    };
  }, []);

  const getEloChange = () => {
    if (!gameResult || !user) return null;
    const isP1 = gameResult.isP1;
    return isP1 ? gameResult.eloChanges?.p1 : gameResult.eloChanges?.p2;
  };

  const handleLogout = async () => {
    await logout();
    if (socket.connected) socket.disconnect();
    userIdRef.current = null;
    clearRoom();
    setUser(null);
    setScreen('home');
    setTossData(null);
    setGameData(null);
    setGameResult(null);
    setDrawResult(null);
  };

  const handleGameStarted = (data) => {
    saveRoom(data.roomId);
    setGameData(data);
    setScreen('battle');
  };

  const handleGameOver = (result) => {
    clearRoom();
    refreshUser();
    setGameResult(result);
    setScreen('gameover');
  };

  const handleGameDraw = (result) => {
    clearRoom();
    refreshUser();
    setDrawResult(result);
    setScreen('draw');
  };

  const handlePlayAgain = () => {
    setGameData(null);
    setGameResult(null);
    setDrawResult(null);
    setTossData(null);
    setNotice(null);
    clearRoom();
    setScreen('matchmaking');
  };

  const handleGoHome = () => {
    setGameData(null);
    setGameResult(null);
    setDrawResult(null);
    setTossData(null);
    setNotice(null);
    clearRoom();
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

  if (showCreator && screen === 'home') {
    return <CreatorScreen onBack={() => setShowCreator(false)} />;
  }

  if (showAlmanac && screen === 'home') {
    return <AlmanacScreen onBack={() => setShowAlmanac(false)} />;
  }

  if (showHelp && screen === 'home') {
    return <HowToPlayScreen onBack={() => setShowHelp(false)} />;
  }

  if (!user) {
    return <AuthScreen onCreator={() => setShowCreator(true)} onAlmanac={() => setShowAlmanac(true)} onHowToPlay={() => setShowHelp(true)} onAuthSuccess={(u) => { setUser(u); userIdRef.current = u.id; setScreen('home'); }} />;
  }

  if (screen === 'notice' && notice) {
    return (
      <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center">
        <div className="text-center flex flex-col items-center">
          <h1 className="text-4xl font-bold mb-4" style={{ color: '#FFB800' }}>
            {notice.title}
          </h1>
          <p className="text-gray-300 mb-4 max-w-md">{notice.message}</p>
          <div className="flex gap-3 mt-4">
            <button
              className="bg-[#00D2FF] text-[#0B0E14] font-semibold px-6 py-3 rounded-lg hover:bg-[#00B2FF] transition"
              onClick={handlePlayAgain}
            >
              PLAY AGAIN
            </button>
            <button
              className="bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] font-semibold px-6 py-3 rounded-lg hover:bg-[#252b3d] transition"
              onClick={handleGoHome}
            >
              HOME
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (screen === 'battle' && gameData) {
    return (
      <BattleGrid
        key={battleKey}
        gameData={gameData}
        currentUserId={user.id}
        onGameOver={handleGameOver}
        onGameDraw={handleGameDraw}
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
          {gameResult.reason === 'forfeit' && (
            <p className="text-sm text-gray-300 mb-2">
              {gameResult.isCurrentUserWinner ? 'Your opponent disconnected and forfeited.' : 'You forfeited by disconnecting.'}
            </p>
          )}
          {gameResult.reason === 'resign' && (
            <p className="text-sm text-gray-300 mb-2">
              {gameResult.isCurrentUserWinner ? 'Your opponent resigned.' : 'You resigned.'}
            </p>
          )}
          {change != null && (
            <p className="text-lg font-semibold" style={{ color: positive ? '#00FF66' : '#FF2E63' }}>
              {positive ? `+${change}` : `${change}`} ELO
            </p>
          )}
          <div className="flex gap-3 mt-4">
            <button
              className="bg-[#00D2FF] text-[#0B0E14] font-semibold px-6 py-3 rounded-lg hover:bg-[#00B2FF] transition"
              onClick={handlePlayAgain}
            >
              PLAY AGAIN
            </button>
            <button
              className="bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] font-semibold px-6 py-3 rounded-lg hover:bg-[#252b3d] transition"
              onClick={handleGoHome}
            >
              HOME
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (screen === 'draw' && drawResult) {
    const drawChange = drawResult.isP1 ? drawResult.eloChanges?.p1 : drawResult.eloChanges?.p2;
    return (
      <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center">
        <button
          className="fixed top-4 right-4 bg-[#1A202C] border border-cyan-500/20 text-[#FF2E63] text-sm px-3 py-1.5 rounded hover:bg-[#252b3d] transition z-50"
          onClick={handleLogout}
        >
          Logout
        </button>
        <div className="text-center flex flex-col items-center">
          <h1 className="text-5xl font-bold mb-4" style={{ color: '#FFB800' }}>DRAW</h1>
          <p className="text-gray-300 mb-2 max-w-md">{DRAW_REASON_TEXT[drawResult.reason] || 'The match ended in a draw.'}</p>
          {drawChange != null && (
            <p className="text-lg font-semibold" style={{ color: drawChange > 0 ? '#00FF66' : drawChange < 0 ? '#FF2E63' : '#9CA3AF' }}>
              {drawChange > 0 ? `+${drawChange}` : `${drawChange}`} ELO
            </p>
          )}
          <div className="flex gap-3 mt-4">
            <button
              className="bg-[#00D2FF] text-[#0B0E14] font-semibold px-6 py-3 rounded-lg hover:bg-[#00B2FF] transition"
              onClick={handlePlayAgain}
            >
              PLAY AGAIN
            </button>
            <button
              className="bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] font-semibold px-6 py-3 rounded-lg hover:bg-[#252b3d] transition"
              onClick={handleGoHome}
            >
              HOME
            </button>
          </div>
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
        practice={practice}
        level={botLevel}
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

  if (screen === 'live') {
    return (
      <LiveGamesScreen
        onWatch={(roomId) => { setWatchRoomId(roomId); setScreen('watch'); }}
        onBack={() => setScreen('home')}
      />
    );
  }

  if (screen === 'watch' && watchRoomId) {
    return <SpectatorScreen key={watchRoomId} roomId={watchRoomId} onBack={() => setScreen('live')} />;
  }

  if (screen === 'levels') {
    return (
      <BotLevelScreen
        onPick={(name) => { setBotLevel(name); setPractice(true); setScreen('matchmaking'); }}
        onBack={() => setScreen('home')}
      />
    );
  }

  if (screen === 'feedback') {
    return <FeedbackScreen onBack={() => setScreen('home')} />;
  }

  if (screen === 'replay' && replayId !== null) {
    return <ReplayScreen key={replayId} matchId={replayId} onBack={() => setScreen('profile')} />;
  }

  if (screen === 'profile') {
    return (
      <ProfileScreen
        userId={user.id}
        onBack={() => setScreen('home')}
        onWatch={(matchId) => { setReplayId(matchId); setScreen('replay'); }}
      />
    );
  }

  return (
    <HomeScreen
      user={user}
      onFindMatch={() => { setPractice(false); setScreen('matchmaking'); }}
      onPlayBots={() => setScreen('levels')}
      onWatchLive={() => setScreen('live')}
      onHowToPlay={() => setShowHelp(true)}
      onAlmanac={() => setShowAlmanac(true)}
      onCreator={() => setShowCreator(true)}
      onViewLeaderboard={() => setScreen('leaderboard')}
      onFeedback={() => setScreen('feedback')}
      onViewProfile={() => setScreen('profile')}
      onLogout={handleLogout}
    />
  );
}

export default App;
