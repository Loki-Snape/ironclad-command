require('dotenv').config({ path: __dirname + '/.env' });
const { io } = require('socket.io-client');
const pool = require('./config/db');
const { createSocketToken } = require('./utils/socketToken');
const URL = 'http://localhost:5000';
const ALLOW = process.env.ALLOW_TEST_SOCKETS === 'true' && process.env.NODE_ENV !== 'production';

let passed = 0;
let failed = 0;
function check(label, ok) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (ok) passed++; else failed++;
}

const sockets = [];
// Resolves 'connected' or the server's rejection message.
function connect(auth) {
  const socket = io(URL, { auth, reconnection: false });
  sockets.push(socket);
  return new Promise((resolve) => {
    socket.on('connect', () => resolve({ socket, result: 'connected' }));
    socket.on('connect_error', (err) => resolve({ socket, result: err.message }));
  });
}

(async () => {
  let userId = null;
  const username = 'sockauth_' + Date.now();
  try {
    const anon = await fetch(URL + '/api/auth/socket-token');
    check('1. No token without login', anon.status === 401);

    const signup = await fetch(URL + '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password: 'throwaway-test-only' }),
    });
    userId = (await signup.json()).user.id;
    const setCookie = signup.headers.get('set-cookie');
    const headers = { Cookie: setCookie ? setCookie.split(';')[0] : '' };
    const me = await fetch(URL + '/api/auth/me', { headers });
    check('2. Signup sets a session', me.status === 200);

    const issued = await (await fetch(URL + '/api/auth/socket-token', { headers })).json();
    check('3. A logged-in user gets a token', typeof issued.token === 'string');

    const forged = await connect({ token: issued.token + 'x' });
    check('4. A forged token is rejected', forged.result === 'unauthorized');

    const expired = await connect({ token: createSocketToken(userId, username, -1000) });
    check('5. An expired token is rejected', expired.result === 'unauthorized');

    const good = await connect({ token: issued.token });
    const toss = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), 5000);
      good.socket.once('TOSS_START', (data) => { clearTimeout(timer); resolve(data); });
      good.socket.emit('PLAY_BOT', { userId: 999999, username: 'someoneElse' });
    });
    check('6. A spoofed userId is ignored', !!toss && toss.players.p1.userId === userId && toss.players.p1.username === username);

    const bare = await connect({});
    check('7. A socket without a token is ' + (ALLOW ? 'allowed (test mode)' : 'rejected'),
      bare.result === (ALLOW ? 'connected' : 'unauthorized'));
  } catch (error) {
    console.log('!! Test crashed: ' + error.message + ' (is the backend running?)');
    failed++;
  } finally {
    sockets.forEach((s) => s.disconnect());
    await new Promise((r) => setTimeout(r, 500));
    if (userId !== null) await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    await pool.end();
  }
  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exitCode = failed > 0 ? 1 : 0;
})();
