const { io } = require('socket.io-client');
const URL = 'http://localhost:5000';

const id1 = Number(process.argv[2]);
const id2 = Number(process.argv[3]);
if (!process.argv[2] || !process.argv[3] || Number.isNaN(id1) || Number.isNaN(id2)) {
  console.log('Usage: node backend/test-heal-live.js <id1> <id2>');
  console.log('Use two real THROWAWAY user ids. The backend must run with ENABLE_DEBUG_DRAW=true.');
  console.log('This test does not finish the match, so it changes no ELO or stats.');
  process.exit(1);
}

const A = { userId: id1, username: 'healA' };
const B = { userId: id2, username: 'healB' };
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
  const mk = (id, type, owner, x, y, extra) => Object.assign({ id, type, owner, x, y }, extra || {});
  const count = (type) => entries.filter((e) => e.type === type).length;

  async function setup(units, actionPoints) {
    entries = [];
    rejections = [];
    mover.emit('DEBUG_SET_UNITS', { roomId, units, actionPoints });
    await wait(500);
  }
  // Give the mover fresh Action Points while keeping every unit exactly as it is now.
  async function setAP(actionPoints) {
    const units = latest.units.map((u) => ({
      id: u.id, type: u.type, owner: u.owner, x: u.x, y: u.y,
      hp: u.hp, ammo: u.ammo, healsLeft: u.healsLeft, revive: u.revive,
    }));
    mover.emit('DEBUG_SET_UNITS', { roomId, units, actionPoints });
    await wait(500);
  }
  async function heal(x, y) {
    mover.emit('USE_ABILITY', { roomId, unitId: 'T_D', abilityId: 'heal', target: { x, y } });
    await wait(500);
  }
  async function attack(targetId) {
    mover.emit('ATTACK_UNIT', { roomId, attackerId: 'T_D', targetId });
    await wait(500);
  }

  // 1 + 2: heal a hurt ally, then try a second heal with only 1 AP left
  await setup([
    mk('T_D', 'Doctor', T, 5, 5), mk('T_A', 'Assault', T, 5, 6, { hp: 40 }),
    mk('O_F', 'Sniper', O, 9, 9), mk('T_S', 'Assault', T, 0, 0),
  ], 3);
  await heal(5, 6);
  check('1. Heal: hurt Assault goes 40 -> 90 HP, Doctor has 2 heals left, AP 1, one heal log entry of 50',
    unitOf('T_A').hp === 90 && unitOf('T_D').healsLeft === 2 && latest.actionPoints === 1 &&
    count('heal') === 1 && entries.find((e) => e.type === 'heal').amount === 50);
  await heal(5, 6);
  check('2. A second heal with only 1 AP left is rejected with not_enough_ap',
    rejections.length === 1 && rejections[0].reason === 'not_enough_ap' && unitOf('T_A').hp === 90);

  // 3 + 4 + 5: invalid targets
  await setup([
    mk('T_D', 'Doctor', T, 5, 5), mk('T_S', 'Support', T, 4, 5), mk('O_1', 'Assault', O, 6, 5),
    mk('T_F', 'Sniper', T, 5, 8, { hp: 30 }), mk('T_X', 'Assault', T, 0, 0),
  ], 3);
  await heal(4, 5);
  check('3. Healing a full-HP ally is rejected with full_hp', rejections.length === 1 && rejections[0].reason === 'full_hp');
  await heal(6, 5);
  check('4. Healing an enemy is rejected with not_ally', rejections.length === 2 && rejections[1].reason === 'not_ally');
  await heal(5, 8);
  check('5. Healing a far ally is rejected with not_adjacent and nothing was used up',
    rejections.length === 3 && rejections[2].reason === 'not_adjacent' && unitOf('T_D').healsLeft === 3 && latest.actionPoints === 3);

  // 6: first heal on a grave
  await setup([
    mk('T_D', 'Doctor', T, 5, 5), mk('G', 'Assault', T, 5, 4, { hp: 0 }),
    mk('O_F', 'Sniper', O, 9, 9), mk('T_S', 'Assault', T, 0, 0),
  ], 3);
  await heal(5, 4);
  check('6. First heal on a grave: ally still dead, revive progress 1 on G, Doctor has 2 heals left, a revive_step log entry',
    unitOf('G').hp === 0 && unitOf('T_D').revive && unitOf('T_D').revive.unitId === 'G' && unitOf('T_D').revive.count === 1 &&
    unitOf('T_D').healsLeft === 2 && count('revive_step') === 1);

  // 7: second consecutive heal on the same grave (next turn, simulated)
  await setup([
    mk('T_D', 'Doctor', T, 5, 5, { healsLeft: 2, revive: { unitId: 'G', count: 1 } }), mk('G', 'Assault', T, 5, 4, { hp: 0 }),
    mk('O_F', 'Sniper', O, 9, 9), mk('T_S', 'Assault', T, 0, 0),
  ], 3);
  await heal(5, 4);
  check('7. Second consecutive heal revives G at full HP (100), Doctor has 1 heal left, revive progress cleared, a revive log entry',
    unitOf('G').hp === 100 && unitOf('T_D').healsLeft === 1 && unitOf('T_D').revive === null && count('revive') === 1);

  // 8: no heals left
  await setup([
    mk('T_D', 'Doctor', T, 5, 5, { healsLeft: 0 }), mk('T_A', 'Assault', T, 5, 6, { hp: 40 }),
    mk('O_F', 'Sniper', O, 9, 9), mk('T_S', 'Assault', T, 0, 0),
  ], 3);
  await heal(5, 6);
  check('8. A Doctor with no heals left is rejected with no_heals_left',
    rejections.length === 1 && rejections[0].reason === 'no_heals_left' && unitOf('T_A').hp === 40);

  // 9 + 10: the Doctor's 3 attacks do 25, 25, 15 and a 4th is ignored
  await setup([mk('T_D', 'Doctor', T, 5, 5), mk('O_1', 'Assault', O, 5, 6), mk('T_X', 'Assault', T, 0, 0)], 3);
  await attack('O_1');
  await setAP(3);
  await attack('O_1');
  await setAP(3);
  await attack('O_1');
  check('9. Three Doctor attacks deal 25, 25 and 15 (enemy 100 -> 35) and leave the Doctor with 0 attacks',
    unitOf('O_1').hp === 35 && unitOf('T_D').ammo === 0 &&
    entries.filter((e) => e.type === 'attack').map((e) => e.damage).join(',') === '25,25,15');
  await setAP(3);
  await attack('O_1');
  check('10. A 4th attack is ignored (enemy stays at 35 HP, AP stays 3)', unitOf('O_1').hp === 35 && latest.actionPoints === 3);

  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed > 0 ? 1 : 0);
})();
