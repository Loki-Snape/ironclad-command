const { createUnit, getAbility, getThreatRange, resolveDetonation } = require('./config/units');

const GRID_SIZE = 11;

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

const B = createUnit('SuicideBomber', 'B', 1, 5, 5);
const E1 = createUnit('Assault', 'E1', 2, 5, 6);
const A1 = createUnit('Support', 'A1', 1, 4, 5);
const E3 = createUnit('Assault', 'E3', 2, 6, 6);
const E2 = createUnit('Assault', 'E2', 2, 8, 8);
const G = createUnit('Assault', 'G', 2, 5, 4);
G.hp = 0;

const BOARD = [B, E1, A1, E3, E2, G];

check('1. createUnit SuicideBomber stats', `${B.hp},${B.atk},${B.range},${B.ammo},${B.firstMoveAvailable}`, '50,5,3,null,false');

const detonateAbility = getAbility('SuicideBomber', 'detonate');
const assaultAbility = getAbility('Assault', 'detonate');
check('2. getAbility SuicideBomber detonate and Assault detonate', `${detonateAbility.cost},${detonateAbility.allyDamage},${assaultAbility}`, '3,50,null');

const sniper6 = createUnit('Sniper', 'S6', 1, 0, 0);
const sniper0 = createUnit('Sniper', 'S0', 1, 0, 1);
sniper0.ammo = 0;
check('3. getThreatRange across unit types', `${getThreatRange(B)},${getThreatRange(E1)},${getThreatRange(sniper6)},${getThreatRange(sniper0)}`, '3,1,3,1');

const r4 = resolveDetonation(B, 5, 5, BOARD, GRID_SIZE);
check('4. resolveDetonation in place returns 2 hits', `${r4.ok},${r4.steps},${r4.hits.length}`, 'true,0,2');

const hitE1 = r4.hits.find((h) => h.unitId === 'E1');
check('5. Enemy hit E1 takes 100 damage to 0 hp', `${hitE1.enemy},${hitE1.damage},${hitE1.hpAfter}`, 'true,100,0');

const hitA1 = r4.hits.find((h) => h.unitId === 'A1');
check('6. Ally hit A1 takes 50 damage to 30 hp', `${hitA1.enemy},${hitA1.damage},${hitA1.hpAfter}`, 'false,50,30');

const invalidHits = r4.hits.some((h) => h.unitId === 'E3' || h.unitId === 'E2' || h.unitId === 'G');
check('7. E3, E2, and grave G are not hit', invalidHits, false);

const lowA1 = { ...A1, hp: 30 };
const boardLowA1 = [B, E1, lowA1, E3, E2, G];
const r8 = resolveDetonation(B, 5, 5, boardLowA1, GRID_SIZE);
const hitLowA1 = r8.hits.find((h) => h.unitId === 'A1');
check('8. Ally with 30 hp takes 30 damage to 0 hp', `${hitLowA1.damage},${hitLowA1.hpAfter}`, '30,0');

const r9 = resolveDetonation(B, 6, 5, BOARD, GRID_SIZE);
check('9. Move 1 tile right then blast hits only E3', `${r9.ok},${r9.steps},${r9.hits.length},${r9.hits[0]?.unitId}`, 'true,1,1,E3');

check('10. Target occupied by living unit E1 fails', resolveDetonation(B, 5, 6, BOARD, GRID_SIZE).ok, false);
check('11. Target occupied by grave G fails', resolveDetonation(B, 5, 4, BOARD, GRID_SIZE).ok, false);
check('12. Target 2 tiles away fails', resolveDetonation(B, 7, 5, BOARD, GRID_SIZE).ok, false);

const cornerB = createUnit('SuicideBomber', 'CB', 1, 0, 0);
check('13. Out of bounds target (-1,0) fails', resolveDetonation(cornerB, -1, 0, [cornerB], GRID_SIZE).ok, false);

const r14 = resolveDetonation(E1, 5, 6, BOARD, GRID_SIZE);
check('14. Non-bomber Assault fails with no_such_ability', `${r14.ok},${r14.reason}`, 'false,no_such_ability');

const deadB = { ...B, hp: 0 };
const r15 = resolveDetonation(deadB, 5, 5, [deadB], GRID_SIZE);
check('15. Dead bomber fails with dead', `${r15.ok},${r15.reason}`, 'false,dead');

check('16. Detonation result has cost 3', r4.cost, 3);

console.log(`Summary: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
