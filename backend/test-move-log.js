const { io } = require('socket.io-client');
const URL = 'http://localhost:5000';
const A = { userId: 9201, username: 'logA' };
const B = { userId: 9202, username: 'logB' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const connected = (s) => new Promise((r) => s.on('connect', r));

setTimeout(() => { console.log('!! Timed out. Is the backend running?'); process.exit(1); }, 30000);

let passed = 0;
let failed = 0;
function check(label, ok) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (ok) passed++; else failed++;
}

(async () => {
  const a = io(URL);
  const b = io(URL);
  await Promise.all([connected(a), connected(b)]);

  let roomId;
  const tossStart = new Promise((r) => a.once('TOSS_START', (d) => { roomId = d.roomId; r(); }));
  a.emit('FIND_MATCH', A);
  b.emit('FIND_MATCH', B);
  await tossStart;

  const started = new Promise((r) => a.once('GAME_STARTED', r));
  a.emit('SUBMIT_GUESS', { roomId, guess: 10 });
  b.emit('SUBMIT_GUESS', { roomId, guess: 90 });
  const startData = await started;

  const entries = [];
  a.on('LOG_ENTRY', ({ entry }) => entries.push(entry));

  const turnId = startData.gameState.turn;
  const otherId = turnId === A.userId ? B.userId : A.userId;
  const mover = turnId === A.userId ? a : b;

  check('1. GAME_STARTED carries a log with one turn entry',
    Array.isArray(startData.log) && startData.log.length === 1 && startData.log[0].type === 'turn' &&
    startData.log[0].player === turnId && startData.log[0].turn === 1);

  const assault = startData.gameState.units.find((u) => u.owner === turnId && u.type === 'Assault');
  const dir = assault.y === 0 ? 1 : -1;
  mover.emit('MOVE_UNIT', { roomId, unitId: assault.id, targetX: assault.x, targetY: assault.y + dir });
  await wait(600);
  const mv = entries.find((e) => e.type === 'move');
  check('2. A move produces a LOG_ENTRY with from and to',
    !!mv && mv.unitId === assault.id && mv.owner === turnId && mv.from.y === assault.y && mv.to.y === assault.y + dir);

  mover.emit('END_TURN', { roomId });
  await wait(600);
  const turns = entries.filter((e) => e.type === 'turn');
  check('3. End turn produces a turn entry for the other player with turn number 2',
    turns.length === 1 && turns[0].player === otherId && turns[0].turn === 2);

  check('4. Entry ids keep increasing', entries.length === 2 && entries[1].id > entries[0].id);

  const c = io(URL);
  await connected(c);
  const rejoined = new Promise((r) => c.once('REJOINED', r));
  c.emit('REJOIN_GAME', { userId: A.userId });
  const rj = await rejoined;
  check('5. REJOINED carries the full log of 3 entries',
    Array.isArray(rj.log) && rj.log.length === 3 && rj.log[0].type === 'turn' && rj.log[1].type === 'move' && rj.log[2].type === 'turn');

  check('6. GAME_STARTED and REJOINED carry a playerInfo object',
    typeof startData.playerInfo === 'object' && startData.playerInfo !== null &&
    typeof rj.playerInfo === 'object' && rj.playerInfo !== null);

  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed > 0 ? 1 : 0);
})();
