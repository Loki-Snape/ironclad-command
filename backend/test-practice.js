require('dotenv').config({ path: __dirname + '/.env' });
const { io } = require('socket.io-client');
const pool = require('./config/db');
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
  let userId = null;
  let socket = null;
  const username = 'practice_' + Date.now();
  const stats = async () => (await pool.query('SELECT elo_rating, wins, losses, draws FROM users WHERE id = $1', [userId])).rows[0];

  async function start(level) {
    const tossWait = waitFor(socket, 'TOSS_START', 3000);
    socket.emit('PLAY_BOT', { userId, username, level });
    const toss = await tossWait;
    const startWait = waitFor(socket, 'GAME_STARTED', 10000);
    socket.emit('SUBMIT_GUESS', { roomId: toss.roomId, guess: 50 });
    return { toss, game: (await startWait).gameState };
  }

  try {
    const res = await fetch(URL + '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password: 'throwaway-test-only' }),
    });
    userId = (await res.json()).user.id;
    const before = JSON.stringify(await stats());
    socket = io(URL);
    await waitFor(socket, 'connect', 5000);

    const first = await start();
    const bot = first.toss.players.p2;
    check('1. Tuk-Tuk joins at once', bot.username === 'Tuk-Tuk' && bot.userId < 0);
    const deck = first.game.units.filter((u) => u.owner === bot.userId).map((u) => u.type);
    check('2. Tuk-Tuk brings 3 different units (' + deck.join() + ')', deck.length === 3 && new Set(deck).size === 3);
    check('3. The game is marked as practice', first.game.practice === true);

    const over = waitFor(socket, 'GAME_OVER', 5000);
    socket.emit('RESIGN', { roomId: first.toss.roomId });
    const result = await over;
    check('4. Resigning ends the match with no ELO change', result.winnerId === bot.userId && result.eloChanges === null);

    const second = await start();
    check('5. A second practice match starts', second.toss.roomId !== first.toss.roomId);
    const draw = waitFor(socket, 'GAME_DRAW', 5000);
    socket.emit('DEBUG_FORCE_DRAW', { roomId: second.toss.roomId });
    check('6. A practice draw has no ELO change (needs ENABLE_DEBUG_DRAW=true)', (await draw).eloChanges === null);

    check('7. ELO and stats are unchanged', JSON.stringify(await stats()) === before);
    const history = await pool.query('SELECT id FROM match_history WHERE player1_id = $1 OR player2_id = $1', [userId]);
    check('8. No match history is saved', history.rowCount === 0);

    const play = async (level) => {
      const match = await start(level);
      const done = waitFor(socket, 'GAME_OVER', 5000);
      socket.emit('RESIGN', { roomId: match.toss.roomId });
      await done;
      return match.toss.players.p2.username;
    };
    const names = [];
    for (const level of ['Rotu Baba', 'Nalla Nikama', 'Chammu Chacha']) names.push(await play(level));
    check('9. Each chosen level joins (' + names.join() + ')', names.join() === 'Rotu Baba,Nalla Nikama,Chammu Chacha');
    check('10. An unknown level falls back to Tuk-Tuk', (await play('Jai')) === 'Tuk-Tuk');
  } catch (error) {
    console.log('!! Test crashed: ' + error.message + ' (is the backend running?)');
    failed++;
  } finally {
    if (socket) socket.disconnect();
    if (userId !== null) await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    await pool.end();
  }
  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exitCode = failed > 0 ? 1 : 0;
})();
