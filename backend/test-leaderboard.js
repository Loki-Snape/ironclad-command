require('dotenv').config({ path: __dirname + '/.env' });
const pool = require('./config/db');
const URL = 'http://localhost:5000/api/auth';

let passed = 0;
let failed = 0;
function check(label, ok) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (ok) passed++; else failed++;
}

async function call(method, path, body, cookie) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(URL + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { data: await res.json(), setCookie: res.headers.get('set-cookie') };
}

(async () => {
  const username = 'boardtest_' + Date.now();
  const password = 'throwaway-test-only';
  let userId = null;
  try {
    const anon = await call('GET', '/leaderboard');
    check('1. Without login, me is null', anon.data.me === null);
    const signup = await call('POST', '/signup', { username, password });
    userId = signup.data.user.id;
    const login = await call('POST', '/login', { username, password });
    const cookie = login.setCookie.split(';')[0];
    const board = await call('GET', '/leaderboard', null, cookie);
    const me = board.data.me;
    check('2. me is the logged-in user with a rank', !!me && me.id === userId && me.rank >= 1);
    const row = board.data.leaderboard.find((r) => r.id === userId);
    check('3. The rank matches the list', row ? row.rank === me.rank : me.rank > 50);
    check('4. The list has at most 50 rows', board.data.leaderboard.length <= 50);
    await call('POST', '/logout', null, cookie);
  } catch (error) {
    console.log('!! Test crashed: ' + error.message + ' (is the backend running?)');
    failed++;
  } finally {
    if (userId !== null) await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    await pool.end();
  }
  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exitCode = failed > 0 ? 1 : 0;
})();
