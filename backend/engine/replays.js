const pool = require('../config/db');

// Records matches so they can be watched again. Practice matches are never recorded.
const KEEP = 10;             // replays are kept for each real player's last 10 matches
const MAX_FRAMES = 1000;     // safety limit for one match
const recording = {};        // roomId -> { units, frames, pending }. NEVER store this inside the game object.

const snapshot = (game) => game.units.map((u) => [u.x, u.y, u.hp]);

function startReplay(roomId, game) {
  recording[roomId] = {
    gridSize: game.gridSize,
    units: game.units.map((u) => ({ id: u.id, type: u.type, owner: u.owner, maxHp: u.maxHp })),
    frames: [],
    pending: [],
  };
}

// A log entry waits here until the next frame is taken.
function addEntry(roomId, entry) {
  if (recording[roomId]) recording[roomId].pending.push(entry);
}

function recordFrame(roomId, game) {
  const replay = recording[roomId];
  if (!replay || replay.frames.length >= MAX_FRAMES) return;
  replay.frames.push({ s: snapshot(game), e: replay.pending.splice(0) });
}

// Hands the recording over and forgets it.
function takeReplay(roomId) {
  const replay = recording[roomId];
  delete recording[roomId];
  return replay || null;
}

// Saves the recording, then removes replays that are no longer in any real player's last 10 matches.
// It never throws, so a replay problem cannot break the end of a match.
async function saveReplay(matchId, replay, players, winnerId, reason) {
  if (!replay) return;
  try {
    const data = {
      gridSize: replay.gridSize,
      players: { p1: players.p1, p2: players.p2 },
      winnerId,
      reason,
      units: replay.units,
      frames: replay.frames,
    };
    await pool.query('INSERT INTO match_replays (match_id, data) VALUES ($1, $2)', [matchId, JSON.stringify(data)]);
    await pool.query(
      `DELETE FROM match_replays r
       WHERE r.match_id IN (SELECT id FROM match_history WHERE player1_id = ANY($1::int[]) OR player2_id = ANY($1::int[]))
         AND NOT EXISTS (
           SELECT 1 FROM match_history m
           JOIN users u ON (u.id = m.player1_id OR u.id = m.player2_id) AND NOT u.is_bot
           WHERE m.id = r.match_id AND (
             SELECT COUNT(*) FROM match_history n
             WHERE (n.player1_id = u.id OR n.player2_id = u.id) AND (n.played_at, n.id) > (m.played_at, m.id)
           ) < $2
         )`,
      [[players.p1.userId, players.p2.userId], KEEP]
    );
  } catch (error) {
    console.error('saveReplay error:', error.message);
  }
}

module.exports = { KEEP, startReplay, addEntry, recordFrame, takeReplay, saveReplay };
