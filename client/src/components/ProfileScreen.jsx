import BackButton from './BackButton';
import React, { useEffect, useState } from 'react';
import { getProfile, getMatchHistory } from '../api/auth';
import DeckBuilder from './DeckBuilder';

const RESULT_STYLE = {
  win: { label: 'WIN', color: '#00FF66' },
  loss: { label: 'LOSS', color: '#FF2E63' },
  draw: { label: 'DRAW', color: '#FFB800' },
  unknown: { label: '?', color: '#9CA3AF' },
};

const formatDate = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

const formatChange = (change) => {
  if (change === null || change === undefined) return '-';
  return change > 0 ? `+${change}` : `${change}`;
};

function MatchHistory({ userId, onWatch }) {
  const [matches, setMatches] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;
    getMatchHistory(userId)
      .then((data) => {
        if (isMounted) setMatches(data);
      })
      .catch((err) => {
        if (isMounted) setError(err.message);
      });
    return () => {
      isMounted = false;
    };
  }, [userId]);

  let body;
  if (error) {
    body = <p className="text-[#FF2E63] text-sm text-center">Could not load match history. Go back and open your profile again.</p>;
  } else if (matches === null) {
    body = <p className="text-gray-400 text-sm text-center">Loading matches...</p>;
  } else if (matches.length === 0) {
    body = <p className="text-gray-400 text-sm text-center">No matches yet. Find a match to start your record.</p>;
  } else {
    body = (
      <ul className="scroll-hover max-h-80 overflow-y-auto bg-[#1A202C] border border-cyan-500/20 border-t-4 border-t-[#00D2FF] rounded-lg">
        {matches.map((match) => {
          const style = RESULT_STYLE[match.result] || RESULT_STYLE.unknown;
          const opponent = typeof match.opponent === 'string' ? match.opponent : match.opponent?.username;
          return (
            <li key={match.id} className="flex items-center gap-3 px-4 py-2 border-b border-cyan-500/10 last:border-b-0">
              <span className="w-12 shrink-0 text-sm font-bold" style={{ color: style.color }}>{style.label}</span>
              <span className="flex-1 min-w-0">
                <span className="block text-white text-sm truncate">vs {opponent || 'Deleted player'}</span>
                <span className="block text-gray-500 text-xs">{formatDate(match.playedAt)}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-sm font-semibold" style={{ color: style.color }}>{formatChange(match.eloChange)}</span>
                <span className="block text-gray-400 text-xs">{match.eloAfter ?? '-'} ELO</span>
              </span>
              <span className="w-14 shrink-0 text-right">
                {match.hasReplay && (
                  <button
                    type="button"
                    onClick={() => onWatch(match.id)}
                    className="text-xs text-[#00D2FF] border border-cyan-500/30 rounded px-2 py-1 hover:border-[#00D2FF] transition"
                  >
                    Watch
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="max-w-2xl mx-auto mt-8 px-2">
      <h3 className="text-xl font-semibold text-[#00D2FF] text-center mb-4">MATCH HISTORY</h3>
      {body}
    </div>
  );
}

function ProfileScreen({ userId, onBack, onWatch }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;
    getProfile(userId)
      .then((data) => {
        if (isMounted) {
          setProfile(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err.message);
          setLoading(false);
        }
      });
    return () => {
      isMounted = false;
    };
  }, [userId]);

  if (loading) {
    return (
      <div className="board-bg min-h-screen flex items-center justify-center">
        <p className="text-[#00D2FF] text-xl">Loading profile...</p>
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

  const {
    username,
    elo_rating,
    wins,
    losses,
    draws,
    matches_played,
    win_percent,
    loss_percent,
    rank,
    current_streak,
  } = profile;

  return (
    <div className="board-bg min-h-screen relative pt-6">
      {/* Back button */}
      <BackButton onClick={onBack} width="max-w-2xl px-2" />

      <h1 className="text-4xl font-bold text-[#00D2FF] text-center mb-6">PROFILE</h1>
      <h2 className="text-2xl font-semibold text-white text-center mb-8">{username}</h2>

      <div className="max-w-2xl mx-auto px-2 grid grid-cols-2 gap-4">
        {/* Card 1: ELO Rating */}
        <div className="bg-[#1A202C] border border-cyan-500/20 border-t-4 border-t-[#00D2FF] rounded-lg p-4 text-center">
          <p className="text-gray-400 text-sm mb-1">ELO Rating</p>
          <p className="text-[#00D2FF] text-2xl font-bold">{elo_rating}</p>
        </div>
        {/* Card 2: Global Rank */}
        <div className="bg-[#1A202C] border border-cyan-500/20 border-t-4 border-t-[#00D2FF] rounded-lg p-4 text-center">
          <p className="text-gray-400 text-sm mb-1">Global Rank</p>
          <p className="text-white text-2xl font-bold">#{rank}</p>
        </div>
        {/* Card 3: Win Rate */}
        <div className="bg-[#1A202C] border border-cyan-500/20 border-t-4 border-t-[#00D2FF] rounded-lg p-4 text-center">
          <p className="text-gray-400 text-sm mb-1">Win Rate</p>
          <p className="text-[#00FF66] text-2xl font-bold">{win_percent}%</p>
        </div>
        {/* Card 4: Loss Rate */}
        <div className="bg-[#1A202C] border border-cyan-500/20 border-t-4 border-t-[#00D2FF] rounded-lg p-4 text-center">
          <p className="text-gray-400 text-sm mb-1">Loss Rate</p>
          <p className="text-[#FF2E63] text-2xl font-bold">{loss_percent}%</p>
        </div>
        {/* Card 5: Matches Played */}
        <div className="bg-[#1A202C] border border-cyan-500/20 border-t-4 border-t-[#00D2FF] rounded-lg p-4 text-center">
          <p className="text-gray-400 text-sm mb-1">Matches Played</p>
          <p className="text-white text-2xl font-bold">{matches_played}</p>
        </div>
        {/* Card 6: Current Streak */}
        <div className="bg-[#1A202C] border border-cyan-500/20 border-t-4 border-t-[#00D2FF] rounded-lg p-4 text-center">
          <p className="text-gray-400 text-sm mb-1">Current Streak</p>
          {current_streak > 0 ? (
            <>
              <p className="text-[#FFB800] text-2xl font-bold">🔥 {current_streak}</p>
              <p className="text-gray-400 text-sm mt-1">Win Streak</p>
            </>
          ) : (
            <>
              <p className="text-gray-400 text-2xl font-bold">—</p>
              <p className="text-gray-400 text-sm mt-1">No active streak</p>
            </>
          )}
        </div>
      </div>

      {/* Wins/Losses line */}
      <p className="text-gray-400 text-center mt-6">
        {wins} Wins — {losses} Losses — {draws ?? 0} Draws
      </p>
      <MatchHistory userId={userId} onWatch={onWatch} />
      <DeckBuilder />
      <div className="h-10" />
    </div>
  );
}

export default ProfileScreen;
