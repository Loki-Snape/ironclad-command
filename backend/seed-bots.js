require('dotenv').config({ path: __dirname + '/.env' });
const pool = require('./config/db');
const { UNIT_TYPES } = require('./config/units');
const { BOTS, buildBotHistory } = require('./utils/botHistory');

const DAYS = 60;

// Every set of 3 different units.
function allDecks() {
  const types = Object.keys(UNIT_TYPES);
  const decks = [];
  for (let i = 0; i < types.length; i++) {
    for (let j = i + 1; j < types.length; j++) {
      for (let k = j + 1; k < types.length; k++) decks.push([types[i], types[j], types[k]]);
    }
  }
  return decks;
}

async function remove(client) {
  await client.query(`DELETE FROM match_history WHERE player1_id IN (SELECT id FROM users WHERE is_bot)
    AND player2_id IN (SELECT id FROM users WHERE is_bot)`);
  const result = await client.query('DELETE FROM users WHERE is_bot');
  console.log('Removed ' + result.rowCount + ' bots.');
}

async function seed(client) {
  const existing = await client.query('SELECT username FROM users WHERE is_bot OR lower(username) = ANY($1::text[])',
    [BOTS.map(([name]) => name.toLowerCase())]);
  if (existing.rowCount > 0) throw new Error('Bots or bot names already exist: ' + existing.rows.map((r) => r.username).join(', '));
  const { bots, matches, complete } = buildBotHistory();
  if (!complete) throw new Error('History did not reach the targets');
  const decks = allDecks();
  const ids = {};
  for (let i = 0; i < bots.length; i++) {
    const bot = bots[i];
    // '!' is not a bcrypt hash, so nobody can log in to a bot account.
    const result = await client.query(
      `INSERT INTO users (username, password_hash, elo_rating, wins, losses, is_bot, bot_home_elo)
       VALUES ($1, '!', $2, $3, $4, TRUE, $5) RETURNING id`,
      [bot.name, bot.elo, bot.wins, bot.losses, bot.target]);
    ids[bot.name] = result.rows[0].id;
    const deck = decks[i % decks.length];
    await client.query('INSERT INTO user_decks (user_id, slot1, slot2, slot3) VALUES ($1, $2, $3, $4)', [ids[bot.name], ...deck]);
  }
  const rows = matches.map((m, i) => ({
    p1: ids[m.a], p2: ids[m.b], w: m.aWon ? ids[m.a] : ids[m.b],
    b1: m.aBefore, b2: m.bBefore, c1: m.changeA, c2: m.changeB,
    ago: (matches.length - i) * (DAYS * 86400 / matches.length),
  }));
  await client.query(
    `INSERT INTO match_history (player1_id, player2_id, winner_id, p1_elo_before, p2_elo_before, p1_elo_change, p2_elo_change, played_at)
     SELECT p1, p2, w, b1, b2, c1, c2, NOW() - make_interval(secs => ago)
     FROM jsonb_to_recordset($1::jsonb) AS x(p1 int, p2 int, w int, b1 int, b2 int, c1 int, c2 int, ago double precision)`,
    [JSON.stringify(rows)]);
  console.log('Added ' + bots.length + ' bots and ' + matches.length + ' matches.');
}

(async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (process.argv.includes('--remove')) await remove(client);
    else await seed(client);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('!! ' + error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
})();
