const { io } = require('socket.io-client');
const URL = 'http://localhost:5000';

const id1 = Number(process.argv[2]);
const id2 = Number(process.argv[3]);
if (!process.argv[2] || !process.argv[3] || Number.isNaN(id1) || Number.isNaN(id2)) {
  console.log('Usage: node backend/test-absorb-choice-live.js <id1> <id2>');
  console.log('Use two real THROWAWAY user ids. The backend must run with ENABLE_DEBUG_DRAW=true.');
  console.log('This test does not finish the match, so it changes no ELO or stats.');
  process.exit(1);
}

const A = { userId: id1, username: 'chooseA' };
const B = { userId: id2, username: 'chooseB' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const connected = (s) => new Promise((r) => s.on('connect', r));

setTimeout(() => {
  console.log('!! Timed out. Is the backend running with ENABLE_DEBUG_DRAW=true and are both ids real users?');
  process.exit(1);
}, 90000);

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
  const T = latest.turn;
  const O = T === A.userId ? B.userId : A.userId;
  const mover = T === A.userId ? a : b;
  let defender = T === A.userId ? b : a;

  let updates = 0;
  let entries = [];
  let required = null;
  let resolved = null;
  let drawOffered = false;
  let rejected = [];
  mover.on('STATE_UPDATED', (g) => { latest = g; updates++; });
  mover.on('LOG_ENTRY', ({ entry }) => entries.push(entry));
  mover.on('ABSORB_CHOICE_REQUIRED', (d) => { required = d; });
  mover.on('ABSORB_CHOICE_RESOLVED', (d) => { resolved = d; });
  mover.on('DRAW_OFFERED', () => { drawOffered = true; });
  mover.on('ABSORB_CHOICE_REJECTED', (d) => rejected.push(d.reason));
  defender.on('ABSORB_CHOICE_REJECTED', (d) => rejected.push(d.reason));

  const unitOf = (id) => latest.units.find((u) => u.id === id);
  const mk = (id, type, owner, x, y, extra) => Object.assign({ id, type, owner, x, y }, extra || {});

  async function setupAndDetonate(supportHp) {
    mover.emit('DEBUG_SET_UNITS', { roomId, actionPoints: 3, units: [
      mk('T_B', 'SuicideBomber', T, 5, 5), mk('O_S', 'Support', O, 4, 5, { hp: supportHp }), mk('O_T', 'Assault', O, 6, 5),
      mk('O_P', 'Protector', O, 9, 9, { absorbsLeft: 1 }), mk('T_X', 'Assault', T, 0, 0),
    ] });
    await wait(500);
    entries = [];
    updates = 0;
    required = null;
    resolved = null;
    mover.emit('USE_ABILITY', { roomId, unitId: 'T_B', abilityId: 'detonate', target: { x: 5, y: 5 } });
    await wait(600);
  }

  await setupAndDetonate(80);
  check('1. A choice is requested from the defender (1 of 2 units) and nothing is applied yet',
    required !== null && required.defenderId === O && required.count === 1 && required.options.length === 2 &&
    required.secondsLeft > 0 && resolved === null && updates === 0);

  mover.emit('MOVE_UNIT', { roomId, unitId: 'T_X', targetX: 1, targetY: 0 });
  mover.emit('ATTACK_UNIT', { roomId, attackerId: 'T_X', targetId: 'O_S' });
  mover.emit('USE_ABILITY', { roomId, unitId: 'T_B', abilityId: 'detonate', target: { x: 5, y: 5 } });
  mover.emit('END_TURN', { roomId });
  mover.emit('OFFER_DRAW', { roomId });
  await wait(600);
  check('2. Move, attack, ability, end turn and draw offer are all ignored while the choice is pending',
    updates === 0 && drawOffered === false && resolved === null);

  mover.emit('CHOOSE_ABSORB', { roomId, unitIds: ['O_T'] });
  await wait(400);
  check('3. The attacker cannot choose', rejected.join() === 'not_defender' && resolved === null);

  rejected = [];
  defender.emit('CHOOSE_ABSORB', { roomId, unitIds: [] });
  defender.emit('CHOOSE_ABSORB', { roomId, unitIds: ['T_X'] });
  defender.emit('CHOOSE_ABSORB', { roomId, unitIds: ['O_S', 'O_T'] });
  await wait(500);
  check('4. Empty, wrong-unit and too-long choices are rejected',
    rejected.join() === 'invalid_choice,invalid_choice,invalid_choice' && resolved === null && updates === 0);

  defender.disconnect();
  await wait(500);
  defender = io(URL);
  await connected(defender);
  defender.on('ABSORB_CHOICE_REJECTED', (d) => rejected.push(d.reason));
  const rejoined = new Promise((r) => defender.once('REJOINED', r));
  defender.emit('REJOIN_GAME', { userId: O });
  const back = await rejoined;
  check('5. A defender who reconnects gets the pending choice back',
    !!back.pendingChoice && back.pendingChoice.defenderId === O && back.pendingChoice.options.length === 2);

  defender.emit('CHOOSE_ABSORB', { roomId, unitIds: ['O_T'] });
  await wait(600);
  check('6. The chosen unit is shielded (Assault 100, Support dies), Protector destroyed, AP 0, same turn',
    resolved !== null && resolved.auto === false && unitOf('O_T').hp === 100 && unitOf('O_S').hp === 0 &&
    unitOf('O_P').hp === 0 && unitOf('T_B').hp === 0 && unitOf('T_X').x === 0 && latest.actionPoints === 0 &&
    latest.turn === T && entries.some((e) => e.type === 'absorb' && e.targetId === 'O_T'));

  await setupAndDetonate(30);
  const waitSeconds = required ? required.secondsLeft : 20;
  console.log('   ...waiting ' + waitSeconds + 's for the choice to time out');
  await wait(waitSeconds * 1000 + 500);
  check('7. On timeout the most damaged unit is shielded automatically (Support stays 30, Assault dies)',
    resolved !== null && resolved.auto === true && unitOf('O_S').hp === 30 && unitOf('O_T').hp === 0);

  mover.emit('END_TURN', { roomId });
  await wait(600);
  check('8. Actions work again after the choice (the turn passes to the defender)', latest.turn === O);

  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed > 0 ? 1 : 0);
})();
