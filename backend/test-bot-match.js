require('dotenv').config({ path: __dirname + '/.env' });
const { io } = require('socket.io-client');
const pool = require('./config/db');
const { findPair, botDelayMs } = require('./engine/matchmaking');
const URL = 'http://localhost:5000';

let passed = 0;
let failed = 0;
function check(label, ok) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (ok) passed++; else failed++;
}

const waitFor = (socket, event, ms) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('no ' + event + ' within ' + ms + ' ms')), ms);
  socket.once(event, (data) => { clearTimeout(timer); resolve(data); });
});

(async () => {
  const entry = (userId, elo) => ({ userId, elo, since: 0 });
  check('1. Close ratings pair at once, far ones do not',
    !!findPair([entry(1, 1200), entry(2, 1300)], 0) && findPair([entry(1, 1200), entry(2, 1900)], 0) === null);
  check('2. The window widens with waiting', !!findPair([entry(1, 1200), entry(2, 1900)], 20000));
  check('3. A bot joins between 20 and 25 seconds', botDelayMs(() => 0) === 20000 && botDelayMs(() => 0.999999) <= 25000);

  let userId = null;
  let socket = null;
  let bots = [];
  try {
    bots = (await pool.query('SELECT id, elo_rating, wins, losses, draws FROM users WHERE is_bot')).rows;
    if (bots.length === 0) throw new Error('No bots. Run node backend/seed-bots.js first.');
    const username = 'botmatch_' + Date.now();
    const res = await fetch(URL + '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password: 'throwaway-test-only' }),
    });
    userId = (await res.json()).user.id;

    socket = io(URL);
    await waitFor(socket, 'connect', 5000);
    let botId = null;
    let turns = 0;
    let botActed = false;
    socket.on('LOG_ENTRY', ({ entry: e }) => {
      if (e.type === 'turn') turns++;
      else if (e.owner === botId || e.attackerOwner === botId) botActed = true;
    });

    console.log('   ...waiting up to 30s for a bot');
    const started = Date.now();
    const tossWait = waitFor(socket, 'TOSS_START', 30000);
    socket.emit('FIND_MATCH', { userId, username });
    const toss = await tossWait;
    const seconds = (Date.now() - started) / 1000;
    check('4. A bot joins after about 20 to 25 seconds (took ' + seconds.toFixed(1) + ')', seconds >= 19.5 && seconds <= 29);
    botId = toss.players.p2.userId;
    check('5. The opponent is a bot and nothing marks it',
      bots.some((b) => b.id === botId) && Object.keys(toss.players.p2).sort().join() === 'userId,username');

    const startWait = waitFor(socket, 'GAME_STARTED', 15000);
    socket.emit('SUBMIT_GUESS', { roomId: toss.roomId, guess: 50 });
    const start = await startWait;
    socket.on('STATE_UPDATED', (g) => {
      if (g.turn === userId) socket.emit('END_TURN', { roomId: toss.roomId });
    });
    if (start.gameState.turn === userId) socket.emit('END_TURN', { roomId: toss.roomId });
    check('6. The match starts', start.gameState.units.length === 6);

    for (let i = 0; i < 60 && !(botActed && turns >= 2); i++) await new Promise((r) => setTimeout(r, 500));
    check('7. The bot takes its turn and passes it back', botActed && turns >= 2);

    const declined = waitFor(socket, 'DRAW_DECLINED', 10000);
    socket.emit('OFFER_DRAW', { roomId: toss.roomId });
    await declined;
    check('8. The bot declines a draw offer', true);

    const over = waitFor(socket, 'GAME_OVER', 10000);
    socket.emit('RESIGN', { roomId: toss.roomId });
    check('9. Resigning gives the bot the win', (await over).winnerId === botId);
  } catch (error) {
    console.log('!! Test crashed: ' + error.message + ' (is the backend running?)');
    failed++;
  } finally {
    if (socket) socket.disconnect();
    if (userId !== null) {
      await pool.query('DELETE FROM match_history WHERE player1_id = $1 OR player2_id = $1', [userId]);
      for (const b of bots) {
        await pool.query('UPDATE users SET elo_rating = $1, wins = $2, losses = $3, draws = $4 WHERE id = $5 AND is_bot',
          [b.elo_rating, b.wins, b.losses, b.draws, b.id]);
      }
      await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    }
    await pool.end();
  }
  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exitCode = failed > 0 ? 1 : 0;
})();
