require('dotenv').config({ path: __dirname + '/.env' });
const pool = require('./config/db');
const URL = 'http://localhost:5000/api/auth';

let passed = 0;
let failed = 0;
function check(label, ok) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (ok) passed++; else failed++;
}

const post = (path, body, cookie) => fetch(URL + path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
  body: JSON.stringify(body),
});

(async () => {
  let userId = null;
  const good = { type: 'bug', message: 'This is a test bug report.' };
  try {
    check('1. Without login is 401', (await post('/feedback', good)).status === 401);
    const signup = await post('/signup', { username: 'fb_' + Date.now(), password: 'throwaway-test-only' });
    userId = (await signup.json()).user.id;
    const cookie = signup.headers.get('set-cookie').split(';')[0];

    check('2. A valid report is 201', (await post('/feedback', good, cookie)).status === 201);
    const rows = await pool.query('SELECT type, message FROM feedback WHERE user_id = $1', [userId]);
    check('3. It is saved', rows.rowCount === 1 && rows.rows[0].message === good.message);
    check('4. A bad type is 400', (await post('/feedback', { ...good, type: 'spam' }, cookie)).status === 400);
    check('5. A short message is 400', (await post('/feedback', { ...good, message: '   hi   ' }, cookie)).status === 400);
    check('6. A long message is 400', (await post('/feedback', { ...good, message: 'a'.repeat(2001) }, cookie)).status === 400);

    const statuses = [];
    for (let i = 0; i < 5; i++) statuses.push((await post('/feedback', good, cookie)).status);
    check('7. The 6th valid message in an hour is 429', statuses.join() === '201,201,201,201,429');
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
