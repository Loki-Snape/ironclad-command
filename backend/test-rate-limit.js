require('dotenv').config({ path: __dirname + '/.env' });
const { io } = require('socket.io-client');
const pool = require('./config/db');
const { createLimiter } = require('./utils/rateLimit');
const URL = 'http://localhost:5000';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let passed = 0;
let failed = 0;
function check(label, ok) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (ok) passed++; else failed++;
}

const sockets = [];
function connect(token) {
  const socket = io(URL, { auth: { token }, reconnection: false });
  sockets.push(socket);
  return new Promise((resolve, reject) => {
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', reject);
  });
}

const post = (path, body) => fetch(URL + '/api/auth' + path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

(async () => {
  const limiter = createLimiter(2, 1000);
  check('1. Allows up to the limit, then blocks', limiter.hit('a', 0) && limiter.hit('a', 1) && !limiter.hit('a', 2) && limiter.blocked('a', 3));
  check('2. Clears after the window', !limiter.blocked('a', 1000) && limiter.hit('a', 1000));
  limiter.hit('a', 1001);
  limiter.reset('a');
  check('3. Reset clears a key', !limiter.blocked('a', 1002));

  let userId = null;
  const username = 'ratelimit_' + Date.now();
  const password = 'throwaway-test-only';
  try {
    const signup = await post('/signup', { username, password });
    userId = (await signup.json()).user.id;
    const cookie = signup.headers.get('set-cookie').split(';')[0];

    const statuses = [];
    for (let i = 0; i < 10; i++) statuses.push((await post('/login', { username, password: 'wrong-password' })).status);
    const locked = await post('/login', { username, password });
    check('4. Login locks after 10 failures', statuses.every((s) => s === 401) && locked.status === 429);

    const { token } = await (await fetch(URL + '/api/auth/socket-token', { headers: { Cookie: cookie } })).json();
    const bad = await connect(token);
    bad.emit('FIND_MATCH');
    bad.emit('MOVE_UNIT', null);
    bad.emit('CHOOSE_ABSORB', null);
    await wait(500);
    check('5. The server survives events without a payload', (await fetch(URL + '/')).ok);

    const flood = await connect(token);
    let replies = 0;
    flood.on('REJOIN_FAILED', () => { replies++; });
    for (let i = 0; i < 60; i++) flood.emit('REJOIN_GAME', {});
    await wait(1500);
    check('6. A flood is capped at 30 events (got ' + replies + ')', replies === 30);
  } catch (error) {
    console.log('!! Test crashed: ' + error.message + ' (is the backend running?)');
    failed++;
  } finally {
    sockets.forEach((s) => s.disconnect());
    if (userId !== null) await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    await pool.end();
  }
  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exitCode = failed > 0 ? 1 : 0;
})();
