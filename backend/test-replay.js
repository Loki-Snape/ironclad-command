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

async function get(path, cookie) {
  const res = await fetch(URL + '/api/auth' + path, { headers: cookie ? { Cookie: cookie } : {} });
  return { status: res.status, data: await res.json() };
}

(async () => {
  const stamp = Date.now();
  const names = ['repA_' + stamp, 'repB_' + stamp];
  const ids = [];
  const sockets = [];
  let cookie = '';
  const timeout = setTimeout(() => { console.log('!! Timed out. Is the backend running?'); process.exit(1); }, 60000);

  // Plays one match: the toss winner moves the Assault, ends the turn, then resigns.
  async function playMatch() {
    const a = io(URL);
    const b = io(URL);
    sockets.push(a, b);
    await Promise.all([connected(a), connected(b)]);
    let roomId;
    const toss = new Promise((r) => a.once('TOSS_START', (d) => { roomId = d.roomId; r(); }));
    a.emit('FIND_MATCH', { userId: ids[0], username: names[0] });
    b.emit('FIND_MATCH', { userId: ids[1], username: names[1] });
    await toss;
    const started = new Promise((r) => a.once('GAME_STARTED', r));
    a.emit('SUBMIT_GUESS', { roomId, guess: 10 });
    b.emit('SUBMIT_GUESS', { roomId, guess: 90 });
    const game = (await started).gameState;
    const mover = game.turn === ids[0] ? a : b;
    const unit = game.units.find((u) => u.owner === game.turn && u.type === 'Assault');
    mover.emit('MOVE_UNIT', { roomId, unitId: unit.id, targetX: unit.x, targetY: unit.y + (unit.y === 0 ? 1 : -1) });
    await wait(400);
    mover.emit('END_TURN', { roomId });
    await wait(400);
    const over = new Promise((r) => a.once('GAME_OVER', r));
    mover.emit('RESIGN', { roomId });
    await over;
    await wait(500);
    a.disconnect();
    b.disconnect();
    return { mover: game.turn, unitId: unit.id };
  }

  try {
    for (const username of names) {
      const res = await fetch(URL + '/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: 'throwaway-test-only' }),
      });
      ids.push((await res.json()).user.id);
      if (!cookie) cookie = res.headers.get('set-cookie').split(';')[0];
    }

    const played = await playMatch();
    const first = (await get('/profile/' + ids[0] + '/history')).data.matches[0];
    check('1. The match appears in history with a replay', !!first && first.hasReplay === true);
    const replay = (await get('/replay/' + first.id, cookie)).data.replay;
    check('2. The replay has both players and 6 units', replay.units.length === 6 && !!replay.players.p1 && !!replay.players.p2);
    check('3. It has 3 steps: start, move, end turn', replay.frames.length === 3 &&
      replay.frames.map((f) => f.e[0].type).join() === 'turn,move,turn');
    const i = replay.units.findIndex((u) => u.id === played.unitId);
    check('4. The move shows in the unit position', replay.frames[0].s[i][1] !== replay.frames[1].s[i][1]);
    check('5. The result is recorded', replay.reason === 'resign' && replay.winnerId !== played.mover);
    check('6. Without login is 401', (await get('/replay/' + first.id)).status === 401);
    check('7. An unknown match is 404 and a bad id is 400',
      (await get('/replay/2147483000', cookie)).status === 404 && (await get('/replay/abc', cookie)).status === 400);

    // 10 newer matches push the first one out of both players' last 10.
    for (let n = 0; n < 10; n++) {
      await pool.query(
        `INSERT INTO match_history (player1_id, player2_id, winner_id, p1_elo_before, p2_elo_before, p1_elo_change, p2_elo_change)
         VALUES ($1, $2, $1, 1200, 1200, 0, 0)`, [ids[0], ids[1]]);
    }
    await playMatch();
    const list = (await get('/profile/' + ids[0] + '/history')).data.matches;
    check('8. History shows 10 matches, only the newest has a replay',
      list.length === 10 && list[0].hasReplay === true && list.slice(1).every((m) => m.hasReplay === false));
    check('9. The old replay is deleted', (await get('/replay/' + first.id, cookie)).status === 404);
  } catch (error) {
    console.log('!! Test crashed: ' + error.message);
    failed++;
  } finally {
    sockets.forEach((s) => s.disconnect());
    await wait(500);
    if (ids.length) {
      await pool.query('DELETE FROM match_history WHERE player1_id = ANY($1::int[]) OR player2_id = ANY($1::int[])', [ids]);
      await pool.query('DELETE FROM users WHERE id = ANY($1::int[])', [ids]);
    }
    await pool.end();
    clearTimeout(timeout);
  }
  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exitCode = failed > 0 ? 1 : 0;
})();
