require('dotenv').config({ path: __dirname + '/.env' });
const { io } = require('socket.io-client');
const pool = require('./config/db');
const URL = 'http://localhost:5000';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const connected = (s) => new Promise((r) => s.on('connect', r));

let passed = 0;
let failed = 0;
function check(label, ok) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (ok) passed++; else failed++;
}

async function post(method, path, body, cookie) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(URL + '/api/auth' + path, { method, headers, body: JSON.stringify(body) });
  return { data: await res.json(), setCookie: res.headers.get('set-cookie') };
}

(async () => {
  const stamp = Date.now();
  const password = 'throwaway-test-only';
  const ids = [];
  const sockets = [];
  const timeout = setTimeout(() => { console.log('!! Timed out. Is the backend running?'); process.exit(1); }, 40000);
  try {
    for (const name of ['deckA_' + stamp, 'deckB_' + stamp]) {
      const signup = await post('POST', '/signup', { username: name, password });
      ids.push(signup.data.user.id);
    }
    const login = await post('POST', '/login', { username: 'deckA_' + stamp, password });
    await post('PUT', '/deck', { deck: ['Doctor', 'Protector', 'SuicideBomber'] }, login.setCookie.split(';')[0]);

    const a = io(URL);
    const b = io(URL);
    sockets.push(a, b);
    await Promise.all([connected(a), connected(b)]);

    let roomId;
    const tossStart = new Promise((r) => a.once('TOSS_START', (d) => { roomId = d.roomId; r(); }));
    a.emit('FIND_MATCH', { userId: ids[0], username: 'deckA' });
    await wait(300);
    b.emit('FIND_MATCH', { userId: ids[1], username: 'deckB' });
    await tossStart;

    const started = new Promise((r) => a.once('GAME_STARTED', r));
    a.emit('SUBMIT_GUESS', { roomId, guess: 10 });
    b.emit('SUBMIT_GUESS', { roomId, guess: 90 });
    const units = (await started).gameState.units;
    const squad = (id) => units.filter((u) => u.owner === id);
    const describe = (id) => squad(id).map((u) => u.type + '@' + u.x + ',' + u.y).join(' ');

    check('1. The saved deck is used in slot order', describe(ids[0]) === 'Doctor@0,0 Protector@5,0 SuicideBomber@10,0');
    check('2. A player with no deck gets the default squad', describe(ids[1]) === 'Assault@10,10 Sniper@5,10 Support@0,10');
    const [doctor, protector] = squad(ids[0]);
    check('3. New unit stats are set up',
      doctor.hp === 60 && doctor.healsLeft === 3 && doctor.ammo === 3 && protector.absorbsLeft === 3);
    check('4. Unit ids are p1_1 to p2_3', units.map((u) => u.id).join() === 'p1_1,p1_2,p1_3,p2_1,p2_2,p2_3');
  } catch (error) {
    console.log('!! Test crashed: ' + error.message);
    failed++;
  } finally {
    sockets.forEach((s) => s.disconnect());
    await wait(1000);
    if (ids.length) await pool.query('DELETE FROM users WHERE id = ANY($1::int[])', [ids]);
    await pool.end();
    clearTimeout(timeout);
  }
  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exitCode = failed > 0 ? 1 : 0;
})();
