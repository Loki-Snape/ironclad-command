const { calculateElo } = require('../utils/elo');
const pool = require('../config/db');

const TRIGGER = 75;      // a bot this far from bot_home_elo gets corrected
const SETTLE = 25;       // and is brought back to within this
const MAX_MATCHES = 200; // safety limit for one run
const TOP_BOT = 'Jai';   // must stay the highest rated bot

// Decides which bot-vs-bot matches to record. Changes nothing. Busy bots are left alone.
// Every bot stays within TRIGGER of its home rating. The top bot has only the lower limit, and every
// other bot stays below it. These matches need not keep the total ELO the same.
function planBalance(rows, busyIds = []) {
  const bots = rows.map((r) => ({ ...r }));
  const top = bots.find((bot) => bot.username === TOP_BOT);
  const free = bots.filter((bot) => !busyIds.includes(bot.id));
  const gap = (bot) => bot.bot_home_elo - bot.elo_rating;
  // How far a bot still has to move. The top bot being above its home is never a problem.
  const need = (bot) => (bot === top ? Math.max(0, gap(bot)) : Math.abs(gap(bot)));
  const fixing = new Set();
  const matches = [];

  // The opponent's rating changes only if it ends near home or closer to home, and still below the top bot.
  // This stops two bots from taking points off each other forever.
  const mayMove = (bot, rating) => {
    const distance = Math.abs(rating - bot.bot_home_elo);
    const good = distance <= SETTLE || distance < Math.abs(gap(bot));
    if (bot === top) return good || rating > bot.elo_rating;
    return good && (!top || rating < top.elo_rating);
  };

  while (matches.length < MAX_MATCHES) {
    free.filter((bot) => need(bot) > TRIGGER).forEach((bot) => fixing.add(bot));
    const rival = free.includes(top) && free.filter((bot) => bot !== top && bot.elo_rating >= top.elo_rating)
      .sort((x, y) => y.elo_rating - x.elo_rating)[0];
    let a = top;
    let b = rival;
    let aWon = 1;
    if (!rival) {
      a = [...fixing].filter((bot) => need(bot) > SETTLE).sort((x, y) => need(y) - need(x))[0];
      if (!a) break;
      aWon = gap(a) > 0 ? 1 : 0;
      // Of the six closest ratings, take the one this result helps most (or hurts least).
      const sign = Math.sign(gap(a));
      b = free.filter((bot) => bot !== a && !(aWon && bot === top))
        .sort((x, y) => Math.abs(x.elo_rating - a.elo_rating) - Math.abs(y.elo_rating - a.elo_rating))
        .slice(0, 6)
        .sort((x, y) => gap(x) * sign - gap(y) * sign)[0];
      if (!b) break;
    }
    const result = calculateElo(a.elo_rating, b.elo_rating, aWon);
    // A bot that passed the top bot may always be pulled down, as long as it stays above its lower limit.
    const moveB = rival ? result.newRatingB >= b.bot_home_elo - TRIGGER : mayMove(b, result.newRatingB);
    const changeB = moveB ? result.changeB : 0;
    matches.push({
      a: a.id, b: b.id, winner: aWon ? a.id : b.id,
      aBefore: a.elo_rating, bBefore: b.elo_rating, changeA: result.changeA, changeB,
    });
    a.elo_rating = result.newRatingA;
    b.elo_rating += changeB;
  }
  return matches;
}

let running = false;

// Records the planned matches in one transaction. Returns how many were added.
async function balanceBots(busyIds = []) {
  if (running) return 0;
  running = true;
  let client = null;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const bots = await client.query('SELECT id, username, elo_rating, bot_home_elo FROM users WHERE is_bot ORDER BY id');
    const matches = planBalance(bots.rows, busyIds);
    for (const m of matches) {
      for (const [id, change] of [[m.a, m.changeA], [m.b, m.changeB]]) {
        const won = m.winner === id ? 1 : 0;
        await client.query('UPDATE users SET elo_rating = elo_rating + $1, wins = wins + $2, losses = losses + $3 WHERE id = $4',
          [change, won, 1 - won, id]);
      }
      await client.query(
        `INSERT INTO match_history (player1_id, player2_id, winner_id, p1_elo_before, p2_elo_before, p1_elo_change, p2_elo_change)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [m.a, m.b, m.winner, m.aBefore, m.bBefore, m.changeA, m.changeB]);
    }
    await client.query('COMMIT');
    return matches.length;
  } catch (error) {
    if (client) await client.query('ROLLBACK');
    throw error;
  } finally {
    if (client) client.release();
    running = false;
  }
}

module.exports = { planBalance, balanceBots };
