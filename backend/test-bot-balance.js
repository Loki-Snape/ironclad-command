require('dotenv').config({ path: __dirname + '/.env' });
const pool = require('./config/db');
const { planBalance, balanceBots } = require('./engine/botBalance');
const { BOTS } = require('./utils/botHistory');

let passed = 0;
let failed = 0;
function check(label, ok) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (ok) passed++; else failed++;
}

const fresh = () => BOTS.map(([name, elo], i) => ({ id: i + 1, username: name, elo_rating: elo, bot_home_elo: elo }));
const get = (rows, name) => rows.find((r) => r.username === name);
const apply = (rows, matches) => {
  const out = rows.map((r) => ({ ...r }));
  for (const m of matches) {
    out.find((r) => r.id === m.a).elo_rating += m.changeA;
    out.find((r) => r.id === m.b).elo_rating += m.changeB;
  }
  return out;
};
const off = (bot) => Math.abs(bot.elo_rating - bot.bot_home_elo);
// Distance from home after allowing for the whole ladder moving up or down.
const offShifted = (rows, bot) => {
  const shift = rows.reduce((sum, r) => sum + r.elo_rating - r.bot_home_elo, 0) / rows.length;
  return Math.abs(bot.elo_rating - bot.bot_home_elo - shift);
};
const jaiTop = (rows) => rows.every((r) => r.username === 'Jai' || r.elo_rating < get(rows, 'Jai').elo_rating);

// Moves one bot, balances, and returns the plan and the new ratings.
function shift(name, amount, busy) {
  const rows = fresh();
  get(rows, name).elo_rating += amount;
  const matches = planBalance(rows, busy);
  return { matches, after: apply(rows, matches), id: get(rows, name).id };
}

(async () => {
  check('1. Nothing happens without drift', planBalance(fresh()).length === 0);
  check('2. A drift of 60 is left alone', shift('Kabir_X', 60).matches.length === 0);
  const low = shift('Kabir_X', -200);
  check('3. A bot 200 too low comes back', off(get(low.after, 'Kabir_X')) <= 40 && low.after.every((b) => off(b) <= 75));
  const high = shift('Kabir_X', 200);
  check('4. A bot 200 too high comes back', off(get(high.after, 'Kabir_X')) <= 40 && high.after.every((b) => off(b) <= 75));
  const busy = shift('Kabir_X', -200, [shift('Kabir_X', 0).id]);
  check('5. A busy bot never plays', busy.matches.length === 0);
  check('6. Jai gets the top spot back', jaiTop(shift('Jai', -150).after));

  let seed = 11;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  let bad = 0;
  for (let run = 0; run < 200; run++) {
    const rows = fresh();
    rows.forEach((r) => { if (random() < 0.4) r.elo_rating += Math.floor(random() * 401) - 200; });
    const after = apply(rows, planBalance(rows));
    if (!jaiTop(after) || after.some((b) => b.username !== 'Jai' && offShifted(after, b) > 75)) bad++;
  }
  check('7. 200 random ladders all end in range with Jai on top (' + bad + ' bad)', bad === 0);

  // Database check: moves one real bot, balances, then puts every bot back.
  let saved = [];
  let lastMatch = 0;
  try {
    saved = (await pool.query('SELECT id, username, elo_rating, wins, losses, bot_home_elo FROM users WHERE is_bot')).rows;
    if (saved.length === 0) throw new Error('No bots. Run node backend/seed-bots.js first.');
    lastMatch = (await pool.query('SELECT COALESCE(MAX(id), 0) AS id FROM match_history')).rows[0].id;
    await pool.query("UPDATE users SET elo_rating = bot_home_elo - 200 WHERE is_bot AND username = 'Kabir_X'");
    const added = await balanceBots();
    const kabir = (await pool.query("SELECT elo_rating, bot_home_elo FROM users WHERE is_bot AND username = 'Kabir_X'")).rows[0];
    const rows = await pool.query('SELECT id FROM match_history WHERE id > $1', [lastMatch]);
    check('8. The database is updated and history is saved (' + added + ' matches)',
      added > 0 && rows.rowCount === added && off(kabir) <= 40);
  } catch (error) {
    console.log('!! Test crashed: ' + error.message);
    failed++;
  } finally {
    if (lastMatch) {
      await pool.query(`DELETE FROM match_history WHERE id > $1 AND player1_id IN (SELECT id FROM users WHERE is_bot)
        AND player2_id IN (SELECT id FROM users WHERE is_bot)`, [lastMatch]);
    }
    for (const b of saved) {
      await pool.query('UPDATE users SET elo_rating = $1, wins = $2, losses = $3 WHERE id = $4', [b.elo_rating, b.wins, b.losses, b.id]);
    }
    await pool.end();
  }
  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exitCode = failed > 0 ? 1 : 0;
})();
