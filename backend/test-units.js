const { createUnit, getAttackProfile, isValidMove } = require('./config/units');

const GRID_SIZE = 11;

function makeUnit(x, y, firstMoveAvailable = false, hp = 100, type = 'Assault') {
  return { id: `u_${x}_${y}`, owner: 1, type, hp, maxHp: 100, x, y, atk: 35, range: 1, firstMoveAvailable };
}

let passed = 0;
let failed = 0;

function check(label, actual, expected) {
  if (actual === expected) {
    console.log('PASS:', label);
    passed++;
  } else {
    console.log('FAIL:', label, `(expected ${expected}, got ${actual})`);
    failed++;
  }
}

const assault = createUnit('Assault', 'p1_1', 1, 0, 0);
const sniper = createUnit('Sniper', 'p1_2', 1, 5, 0);
const support = createUnit('Support', 'p1_3', 1, 10, 0);

check('1. createUnit Assault has firstMoveAvailable true and ammo null', `${assault.firstMoveAvailable},${assault.ammo}`, 'true,null');
check('2. createUnit Sniper has ammo 6 and firstMoveAvailable false', `${sniper.ammo},${sniper.firstMoveAvailable}`, '6,false');
check('3. createUnit Support has ammo null and firstMoveAvailable false', `${support.ammo},${support.firstMoveAvailable}`, 'null,false');

const p4 = getAttackProfile(sniper);
check('4. getAttackProfile Sniper ammo 6', `${p4.range},${p4.atk}`, '3,45');

const p5 = getAttackProfile({ ...sniper, ammo: 0 });
check('5. getAttackProfile Sniper ammo 0', `${p5.range},${p5.atk}`, '1,10');

const p6 = getAttackProfile(assault);
check('6. getAttackProfile Assault', `${p6.range},${p6.atk}`, '1,35');

const p7 = getAttackProfile({ id: 'a_no_ammo', owner: 1, type: 'Assault', hp: 100, maxHp: 100, x: 0, y: 0, atk: 35, range: 1 });
check('7. getAttackProfile Assault without ammo field', `${p7.range},${p7.atk}`, '1,35');

const m8 = isValidMove(makeUnit(5, 5, true), 5, 6, [], GRID_SIZE);
check('8. isValidMove 1 step no blockers', `${m8.ok},${m8.steps}`, 'true,1');

const m9 = isValidMove(makeUnit(5, 5, true), 5, 7, [], GRID_SIZE);
check('9. isValidMove Assault firstMoveAvailable 2 steps clear', `${m9.ok},${m9.steps}`, 'true,2');

const m10 = isValidMove(makeUnit(5, 5, true), 5, 7, [makeUnit(5, 6, false, 0)], GRID_SIZE);
check('10. isValidMove Assault firstMoveAvailable blocked by grave', m10.ok, false);

const m11 = isValidMove(makeUnit(5, 5, true), 6, 6, [makeUnit(6, 5)], GRID_SIZE);
check('11. isValidMove diagonal with (6,5) blocked and (5,6) free', `${m11.ok},${m11.steps}`, 'true,2');

const m12 = isValidMove(makeUnit(5, 5, true), 6, 6, [makeUnit(6, 5), makeUnit(5, 6)], GRID_SIZE);
check('12. isValidMove diagonal with both (6,5) and (5,6) occupied', m12.ok, false);

const m13 = isValidMove(makeUnit(5, 5, true), 5, 6, [makeUnit(5, 6)], GRID_SIZE);
check('13. isValidMove target cell occupied', m13.ok, false);

const m14 = isValidMove(makeUnit(5, 5, false), 5, 7, [], GRID_SIZE);
check('14. isValidMove 2 away with firstMoveAvailable false', m14.ok, false);

const m15 = isValidMove(makeUnit(0, 0, true), -1, 0, [], GRID_SIZE);
check('15. isValidMove out of bounds (-1,0)', m15.ok, false);

const m16 = isValidMove(makeUnit(5, 5, true), 5, 8, [], GRID_SIZE);
check('16. isValidMove 3 tiles away', m16.ok, false);

console.log(`Summary: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
