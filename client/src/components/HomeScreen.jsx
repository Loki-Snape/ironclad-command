function HomeScreen({ user, onFindMatch, onPlayBots, onWatchLive, onViewLeaderboard, onViewProfile, onHowToPlay, onAlmanac, onFeedback, onLogout }) {
  const secondary = 'w-full bg-[#1A202C] border px-4 py-2 rounded hover:bg-[#252b3d] transition';
  const blue = secondary + ' border-cyan-500/20 text-[#00D2FF]';

  return (
    <div className="min-h-screen bg-[#0B0E14] flex flex-col items-center justify-center text-center px-4 pt-16 pb-6">
      <button
        className="fixed top-4 right-4 bg-[#1A202C] border border-cyan-500/20 text-[#FF2E63] text-sm px-3 py-1.5 rounded hover:bg-[#252b3d] transition z-50"
        onClick={onLogout}
      >
        Logout
      </button>

      <h1 className="text-3xl sm:text-4xl font-bold text-[#00D2FF] mb-1">IRONCLAD COMMAND</h1>
      <p className="text-[#FF2E63] mb-5">Tactical 3v3 Mech Squad Warfare</p>

      <div className="w-full max-w-xs bg-[#1A202C] border border-cyan-500/20 rounded-lg p-4 mb-5">
        <h2 className="text-xl font-semibold text-white break-all">{user.username}</h2>
        <p className="text-[#00D2FF]">ELO Rating: {user.elo_rating}</p>
        <p className="text-gray-400 text-sm">Wins: {user.wins} | Losses: {user.losses} | Draws: {user.draws ?? 0}</p>
      </div>

      <div className="w-full max-w-xs flex flex-col gap-2">
        <button
          className="w-full bg-[#00D2FF] text-[#0B0E14] font-bold py-3 rounded-lg text-xl hover:bg-[#00B2FF] transition"
          onClick={onFindMatch}
        >
          FIND MATCH
        </button>
        <button className={secondary + ' border-[#00FF66]/40 text-[#00FF66]'} onClick={onPlayBots}>
          PLAY WITH BOTS
        </button>
        <button className={secondary + ' border-[#FFB800]/40 text-[#FFB800]'} onClick={onWatchLive}>
          WATCH LIVE
        </button>
        <button className={blue} onClick={onViewLeaderboard}>LEADERBOARD</button>
        <button className={blue} onClick={onViewProfile}>MY PROFILE</button>
        <div className="grid grid-cols-2 gap-2">
          <button className={blue + ' text-sm'} onClick={onHowToPlay}>HOW TO PLAY</button>
          <button className={blue + ' text-sm'} onClick={onAlmanac}>ALMANAC</button>
        </div>
        <button className="text-sm text-gray-400 underline py-1 hover:text-[#00D2FF]" onClick={onFeedback}>
          Report a bug or give feedback
        </button>
      </div>
    </div>
  );
}

export default HomeScreen;
