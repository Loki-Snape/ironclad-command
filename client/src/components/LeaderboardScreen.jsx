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
    if (rank === 1) return 'text-[#FFB800]';
    if (rank === 2) return 'text-gray-300';
    if (rank === 3) return 'text-[#CD7F32]';
    return 'text-gray-400';
  };

  const GRID = 'grid grid-cols-[3.5rem_minmax(0,1fr)_4.5rem_4.5rem_5rem_6.5rem] items-center gap-2 px-4';

  return (
    <div className="min-h-screen bg-[#0B0E14] relative">
      <button
        className="fixed top-4 left-4 bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] text-sm px-3 py-1.5 rounded hover:bg-[#252b3d] transition z-50"
        onClick={onBack}
      >
        &lt; Back
      </button>
      <h1 className="text-4xl font-bold text-[#00D2FF] text-center mt-8">LEADERBOARD</h1>
      <p className="text-center text-gray-400 text-sm mt-1">Top commanders ranked by ELO</p>
      <div className="max-w-3xl mx-auto mt-6 px-2">
        <div className="overflow-x-auto">
          <div className="min-w-[34rem] bg-[#1A202C] border border-cyan-500/20 rounded-lg overflow-hidden">
            <div className={GRID + ' py-3 bg-[#0F1520] border-b border-cyan-500/20 text-xs uppercase tracking-wider text-gray-400'}>
              <span>RANK</span>
              <span>USERNAME</span>
              <span className="text-right">ELO</span>
              <span className="text-right">WIN %</span>
              <span className="text-right">MATCHES</span>
              <span className="text-right">W / L / D</span>
            </div>
            {leaderboard.length === 0 ? (
              <p className="text-center text-gray-400 py-8">No players yet.</p>
            ) : (
              leaderboard.map((row) => (
                <div
                  key={row.id}
                  className={
                    GRID +
                    ' py-3 border-b border-cyan-500/10 last:border-b-0 hover:bg-[#252b3d] transition' +
                    (row.id === currentUserId ? ' bg-cyan-500/10 border-l-2 border-l-[#00D2FF]' : '')
                  }
                >
                  <span className={'font-semibold ' + rankStyle(row.rank)}>#{row.rank}</span>
                  <div className="flex items-center min-w-0">
                    <span className="text-[#00D2FF] truncate" title={row.username}>{row.username}</span>
                    {row.id === currentUserId && (
                      <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded border border-[#00D2FF] text-[#00D2FF] align-middle shrink-0">YOU</span>
                    )}
                  </div>
                  <span className="text-right text-[#00D2FF] font-semibold">{row.elo_rating}</span>
                  {row.matches_played === 0 ? (
                    <span className="text-right text-gray-500">—</span>
                  ) : (
                    <span className={`text-right ${row.win_percent >= 50 ? 'text-[#00FF66]' : 'text-[#FFB800]'}`}>
                      {row.win_percent}%
                    </span>
                  )}
                  <span className="text-right text-white">{row.matches_played}</span>
                  <span className="text-right text-sm text-gray-300">{`${row.wins} / ${row.losses} / ${row.draws ?? 0}`}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default LeaderboardScreen;
