const {
  createUnit, getAttackProfile, getThreatRange,
  getProtectorFor, absorbsAfterDamage, planAttackRedirect, planBlastAbsorption,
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

const P = createUnit('Protector', 'P', 2, 5, 5);
const S = createUnit('Support', 'S', 2, 4, 5);
const T = createUnit('Assault', 'T', 2, 6, 5);
const A = createUnit('Assault', 'A', 1, 0, 0);
const B = createUnit('SuicideBomber', 'B', 1, 1, 1);

const BOARD = [P, S, T, A, B];
const BOARD_K1 = [{ ...P, absorbsLeft: 1 }, S, T, A, B];
const hit = (unitId, owner, enemy) => ({ unitId, owner, enemy, damage: 10, hpBefore: 50, hpAfter: 40 });

check('1. createUnit Protector stats', `${P.hp},${P.atk},${P.range},${P.absorbsLeft},${P.ammo}`, '120,2,2,3,null');
check('2. createUnit Assault absorbsLeft is null', String(A.absorbsLeft), 'null');

const profP = getAttackProfile(P);
check('3. getAttackProfile Protector', `${profP.range},${profP.atk}`, '2,2');
check('4. getThreatRange Protector', getThreatRange(P), 2);

const hps5 = [120, 100, 80, 41, 40, 1, 0].map((hp) => absorbsAfterDamage({ ...P, hp })).join(',');
check('5. absorbsAfterDamage across HP values', hps5, '3,3,2,2,1,1,0');

const a6 = absorbsAfterDamage({ ...P, hp: 120, absorbsLeft: 1 });
const b6 = absorbsAfterDamage(A);
check('6. absorbsAfterDamage never goes up and null for non-Protector', `${a6},${b6}`, '1,null');

const g1 = getProtectorFor(BOARD, 2, null);
const g2 = getProtectorFor(BOARD, 2, 'P');
const g3 = getProtectorFor(BOARD, 1, null);
check('7. getProtectorFor with exceptId and owner', `${String(g1 && g1.id)},${String(g2 && g2.id)},${String(g3 && g3.id)}`, 'P,null,null');

const g8a = getProtectorFor([{ ...P, hp: 0 }, S, T, A, B], 2, null);
const g8b = getProtectorFor([{ ...P, absorbsLeft: 0 }, S, T, A, B], 2, null);
check('8. getProtectorFor ignores dead or zero-absorb Protector', `${String(g8a && g8a.id)},${String(g8b && g8b.id)}`, 'null,null');

const r9 = planAttackRedirect(BOARD, A, S);
check('9. planAttackRedirect with 3 absorbs left', `${r9.redirected},${r9.protectorId},${r9.absorbsAfter},${r9.protectorDies}`, 'true,P,2,false');

const r10 = planAttackRedirect(BOARD_K1, A, S);
check('10. planAttackRedirect with 1 absorb left kills Protector', `${r10.redirected},${r10.protectorId},${r10.absorbsAfter},${r10.protectorDies}`, 'true,P,0,true');

const r11a = planAttackRedirect(BOARD, A, P);
const r11b = planAttackRedirect(BOARD, S, A);
check('11. planAttackRedirect on Protector itself or side with no Protector', `${r11a.redirected},${r11b.redirected}`, 'false,false');

const r12 = planBlastAbsorption(BOARD, B, [hit('S', 2, true), hit('T', 2, true)]);
check('12. planBlastAbsorption absorbs both enemy hits', `${r12.absorbedIds.join('')}|${r12.appliedHits.length}|${r12.protectorAbsorbsAfter}|${r12.protectorDies}`, 'ST|0|1|false');

const r13 = planBlastAbsorption(BOARD, B, [hit('S', 2, true), hit('T', 2, true), hit('P', 2, true)]);
check('13. planBlastAbsorption absorbs teammates but not Protector hit', `${r13.absorbedIds.join('')}|${r13.appliedHits.map((h) => h.unitId).join('')}|${r13.protectorAbsorbsAfter}|${r13.protectorDies}`, 'ST|P|1|false');

const r14 = planBlastAbsorption(BOARD, B, [hit('P', 2, true)]);
check('14. planBlastAbsorption with only Protector hit', `${r14.absorbedIds.length},${r14.appliedHits.length},${r14.protectorId}`, '0,1,null');

const r15 = planBlastAbsorption(BOARD_K1, B, [hit('S', 2, true), hit('T', 2, true)]);
check('15. planBlastAbsorption k=1 needs choice', `${r15.needsChoice},${r15.count},${r15.options.join('')},${r15.protectorId}`, 'true,1,ST,P');

const r16 = planBlastAbsorption(BOARD_K1, B, [hit('S', 2, true), hit('T', 2, true)], ['T']);
check('16. planBlastAbsorption k=1 with valid choice T', `${r16.absorbedIds.join('')}|${r16.appliedHits.map((h) => h.unitId).join('')}|${r16.protectorAbsorbsAfter}|${r16.protectorDies}`, 'T|S|0|true');

const r17 = planBlastAbsorption(BOARD_K1, B, [hit('S', 2, true), hit('T', 2, true)], ['S', 'T']);
check('17. planBlastAbsorption k=1 too many chosen needsChoice', r17.needsChoice, true);

const r18 = planBlastAbsorption(BOARD_K1, B, [hit('S', 2, true), hit('T', 2, true)], ['X']);
check('18. planBlastAbsorption k=1 invalid option needsChoice', r18.needsChoice, true);

const r19 = planBlastAbsorption(BOARD, B, [hit('S', 2, false), hit('T', 2, false)]);
check('19. planBlastAbsorption ignores bomber own team hits', `${r19.protectorId},${r19.appliedHits.length}`, 'null,2');

const r20 = planBlastAbsorption(BOARD_K1, B, [hit('S', 2, true)]);
check('20. planBlastAbsorption k=1 single hit triggers protectorDies', `${r20.absorbedIds.join('')}|${r20.appliedHits.length}|${r20.protectorDies}`, 'S|0|true');

console.log(`Summary: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
