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
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, setCookie: res.headers.get('set-cookie') };
}

(async () => {
  const username = 'decktest_' + Date.now();
  const password = 'throwaway-test-only';
  let userId = null;
  try {
    const anonGet = await call('GET', '/deck');
    check('1. GET /deck without login is 401', anonGet.status === 401);
    const anonPut = await call('PUT', '/deck', { deck: ['Assault', 'Sniper', 'Support'] });
    check('2. PUT /deck without login is 401', anonPut.status === 401);

    const signup = await call('POST', '/signup', { username, password });
    userId = signup.data.user.id;
    const login = await call('POST', '/login', { username, password });
    const cookie = login.setCookie.split(';')[0];

    const first = await call('GET', '/deck', null, cookie);
    check('3. A new user gets the default deck and 6 available units',
      first.status === 200 && first.data.isDefault === true &&
      first.data.deck.join() === 'Assault,Sniper,Support' && first.data.available.length === 6);

    const mine = ['Doctor', 'Protector', 'SuicideBomber'];
    const save = await call('PUT', '/deck', { deck: mine }, cookie);
    check('4. A valid deck is saved', save.status === 200);
    const after = await call('GET', '/deck', null, cookie);
    check('5. The saved deck comes back in the same order',
      after.data.isDefault === false && after.data.deck.join() === mine.join());

    const dup = await call('PUT', '/deck', { deck: ['Sniper', 'Sniper', 'Support'] }, cookie);
    check('6. Duplicates are rejected', dup.status === 400 && dup.data.error === 'duplicate_unit');
    const unknown = await call('PUT', '/deck', { deck: ['Sniper', 'Dragon', 'Support'] }, cookie);
    check('7. An unknown unit is rejected', unknown.status === 400 && unknown.data.error === 'unknown_unit');
    const short = await call('PUT', '/deck', { deck: ['Sniper', 'Support'] }, cookie);
    check('8. A 2-unit deck is rejected', short.status === 400 && short.data.error === 'bad_shape');
    const empty = await call('PUT', '/deck', null, cookie);
    check('9. A request with no body is rejected', empty.status === 400 && empty.data.error === 'bad_shape');

    const still = await call('GET', '/deck', null, cookie);
    check('10. Rejected saves did not change the deck', still.data.deck.join() === mine.join());

    await call('PUT', '/deck', { deck: ['Support', 'Assault', 'Doctor'] }, cookie);
    const updated = await call('GET', '/deck', null, cookie);
    check('11. Saving again overwrites the deck', updated.data.deck.join() === 'Support,Assault,Doctor');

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
