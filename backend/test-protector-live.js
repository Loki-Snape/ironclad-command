const { io } = require('socket.io-client');
const URL = 'http://localhost:5000';

const id1 = Number(process.argv[2]);
const id2 = Number(process.argv[3]);
if (!process.argv[2] || !process.argv[3] || Number.isNaN(id1) || Number.isNaN(id2)) {
  console.log('Usage: node backend/test-protector-live.js <id1> <id2>');
  console.log('Use two real THROWAWAY user ids. The backend must run with ENABLE_DEBUG_DRAW=true.');
  console.log('This test does not finish the match, so it changes no ELO or stats.');
  process.exit(1);
}

const A = { userId: id1, username: 'protA' };
const B = { userId: id2, username: 'protB' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const connected = (s) => new Promise((r) => s.on('connect', r));

setTimeout(() => {
  console.log('!! Timed out. Is the backend running with ENABLE_DEBUG_DRAW=true and are both ids real users?');
  process.exit(1);
}, 60000);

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
  a.on('STATE_UPDATED', (g) => { latest = g; });
  a.on('LOG_ENTRY', ({ entry }) => entries.push(entry));

  const T = latest.turn;
  const O = T === A.userId ? B.userId : A.userId;
  const mover = T === A.userId ? a : b;
  const other = T === A.userId ? b : a;
  const unitOf = (id) => latest.units.find((u) => u.id === id);
  const mk = (id, type, owner, x, y, extra) => Object.assign({ id, type, owner, x, y }, extra || {});
  const count = (type) => entries.filter((e) => e.type === type).length;

  async function setup(units, actionPoints) {
    entries = [];
    mover.emit('DEBUG_SET_UNITS', { roomId, units, actionPoints });
    await wait(500);
  }
  async function attack(attackerId, targetId) {
    mover.emit('ATTACK_UNIT', { roomId, attackerId, targetId });
    await wait(500);
  }
  async function detonate(x, y) {
    mover.emit('USE_ABILITY', { roomId, unitId: 'T_B', abilityId: 'detonate', target: { x, y } });
    await wait(600);
  }

  // 1: an attack on a teammate is redirected to a far-away Protector
  await setup([
    mk('T_A', 'Assault', T, 2, 2), mk('O_S', 'Support', O, 2, 3), mk('O_P', 'Protector', O, 9, 9), mk('T_X', 'Assault', T, 0, 0),
  ], 3);
  await attack('T_A', 'O_S');
  check('1. An attack on a teammate is absorbed by the Protector (Support untouched, absorptions 3 -> 2, AP 3 -> 1, one absorb log and no attack log)',
    unitOf('O_S').hp === 80 && unitOf('O_P').hp === 120 && unitOf('O_P').absorbsLeft === 2 &&
    latest.actionPoints === 1 && count('absorb') === 1 && count('attack') === 0 &&
    entries.find((e) => e.type === 'absorb').targetId === 'O_S');

  // 2: a direct attack on the Protector deals damage and the 40 HP rule removes an absorption
  await setup([
    mk('T_A', 'Assault', T, 2, 2), mk('O_P', 'Protector', O, 2, 3, { hp: 100 }), mk('O_S', 'Support', O, 9, 9), mk('T_X', 'Assault', T, 0, 0),
  ], 3);
  await attack('T_A', 'O_P');
  check('2. A direct attack on the Protector: 100 -> 65 HP and absorptions drop from 3 to 2 (40 HP rule), a normal attack log of 35',
    unitOf('O_P').hp === 65 && unitOf('O_P').absorbsLeft === 2 && count('attack') === 1 && count('absorb') === 0 &&
    entries.find((e) => e.type === 'attack').damage === 35);

  // 3: the last absorption destroys the Protector
  await setup([
    mk('T_A', 'Assault', T, 2, 2), mk('O_S', 'Support', O, 2, 3), mk('O_P', 'Protector', O, 9, 9, { absorbsLeft: 1 }), mk('T_X', 'Assault', T, 0, 0),
  ], 3);
  await attack('T_A', 'O_S');
  check('3. Absorbing with 1 absorption left destroys the Protector (HP 0, absorptions 0), Support untouched, absorb and destroyed logs',
    unitOf('O_P').hp === 0 && unitOf('O_P').absorbsLeft === 0 && unitOf('O_S').hp === 80 &&
    count('absorb') === 1 && count('destroyed') === 1);

  // 4: a blast that hits 2 teammates is absorbed twice
  await setup([
    mk('T_B', 'SuicideBomber', T, 5, 5), mk('O_S', 'Support', O, 4, 5), mk('O_T', 'Assault', O, 6, 5),
    mk('O_P', 'Protector', O, 9, 9), mk('T_X', 'Assault', T, 0, 0),
  ], 3);
  await detonate(5, 5);
  check('4. A blast hitting 2 teammates: both absorbed (Support 80, Assault 100), Protector absorptions 3 -> 1, 2 absorb logs, no blast_hit, bomber dead',
    unitOf('O_S').hp === 80 && unitOf('O_T').hp === 100 && unitOf('O_P').absorbsLeft === 1 && unitOf('O_P').hp === 120 &&
    unitOf('T_B').hp === 0 && count('absorb') === 2 && count('blast_hit') === 0 && count('destroyed') === 1);

  // 5: a blast that hits all 3 of the squad: two absorbed, the Protector itself dies
  await setup([
    mk('T_B', 'SuicideBomber', T, 5, 5), mk('O_S', 'Support', O, 4, 5), mk('O_T', 'Assault', O, 6, 5),
    mk('O_P', 'Protector', O, 5, 6), mk('T_X', 'Assault', T, 0, 0),
  ], 3);
  await detonate(5, 5);
  check('5. A blast hitting the whole squad: Support and Assault absorbed, the Protector itself dies (HP 0), logs: 2 absorb, 1 blast_hit, 2 destroyed',
    unitOf('O_S').hp === 80 && unitOf('O_T').hp === 100 && unitOf('O_P').hp === 0 &&
    count('absorb') === 2 && count('blast_hit') === 1 && count('destroyed') === 2);

  // 6: only 1 absorption left and 2 teammates hit: the most damaged one is protected
  await setup([
    mk('T_B', 'SuicideBomber', T, 5, 5), mk('O_S', 'Support', O, 4, 5, { hp: 30 }), mk('O_T', 'Assault', O, 6, 5),
    mk('O_P', 'Protector', O, 9, 9, { absorbsLeft: 1 }), mk('T_X', 'Assault', T, 0, 0),
  ], 3);
  await detonate(5, 5);
  other.emit('CHOOSE_ABSORB', { roomId, unitIds: ['O_S'] });
  await wait(600);
  check('6. With 1 absorption left and 2 hits, the defender chooses the protected unit (Support stays at 30, Assault dies), and the Protector is destroyed',
    unitOf('O_S').hp === 30 && unitOf('O_T').hp === 0 && unitOf('O_P').hp === 0 &&
    count('absorb') === 1 && entries.find((e) => e.type === 'absorb').targetId === 'O_S' &&
    count('blast_hit') === 1 && count('destroyed') === 3);

  // 7: healing the Protector restores HP but not absorptions
  await setup([
    mk('T_D', 'Doctor', T, 5, 5), mk('T_P', 'Protector', T, 5, 6, { hp: 70, absorbsLeft: 2 }),
    mk('O_F', 'Assault', O, 9, 9), mk('T_X', 'Assault', T, 0, 0),
  ], 3);
  mover.emit('USE_ABILITY', { roomId, unitId: 'T_D', abilityId: 'heal', target: { x: 5, y: 6 } });
  await wait(500);
  check('7. Healing a Protector restores HP (70 -> 120) but its absorptions stay at 2',
    unitOf('T_P').hp === 120 && unitOf('T_P').absorbsLeft === 2);

  // 8: your own bomber's blast on your own units is not absorbed by your own Protector
  await setup([
    mk('T_B', 'SuicideBomber', T, 5, 5), mk('T_S', 'Support', T, 4, 5), mk('T_P', 'Protector', T, 9, 9),
    mk('O_F', 'Assault', O, 9, 0),
  ], 3);
  await detonate(5, 5);
  check('8. Friendly fire is not absorbed: your Support takes 50 (80 -> 30) and your Protector keeps 3 absorptions',
    unitOf('T_S').hp === 30 && unitOf('T_P').absorbsLeft === 3 && count('absorb') === 0 && count('blast_hit') === 1);

  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed > 0 ? 1 : 0);
})();
