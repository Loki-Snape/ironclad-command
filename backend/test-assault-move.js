const { io } = require('socket.io-client');
const URL = 'http://localhost:5000';
const A = { userId: 9101, username: 'moveA' };
const B = { userId: 9102, username: 'moveB' };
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

  let latest = startData.gameState;
  a.on('STATE_UPDATED', (g) => { latest = g; });

  const turnId = latest.turn;
  const mover = turnId === A.userId ? a : b;
  const assault = latest.units.find((u) => u.owner === turnId && u.type === 'Assault');
  const sniper = latest.units.find((u) => u.owner === turnId && u.type === 'Sniper');
  const dir = assault.y === 0 ? 1 : -1;
  const ax = assault.x;
  const ay = assault.y;
  const getUnit = (id) => latest.units.find((u) => u.id === id);

  async function tryMove(unit, x, y) {
    const before = JSON.stringify(latest);
    mover.emit('MOVE_UNIT', { roomId, unitId: unit.id, targetX: x, targetY: y });
    await wait(600);
    return JSON.stringify(latest) !== before;
  }

  const r1 = await tryMove(sniper, sniper.x, sniper.y + 2 * dir);
  check('1. Sniper 2-tile move is rejected', r1 === false && latest.actionPoints === 3);

  const r2 = await tryMove(assault, ax, ay + 2 * dir);
  check('2. Assault first move of 2 tiles is accepted', r2 === true && getUnit(assault.id).y === ay + 2 * dir);
  check('3. That move cost 1 AP and used the bonus', latest.actionPoints === 2 && getUnit(assault.id).firstMoveAvailable === false);

  const r4 = await tryMove(assault, ax, ay + 4 * dir);
  check('4. Assault second 2-tile move is rejected', r4 === false && latest.actionPoints === 2);

  const r5 = await tryMove(assault, ax, ay + 3 * dir);
  check('5. Assault normal 1-tile move still works', r5 === true && latest.actionPoints === 1);

  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed > 0 ? 1 : 0);
})();
