require('dotenv').config({ path: __dirname + '/.env' });
const pool = require('./config/db');
const URL = 'http://localhost:5000/api/auth';

let passed = 0;
let failed = 0;
function check(label, ok) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (ok) passed++; else failed++;
}

const post = async (path, body) => {
  const res = await fetch(URL + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json(), cookie: res.headers.get('set-cookie') };
};

(async () => {
  const stamp = Date.now();
  const username = 'mail_' + stamp;
  const oldName = 'old_' + stamp;
  const email = 'mail_' + stamp + '@example.com';
  const oldEmail = 'old_' + stamp + '@example.com';
  const password = 'throwaway-test-only';
  const ids = [];
  try {
    const signup = await post('/signup', { username, email, password });
    if (signup.status === 201) ids.push(signup.data.user.id);
    check('1. Signup with an email works and does not return it', signup.status === 201 && !('email' in signup.data.user));
    check('2. Login with the username works', (await post('/login', { username, password })).status === 200);
    const byEmail = await post('/login', { username: email.toUpperCase(), password });
    check('3. Login with the email works, ignoring capitals', byEmail.status === 200 && byEmail.data.user.username === username);
    check('4. A wrong password with the email is 401', (await post('/login', { username: email, password: 'wrong-password' })).status === 401);
    const again = await post('/signup', { username: 'dup_' + stamp, email: email.toUpperCase(), password });
    if (again.status === 201) ids.push(again.data.user.id);
    check('5. The same email cannot be used twice', again.status === 409);
    check('6. A bad email is 400', (await post('/signup', { username: 'bad_' + stamp, email: 'not-an-email', password })).status === 400);
    check('7. A username with @ is 400', (await post('/signup', { username: 'a@' + stamp, password })).status === 400);

    const old = await post('/signup', { username: oldName, password });
    if (old.status === 201) ids.push(old.data.user.id);
    check('8. Signup without an email still works', old.status === 201);
    await pool.query('UPDATE users SET email = $1 WHERE id = $2', [oldEmail, old.data.user.id]);
    check('9. An email added in the database works for login', (await post('/login', { username: oldEmail, password })).status === 200);

    const me = await fetch(URL + '/me', { headers: { Cookie: byEmail.cookie.split(';')[0] } });
    check('10. /me does not return the email', me.status === 200 && !('email' in (await me.json()).user));

    for (let i = 0; i < 10; i++) await post('/login', { username: i % 2 ? oldName : oldEmail, password: 'wrong-password' });
    const locked = await post('/login', { username: oldEmail, password });
    check('11. 10 failures across username and email lock the account', locked.status === 429);
  } catch (error) {
    console.log('!! Test crashed: ' + error.message + ' (is the backend running?)');
    failed++;
  } finally {
    if (ids.length) await pool.query('DELETE FROM users WHERE id = ANY($1::int[])', [ids]);
    await pool.end();
  }
  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exitCode = failed > 0 ? 1 : 0;
})();
