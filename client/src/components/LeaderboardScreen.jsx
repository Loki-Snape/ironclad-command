import React, { useEffect, useRef, useState } from 'react';
import { getLeaderboard } from '../api/auth';

function LeaderboardScreen({ currentUserId, onBack }) {
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [me, setMe] = useState(null);
  const [rowVisible, setRowVisible] = useState(true);
  const myRowRef = useRef(null);

  useEffect(() => {
    let isMounted = true;
    getLeaderboard()
      .then((data) => {
        if (isMounted) {
          setLeaderboard(data.leaderboard);
          setMe(data.me);
        }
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

  useEffect(() => {
    const row = myRowRef.current;
    if (!row) return undefined;
    // The bottom margin is the space the pinned bar covers.
    const observer = new IntersectionObserver(
      ([entry]) => setRowVisible(entry.isIntersecting),
      { rootMargin: '0px 0px -72px 0px', threshold: 0 }
    );
    observer.observe(row);
    return () => observer.disconnect();
  }, [leaderboard, loading]);

  const inList = leaderboard.some((row) => row.id === currentUserId);
  const showBar = me !== null && (!inList || !rowVisible);

  if (loading) {
    return (
      <div className="board-bg min-h-screen flex items-center justify-center">
        <p className="text-[#00D2FF] text-xl">Loading leaderboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="board-bg min-h-screen flex items-center justify-center">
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

  const GRID = 'grid grid-cols-[3rem_minmax(0,1fr)_4rem_6rem] sm:grid-cols-[3.5rem_minmax(0,1fr)_4.5rem_4.5rem_5rem_6.5rem] items-center gap-2 px-4';

  return (
    <div className="board-bg min-h-screen relative pb-24">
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
          <div className="sm:min-w-[34rem] bg-[#1A202C] border border-cyan-500/20 border-t-4 border-t-[#00D2FF] rounded-lg overflow-hidden">
            <div className={GRID + ' py-3 bg-[#0F1520] border-b border-cyan-500/20 text-xs uppercase tracking-wider text-gray-400'}>
              <span>RANK</span>
              <span>USERNAME</span>
              <span className="text-right">ELO</span>
              <span className="hidden sm:block text-right">WIN %</span>
              <span className="hidden sm:block text-right">MATCHES</span>
              <span className="text-right">W / L / D</span>
            </div>
            {leaderboard.length === 0 ? (
              <p className="text-center text-gray-400 py-8">No players yet.</p>
            ) : (
              leaderboard.map((row) => (
                <div
                  key={row.id}
                  ref={row.id === currentUserId ? myRowRef : null}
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
                    <span className="hidden sm:block text-right text-gray-500">—</span>
                  ) : (
                    <span className={`hidden sm:block text-right ${row.win_percent >= 50 ? 'text-[#00FF66]' : 'text-[#FFB800]'}`}>
                      {row.win_percent}%
                    </span>
                  )}
                  <span className="hidden sm:block text-right text-white">{row.matches_played}</span>
                  <span className="text-right text-sm text-gray-300">{`${row.wins} / ${row.losses} / ${row.draws ?? 0}`}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      {showBar && (
        <div className="fixed bottom-0 left-0 right-0 z-50 px-2 pb-3">
          <div className="max-w-3xl mx-auto flex items-center gap-3 bg-[#0F1520] border border-[#00D2FF] rounded-lg px-4 py-3">
            <span className="font-semibold text-white">#{me.rank}</span>
            <span className="flex-1 min-w-0 truncate text-[#00D2FF]">{me.username}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded border border-[#00D2FF] text-[#00D2FF]">YOU</span>
            <span className="font-semibold text-[#00D2FF]">{me.elo_rating} ELO</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default LeaderboardScreen;
