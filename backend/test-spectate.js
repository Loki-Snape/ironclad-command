const { io } = require('socket.io-client');
const URL = 'http://localhost:5000';
const A = { userId: 9301, username: 'specA' };
const B = { userId: 9302, username: 'specB' };
const C = { userId: 9304, username: 'specPractice' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const connected = (s) => new Promise((r) => s.on('connect', r));

setTimeout(() => { console.log('!! Timed out. Is the backend running?'); process.exit(1); }, 40000);

let passed = 0;
let failed = 0;
function check(label, ok) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (ok) passed++; else failed++;
}

// Sends an event and waits for one reply.
function ask(socket, event, payload, reply) {
  return new Promise((resolve) => {
    socket.once(reply, resolve);
    socket.emit(event, payload);
  });
}

async function startMatch(socket, roomPromise, guess) {
  const { roomId } = await roomPromise;
  const started = new Promise((r) => socket.once('GAME_STARTED', r));
  socket.emit('SUBMIT_GUESS', { roomId, guess });
  return { roomId, started };
}

(async () => {
  const a = io(URL);
  const b = io(URL);
  const s = io(URL);
  const c = io(URL);
  await Promise.all([connected(a), connected(b), connected(s), connected(c)]);

  const toss = new Promise((r) => a.once('TOSS_START', r));
  a.emit('FIND_MATCH', A);
  b.emit('FIND_MATCH', B);
  const { roomId } = await toss;
  const started = new Promise((r) => a.once('GAME_STARTED', r));
  a.emit('SUBMIT_GUESS', { roomId, guess: 10 });
  b.emit('SUBMIT_GUESS', { roomId, guess: 90 });
  const game = (await started).gameState;

  const list = async () => (await ask(s, 'LIST_GAMES', {}, 'GAMES_LIST')).games;
  const row = (await list()).find((g) => g.roomId === roomId);
  check('1. The match is listed with both players', !!row && [row.p1.username, row.p2.username].sort().join() === 'specA,specB');

  const bad1 = await ask(s, 'SPECTATE_GAME', { roomId: 'nope' }, 'SPECTATE_FAILED');
  const bad2 = await ask(s, 'SPECTATE_GAME', { roomId: '__proto__' }, 'SPECTATE_FAILED');
  check('2. Unknown rooms are refused', bad1.reason === 'not_found' && bad2.reason === 'not_found');

  const own = await ask(a, 'SPECTATE_GAME', { roomId }, 'SPECTATE_FAILED');
  check('3. A player in a match cannot spectate', own.reason === 'in_a_match');

  const view = await ask(s, 'SPECTATE_GAME', { roomId }, 'SPECTATE_STARTED');
  check('4. The spectator gets the board and the log', view.gameState.units.length === 6 && view.log.length === 1);

  const seen = [];
  s.onAny((event) => seen.push(event));
  const turnId = game.turn;
  const mover = turnId === A.userId ? a : b;
  const assault = game.units.find((u) => u.owner === turnId && u.type === 'Assault');
  const move = { roomId, unitId: assault.id, targetX: assault.x, targetY: assault.y + (assault.y === 0 ? 1 : -1) };

  s.emit('MOVE_UNIT', move);
  s.emit('END_TURN', { roomId });
  s.emit('OFFER_DRAW', { roomId });
  s.emit('RESIGN', { roomId });
  await wait(800);
  check('5. Spectator actions are ignored', seen.length === 0);

  mover.emit('MOVE_UNIT', move);
  await wait(600);
  check('6. The spectator receives live updates', seen.includes('STATE_UPDATED') && seen.includes('LOG_ENTRY'));

  s.emit('STOP_SPECTATING', {});
  await wait(300);
  seen.length = 0;
  mover.emit('END_TURN', { roomId });
  await wait(600);
  check('7. Nothing arrives after leaving', seen.length === 0);

  const tossC = new Promise((r) => c.once('TOSS_START', r));
  c.emit('PLAY_BOT', C);
  const practice = await startMatch(c, tossC, 50);
  await practice.started;
  check('8. Practice matches are not listed', !(await list()).some((g) => g.roomId === practice.roomId));

  await ask(s, 'SPECTATE_GAME', { roomId }, 'SPECTATE_STARTED');
  seen.length = 0;
  a.disconnect();
  await wait(500);
  b.disconnect();
  await wait(800);
  check('9. The spectator is told when the match is cancelled', seen.includes('MATCH_CANCELLED'));
  check('10. A finished match leaves the list', !(await list()).some((g) => g.roomId === roomId));

  // End the practice match, or an immediate rerun cannot start a new one.
  c.emit('RESIGN', { roomId: practice.roomId });
  await wait(500);

  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed > 0 ? 1 : 0);
})();
