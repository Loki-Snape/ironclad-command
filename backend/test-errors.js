require('dotenv').config({ path: __dirname + '/.env' });
const pool = require('./config/db');
const URL = 'http://localhost:5000/api/auth';

let passed = 0;
let failed = 0;
function check(label, ok) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (ok) passed++; else failed++;
}

const signup = (username) => fetch(URL + '/signup', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username, password: 'throwaway-test-only' }),
});

(async () => {
  const exact = ('len_' + Date.now()).padEnd(50, 'x');
  let userId = null;
  try {
    check('1. A 51 character username is 400', (await signup(exact + 'x')).status === 400);
    const ok = await signup(exact);
    check('2. A 50 character username is 201', ok.status === 201);
    if (ok.status === 201) userId = (await ok.json()).user.id;
    const bad = await fetch(URL + '/profile/abc');
    const data = await bad.json();
    check('3. A server error hides the database message',
      bad.status === 500 && data.error === 'Something went wrong. Please try again.');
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
