import React, { useEffect, useState } from 'react';
import { getProfile } from '../api/auth';
import DeckBuilder from './DeckBuilder';

function ProfileScreen({ userId, onBack }) {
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
      <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center">
        <p className="text-[#00D2FF] text-xl">Loading profile...</p>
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
    <div className="min-h-screen bg-[#0B0E14] relative">
      {/* Back button */}
      <button
        className="fixed top-4 left-4 bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] text-sm px-3 py-1.5 rounded hover:bg-[#252b3d] transition z-50"
        onClick={onBack}
      >
        &lt; Back
      </button>

      <h1 className="text-4xl font-bold text-[#00D2FF] text-center mt-8 mb-6">PROFILE</h1>
      <h2 className="text-2xl font-semibold text-white text-center mb-8">{username}</h2>

      <div className="max-w-2xl mx-auto grid grid-cols-2 gap-4">
        {/* Card 1: ELO Rating */}
        <div className="bg-[#1A202C] border border-cyan-500/20 rounded-lg p-4 text-center">
          <p className="text-gray-400 text-sm mb-1">ELO Rating</p>
          <p className="text-[#00D2FF] text-2xl font-bold">{elo_rating}</p>
        </div>
        {/* Card 2: Global Rank */}
        <div className="bg-[#1A202C] border border-cyan-500/20 rounded-lg p-4 text-center">
          <p className="text-gray-400 text-sm mb-1">Global Rank</p>
          <p className="text-white text-2xl font-bold">#{rank}</p>
        </div>
        {/* Card 3: Win Rate */}
        <div className="bg-[#1A202C] border border-cyan-500/20 rounded-lg p-4 text-center">
          <p className="text-gray-400 text-sm mb-1">Win Rate</p>
          <p className="text-[#00FF66] text-2xl font-bold">{win_percent}%</p>
        </div>
        {/* Card 4: Loss Rate */}
        <div className="bg-[#1A202C] border border-cyan-500/20 rounded-lg p-4 text-center">
          <p className="text-gray-400 text-sm mb-1">Loss Rate</p>
          <p className="text-[#FF2E63] text-2xl font-bold">{loss_percent}%</p>
        </div>
        {/* Card 5: Matches Played */}
        <div className="bg-[#1A202C] border border-cyan-500/20 rounded-lg p-4 text-center">
          <p className="text-gray-400 text-sm mb-1">Matches Played</p>
          <p className="text-white text-2xl font-bold">{matches_played}</p>
        </div>
        {/* Card 6: Current Streak */}
        <div className="bg-[#1A202C] border border-cyan-500/20 rounded-lg p-4 text-center">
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
      <DeckBuilder />
      <div className="h-10" />
    </div>
  );
}

export default ProfileScreen;
