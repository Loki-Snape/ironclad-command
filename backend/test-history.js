require('dotenv').config({ path: __dirname + '/.env' });
const pool = require('./config/db');
const URL = 'http://localhost:5000/api/auth';

let passed = 0;
let failed = 0;
function check(label, ok) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (ok) passed++; else failed++;
}

async function signup(username) {
  const res = await fetch(URL + '/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password: 'throwaway-test-only' }),
  });
  return (await res.json()).user.id;
}

async function history(id) {
  const res = await fetch(URL + '/profile/' + id + '/history');
  return { status: res.status, data: await res.json() };
}

const add = (p1, p2, winner, b1, b2, c1, c2, minutesAgo) => pool.query(
  `INSERT INTO match_history (player1_id, player2_id, winner_id, p1_elo_before, p2_elo_before, p1_elo_change, p2_elo_change, played_at)
   VALUES ($1, $2, $3, $4, $5, $6, $7, NOW() - make_interval(mins => $8))`,
  [p1, p2, winner, b1, b2, c1, c2, minutesAgo]);

(async () => {
  const stamp = Date.now();
  const ids = [];
  try {
    const me = await signup('histA_' + stamp);
    ids.push(me);
    const other = await signup('histB_' + stamp);
    ids.push(other);

    const empty = await history(me);
    check('1. A new user has an empty history', empty.status === 200 && empty.data.matches.length === 0);
    check('2. A bad id is rejected', (await history('abc')).status === 400);

    await add(me, other, me, 1200, 1200, 16, -16, 3);
    await add(other, me, other, 1184, 1216, 17, -17, 2);
    await add(me, other, null, 1199, 1201, 0, 0, 1);
    const list = (await history(me)).data.matches;
    check('3. Results are newest first', list.map((m) => m.result).join() === 'draw,loss,win');
    check('4. The opponent name is returned', list.every((m) => m.opponent === 'histB_' + stamp));
    check('5. ELO change and ELO after are from my side',
      list.map((m) => m.eloChange).join() === '0,-17,16' && list.map((m) => m.eloAfter).join() === '1199,1199,1216');

    for (let i = 0; i < 20; i++) await add(me, other, me, 1200, 1200, 16, -16, 10 + i);
    check('6. At most 20 matches are returned', (await history(me)).data.matches.length === 20);
  } catch (error) {
    console.log('!! Test crashed: ' + error.message + ' (is the backend running?)');
    failed++;
  } finally {
    if (ids.length) {
      await pool.query('DELETE FROM match_history WHERE player1_id = ANY($1::int[]) OR player2_id = ANY($1::int[])', [ids]);
      await pool.query('DELETE FROM users WHERE id = ANY($1::int[])', [ids]);
    }
    await pool.end();
  }
  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exitCode = failed > 0 ? 1 : 0;
})();
