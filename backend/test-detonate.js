const { io } = require('socket.io-client');
const URL = 'http://localhost:5000';

const id1 = Number(process.argv[2]);
const id2 = Number(process.argv[3]);
if (!process.argv[2] || !process.argv[3] || Number.isNaN(id1) || Number.isNaN(id2)) {
  console.log('Usage: node backend/test-detonate.js <id1> <id2>');
  console.log('Use two real THROWAWAY user ids. The backend must run with ENABLE_DEBUG_DRAW=true.');
  console.log('The last check ends the match as a draw, which changes those two users stats.');
  process.exit(1);
}

const A = { userId: id1, username: 'detA' };
const B = { userId: id2, username: 'detB' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const connected = (s) => new Promise((r) => s.on('connect', r));

setTimeout(() => {
  console.log('!! Timed out. Is the backend running with ENABLE_DEBUG_DRAW=true and are both ids real users?');
  process.exit(1);
}, 40000);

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
  let entries = [];
  let rejections = [];
  a.on('STATE_UPDATED', (g) => { latest = g; });
  a.on('LOG_ENTRY', ({ entry }) => entries.push(entry));
  a.on('ABILITY_REJECTED', (d) => rejections.push(d));
  b.on('ABILITY_REJECTED', (d) => rejections.push(d));

  const T = latest.turn;
  const O = T === A.userId ? B.userId : A.userId;
  const mover = T === A.userId ? a : b;
  const unitOf = (id) => latest.units.find((u) => u.id === id);
  const mk = (id, type, owner, x, y) => ({ id, type, owner, x, y });

  async function setup(units, actionPoints) {
    entries = [];
    rejections = [];
    mover.emit('DEBUG_SET_UNITS', { roomId, units, actionPoints });
    await wait(500);
  }
  async function detonate(x, y) {
    mover.emit('USE_ABILITY', { roomId, unitId: 'T_B', abilityId: 'detonate', target: { x, y } });
    await wait(600);
  }

  // A: not enough AP
  await setup([mk('T_B', 'SuicideBomber', T, 5, 5), mk('O_1', 'Assault', O, 5, 6), mk('O_2', 'Sniper', O, 9, 9), mk('T_S', 'Assault', T, 0, 0)], 2);
  await detonate(5, 5);
  check('1. Detonate with only 2 AP is rejected with not_enough_ap',
    rejections.length === 1 && rejections[0].reason === 'not_enough_ap' && unitOf('T_B').hp === 50 && unitOf('O_1').hp === 100);

  // B: bad target (2 tiles away)
  await setup([mk('T_B', 'SuicideBomber', T, 5, 5), mk('O_1', 'Assault', O, 5, 6), mk('O_2', 'Sniper', O, 9, 9), mk('T_S', 'Assault', T, 0, 0)], 3);
  await detonate(7, 5);
  check('2. Detonate at a target 2 tiles away is rejected with bad_target',
    rejections.length === 1 && rejections[0].reason === 'bad_target' && unitOf('T_B').hp === 50);

  // C: blast in place with one enemy and one ally next to the bomber
  await setup([
    mk('T_B', 'SuicideBomber', T, 5, 5), mk('T_A', 'Support', T, 4, 5), mk('O_1', 'Assault', O, 5, 6),
    mk('O_2', 'Sniper', O, 9, 9), mk('T_S', 'Assault', T, 0, 0),
  ], 3);
  await detonate(5, 5);
  check('3. Blast in place: bomber dead, enemy dead, ally at 30 HP, far enemy untouched, AP 0',
    unitOf('T_B').hp === 0 && unitOf('O_1').hp === 0 && unitOf('T_A').hp === 30 && unitOf('O_2').hp === 60 && latest.actionPoints === 0);
  const count = (type) => entries.filter((e) => e.type === type).length;
  check('4. The log has 1 detonate, 2 blast_hit and 2 destroyed entries',
    count('detonate') === 1 && count('blast_hit') === 2 && count('destroyed') === 2);

  // D: move one tile, then blast
  await setup([
    mk('T_B', 'SuicideBomber', T, 5, 5), mk('O_1', 'Assault', O, 6, 6), mk('O_2', 'Assault', O, 5, 6), mk('T_S', 'Assault', T, 0, 0),
  ], 3);
  await detonate(6, 5);
  check('5. Move then blast: bomber ends dead at (6,5), enemy at (6,6) dead, diagonal enemy at (5,6) untouched',
    unitOf('T_B').x === 6 && unitOf('T_B').y === 5 && unitOf('T_B').hp === 0 && unitOf('O_1').hp === 0 && unitOf('O_2').hp === 100);

  // E: both squads wiped out by one blast
  await setup([mk('T_B', 'SuicideBomber', T, 5, 5), mk('O_1', 'Assault', O, 5, 6)], 3);
  const drawPromise = new Promise((r) => a.once('GAME_DRAW', r));
  await detonate(5, 5);
  const draw = await Promise.race([drawPromise, wait(5000).then(() => null)]);
  check('6. A blast that wipes out both squads ends the match as a draw (mutual_destruction)',
    !!draw && draw.reason === 'mutual_destruction');

  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed > 0 ? 1 : 0);
})();
