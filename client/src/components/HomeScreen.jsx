import React from 'react';

function HomeScreen({ user, onFindMatch, onPlayBots, onWatchLive, onViewLeaderboard, onViewProfile, onHowToPlay, onAlmanac, onLogout }) {
  return (
    <div className="min-h-screen bg-[#0B0E14] flex flex-col items-center justify-center text-center">
      {/* Fixed Logout button */}
      <button
        className="fixed top-4 right-4 bg-[#1A202C] border border-cyan-500/20 text-[#FF2E63] text-sm px-3 py-1.5 rounded hover:bg-[#252b3d] transition z-50"
        onClick={onLogout}
      >
        Logout
      </button>

      {/* Title */}
      <h1 className="text-4xl sm:text-5xl font-bold text-[#00D2FF] mb-4">IRONCLAD COMMAND</h1>
      <p className="text-xl text-[#FF2E63] mb-8">Tactical 3v3 Mech Squad Warfare</p>

      {/* User Card */}
      <div className="bg-[#1A202C] border border-cyan-500/20 rounded-lg p-6 mb-8 w-80">
        <h2 className="text-2xl font-semibold text-white mb-2">{user.username}</h2>
        <p className="text-[#00D2FF] mb-1">ELO Rating: {user.elo_rating}</p>
        <p className="text-gray-400 text-sm">Wins: {user.wins} | Losses: {user.losses} | Draws: {user.draws ?? 0}</p>
      </div>

       {/* Button Section */}
       <div className="flex flex-col items-center gap-3 w-72">
         <button
           className="w-full bg-[#00D2FF] text-[#0B0E14] font-bold px-8 py-4 rounded-lg text-xl hover:bg-[#00B2FF] transition"
           onClick={onFindMatch}
         >
           FIND MATCH
         </button>

         <button
           className="w-full bg-[#1A202C] border border-[#00FF66]/40 text-[#00FF66] px-6 py-2.5 rounded hover:bg-[#252b3d] transition"
           onClick={onPlayBots}
         >
           PLAY WITH BOTS
         </button>

         <button
           className="w-full bg-[#1A202C] border border-[#FFB800]/40 text-[#FFB800] px-6 py-2.5 rounded hover:bg-[#252b3d] transition"
           onClick={onWatchLive}
         >
           WATCH LIVE
         </button>

         <button
           className="w-full bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] px-6 py-2.5 rounded hover:bg-[#252b3d] transition"
           onClick={onViewLeaderboard}
         >
           LEADERBOARD
         </button>

         <button
           className="w-full bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] px-6 py-2.5 rounded hover:bg-[#252b3d] transition"
           onClick={onViewProfile}
         >
           MY PROFILE
         </button>

         <button
           className="w-full text-sm text-gray-400 underline py-1 hover:text-[#00D2FF]"
           onClick={onHowToPlay}
         >
           HOW TO PLAY
         </button>

         <button
           className="w-full text-sm text-gray-400 underline py-1 hover:text-[#00D2FF]"
           onClick={onAlmanac}
         >
           ALMANAC
         </button>
       </div>
    </div>
  );
}

export default HomeScreen;
