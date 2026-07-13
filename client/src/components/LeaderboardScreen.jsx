import React, { useEffect, useState } from 'react';
import { getLeaderboard } from '../api/auth';

function LeaderboardScreen({ currentUserId, onBack }) {
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;
    getLeaderboard()
      .then((data) => {
        if (isMounted) setLeaderboard(data);
      })
      .catch((err) => {
        if (isMounted) setError(err.message);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center">
        <p className="text-[#00D2FF] text-xl">Loading leaderboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center">
        <p className="text-[#FF2E63] text-xl">Error: {error}</p>
      </div>
    );
  }

  const rankStyle = (rank) => {
    if (rank === 1) return 'text-[#FFB800]'; // gold/amber
    if (rank === 2) return 'text-gray-400';
    if (rank === 3) return 'text-[#CD7F32]'; // bronze-like
    return '';
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] relative">
      <button
        className="fixed top-4 left-4 bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] text-sm px-3 py-1.5 rounded hover:bg-[#252b3d] transition z-50"
        onClick={onBack}
      >
        &lt; Back
      </button>
      <h1 className="text-4xl font-bold text-[#00D2FF] text-center mt-8">LEADERBOARD</h1>
      <div className="max-w-3xl mx-auto mt-6">
        <div className="bg-[#1A202C] border border-cyan-500/20 rounded-lg divide-y divide-cyan-500/10">
          {leaderboard.map((row) => (
            <div
              key={row.id}
              className={`flex justify-between items-center p-3 ${row.id === currentUserId ? 'bg-cyan-500/10' : ''}`}
            >
              <span className={`w-8 ${rankStyle(row.rank)}`}>#{row.rank}</span>
              <span className="flex-1 text-[#00D2FF] ml-4">{row.username}</span>
              <span className="w-20 text-[#00D2FF] text-right">{row.elo_rating}</span>
              <span className="w-20 text-[#00FF66] text-right">{row.win_percent}%</span>
              <span className="w-20 text-white text-right">{row.matches_played}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default LeaderboardScreen;
