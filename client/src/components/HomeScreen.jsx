function HomeScreen({ user, onFindMatch, onPlayBots, onWatchLive, onViewLeaderboard, onViewProfile, onHowToPlay, onAlmanac, onFeedback, onCreator, onLogout }) {
  const tile = 'bg-[#1A202C] border rounded-lg py-3 text-sm font-semibold hover:bg-[#252b3d] transition';
  const blue = tile + ' border-cyan-500/30 text-[#00D2FF]';
  const small = 'text-sm text-gray-400 hover:text-[#00D2FF] underline';
  const stats = [['Wins', user.wins, '#00FF66'], ['Losses', user.losses, '#FF2E63'], ['Draws', user.draws ?? 0, '#FFB800']];

  return (
    <div className="board-bg min-h-screen flex items-center justify-center px-4 pt-16 pb-8">
      <button
        className="fixed top-4 right-4 bg-[#1A202C] border border-cyan-500/20 text-[#FF2E63] text-sm px-3 py-1.5 rounded hover:bg-[#252b3d] transition z-50"
        onClick={onLogout}
      >
        Logout
      </button>

      <div className="w-full max-w-4xl grid gap-8 md:grid-cols-2 md:items-center">
        <div className="text-center md:text-left">
          <h1 className="text-4xl lg:text-5xl font-bold text-[#00D2FF] leading-tight">IRONCLAD COMMAND</h1>
          <p className="text-[#FF2E63] mt-2">Tactical 3v3 Mech Squad Warfare</p>
          <p className="mt-3 text-sm italic text-gray-400">
            {"\"Don't tell me what I can't do!\""} <span className="not-italic text-gray-500">~ John Locke</span>
          </p>

          <div className="mt-6 bg-[#1A202C] border border-cyan-500/20 border-l-4 border-l-[#00D2FF] rounded-lg p-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-semibold text-white break-all">{user.username}</h2>
              <p className="text-[#00D2FF] font-bold whitespace-nowrap">{user.elo_rating} ELO</p>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3 text-center">
              {stats.map(([label, value, color]) => (
                <div key={label} className="bg-[#0B0E14] rounded py-2">
                  <p className="text-xl font-bold" style={{ color }}>{value}</p>
                  <p className="text-xs text-gray-400">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="w-full max-w-sm mx-auto flex flex-col gap-3">
          <button
            className="bg-[#00D2FF] text-[#0B0E14] font-bold py-5 rounded-lg text-2xl hover:bg-[#00B2FF] transition"
            onClick={onFindMatch}
          >
            FIND MATCH
          </button>
          <div className="grid grid-cols-2 gap-3">
            <button className={tile + ' border-[#00FF66]/40 text-[#00FF66]'} onClick={onPlayBots}>PLAY WITH BOTS</button>
            <button className={tile + ' border-[#FFB800]/40 text-[#FFB800]'} onClick={onWatchLive}>WATCH LIVE</button>
            <button className={blue} onClick={onViewLeaderboard}>LEADERBOARD</button>
            <button className={blue} onClick={onViewProfile}>MY PROFILE</button>
            <button className={blue} onClick={onHowToPlay}>HOW TO PLAY</button>
            <button className={blue} onClick={onAlmanac}>ALMANAC</button>
          </div>
          <div className="flex flex-wrap justify-center gap-x-5 gap-y-1 pt-1">
            <button className={small} onClick={onFeedback}>Bugs and feedback</button>
            <button className={small} onClick={onCreator}>About the creator</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default HomeScreen;
