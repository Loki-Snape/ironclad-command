const {
  createUnit, getAbility, getAttackProfile, getThreatRange, resolveHeal, hasHealTarget,
} = require('./config/units');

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

const D = createUnit('Doctor', 'D', 1, 5, 5);
const A1 = createUnit('Assault', 'A1', 1, 5, 6);
A1.hp = 40;
const S1 = createUnit('Support', 'S1', 1, 4, 5);
const E1 = createUnit('Assault', 'E1', 2, 6, 5);
const F = createUnit('Sniper', 'F', 1, 5, 8);
F.hp = 30;
const G = createUnit('Assault', 'G', 1, 5, 4);
G.hp = 0;

const BOARD = [D, A1, S1, E1, F, G];

check('1. createUnit Doctor stats', `${D.hp},${D.atk},${D.range},${D.ammo},${D.healsLeft},${D.revive}`, '60,25,1,3,3,null');
check('2. createUnit Assault healsLeft and revive', `${E1.healsLeft},${E1.revive}`, 'null,null');
check('3. getAbility Doctor heal and Assault heal', `${getAbility('Doctor', 'heal').cost},${getAbility('Assault', 'heal')}`, '2,null');

const docSchedule = [3, 2, 1, 0]
  .map((ammo) => {
    const p = getAttackProfile({ ...D, ammo });
    return `${p.range},${p.atk}`;
  })
  .join('|');
check('4. getAttackProfile Doctor schedule', docSchedule, '1,25|1,25|1,15|0,0');

check('5. getThreatRange Doctor ammo 3 vs 0', `${getThreatRange({ ...D, ammo: 3 })},${getThreatRange({ ...D, ammo: 0 })}`, '1,0');

const r6 = resolveHeal(D, 5, 6, BOARD);
check('6. resolveHeal heals hurt Assault A1', `${r6.ok},${r6.kind},${r6.amount},${r6.hpAfter},${r6.healsLeft}`, 'true,heal,50,90,2');

const boardA70 = [D, { ...A1, hp: 70 }, S1, E1, F, G];
const r7 = resolveHeal(D, 5, 6, boardA70);
check('7. resolveHeal caps at maxHp', `${r7.amount},${r7.hpAfter}`, '30,100');

const r8 = resolveHeal(D, 4, 5, BOARD);
check('8. resolveHeal on full HP Support S1', `${r8.ok},${r8.reason}`, 'false,full_hp');

const r9 = resolveHeal(D, 6, 5, BOARD);
check('9. resolveHeal on enemy E1', `${r9.ok},${r9.reason}`, 'false,not_ally');

const r10 = resolveHeal(D, 5, 8, BOARD);
check('10. resolveHeal on non-adjacent Sniper F', `${r10.ok},${r10.reason}`, 'false,not_adjacent');

const r11 = resolveHeal(D, 5, 5, BOARD);
check('11. resolveHeal on self', `${r11.ok},${r11.reason}`, 'false,self');

const r12 = resolveHeal(D, 7, 7, BOARD);
check('12. resolveHeal on empty cell', `${r12.ok},${r12.reason}`, 'false,bad_target');

const r13 = resolveHeal({ ...D, healsLeft: 0 }, 5, 6, BOARD);
check('13. resolveHeal with healsLeft 0', `${r13.ok},${r13.reason}`, 'false,no_heals_left');

const r14 = resolveHeal(D, 5, 4, BOARD);
check('14. resolveHeal first step on grave G', `${r14.ok},${r14.kind},${r14.revive.unitId},${r14.revive.count},${r14.healsLeft}`, 'true,revive_step,G,1,2');

const r15 = resolveHeal({ ...D, revive: { unitId: 'G', count: 1 }, healsLeft: 2 }, 5, 4, BOARD);
check('15. resolveHeal second step revives grave G', `${r15.ok},${r15.kind},${r15.hpAfter},${r15.healsLeft},${r15.revive}`, 'true,revive,100,1,null');

const r16 = resolveHeal({ ...D, revive: { unitId: 'OTHER', count: 1 } }, 5, 4, BOARD);
check('16. resolveHeal on different grave restarts count', `${r16.kind},${r16.revive.count}`, 'revive_step,1');

const r17 = resolveHeal({ ...D, hp: 0 }, 5, 6, BOARD);
check('17. resolveHeal on dead Doctor', `${r17.ok},${r17.reason}`, 'false,dead');

const r18 = resolveHeal(A1, 5, 5, BOARD);
check('18. resolveHeal on Assault (no heal ability)', `${r18.ok},${r18.reason}`, 'false,no_such_ability');

check('19. hasHealTarget true on BOARD', hasHealTarget(D, BOARD), true);

check('20. hasHealTarget false with no healsLeft or no hurt/dead adjacent ally', `${hasHealTarget({ ...D, healsLeft: 0 }, BOARD)},${hasHealTarget(D, [D, S1])}`, 'false,false');

console.log(`Summary: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
