const { createUnit, planBlastAbsorption } = require('./config/units');
const { applyMove, applyAttack, applyHeal, applyEndTurn, applyDetonate, finishDetonation } = require('./engine/actions');

let passed = 0;
let failed = 0;
function check(label, ok) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (ok) passed++; else failed++;
}
const makeGame = (units) => ({ players: { p1: { userId: 1 }, p2: { userId: 2 } }, turn: 1, actionPoints: 3, actionsThisTurn: 0, damageThisTurn: false, gridSize: 11, units });
const unit = (type, id, owner, x, y) => createUnit(type, id, owner, x, y);

let g = makeGame([unit('Assault', 'a', 1, 0, 0), unit('Assault', 'b', 2, 9, 9)]);
let r = applyMove(g, 1, { unitId: 'a', targetX: 0, targetY: 1 });
check('1. Move works and costs 1 AP', !!r && g.actionPoints === 2 && r.logs[0].type === 'move');
check('2. Wrong player is rejected', applyMove(g, 2, { unitId: 'b', targetX: 9, targetY: 8 }) === null);

g = makeGame([unit('Assault', 'a', 1, 0, 0), unit('Sniper', 'b', 2, 0, 1)]);
g.units[1].hp = 30;
r = applyAttack(g, 1, { attackerId: 'a', targetId: 'b' });
check('3. A killing blow reports the winner', !!r && r.winnerId === 1 && r.loserId === 2 && r.logs.map(l => l.type).join() === 'attack,destroyed');

g = makeGame([unit('Assault', 'a', 1, 0, 0), unit('Sniper', 'b', 2, 0, 1)]);
r = applyAttack(g, 1, { attackerId: 'a', targetId: 'b' });
check('4. A normal hit has no winner', !!r && r.winnerId === undefined && g.units[1].hp === 25);

g = makeGame([unit('Assault', 'a', 1, 0, 0), unit('Sniper', 'b', 2, 0, 1), unit('Protector', 'p', 2, 9, 9)]);
r = applyAttack(g, 1, { attackerId: 'a', targetId: 'b' });
check('5. A Protector absorbs the hit', !!r && r.logs[0].type === 'absorb' && g.units[1].hp === 60);

g = makeGame([unit('Doctor', 'd', 1, 0, 0), unit('Assault', 'a', 1, 0, 1), unit('Assault', 'b', 2, 9, 9)]);
g.idleTurns = 0;
g.turnsSinceDamage = 0;
g.units[1].hp = 40;
r = applyHeal(g, 1, { unitId: 'd', target: { x: 0, y: 1 } });
check('6. Heal restores 50 HP and costs 2 AP', !!r && !r.error && g.units[1].hp === 90 && g.actionPoints === 1 && r.logs[0].type === 'heal');
r = applyHeal(g, 1, { unitId: 'd', target: { x: 0, y: 1 } });
check('7. A second heal is rejected for AP', !!r && r.error === 'not_enough_ap');
check('8. End turn passes the turn and updates counters', applyEndTurn(g, 1) === true && g.turn === 2 && g.actionPoints === 3 && g.idleTurns === 0 && g.turnsSinceDamage === 1);
check('9. End turn out of turn is ignored', applyEndTurn(g, 1) === false && g.turn === 2);

const boom = { unitId: 's', target: { x: 5, y: 5 } };
g = makeGame([unit('SuicideBomber', 's', 1, 5, 5), unit('Assault', 'a', 1, 0, 0), unit('Assault', 'b', 2, 5, 6)]);
r = applyDetonate(g, 1, boom);
check('10. A blast can win the match', !!r && r.winnerId === 1 && g.units[0].hp === 0 && g.units[2].hp === 0 && g.actionPoints === 0);

g = makeGame([unit('SuicideBomber', 's', 1, 5, 5), unit('Assault', 'b', 2, 5, 6)]);
r = applyDetonate(g, 1, boom);
check('11. Wiping both squads is a draw', !!r && r.draw === 'mutual_destruction' && r.winnerId === undefined);

g = makeGame([unit('SuicideBomber', 's', 1, 5, 5), unit('Assault', 'x', 1, 0, 0), unit('Support', 'c', 2, 4, 5), unit('Assault', 'd', 2, 6, 5), unit('Protector', 'p', 2, 9, 9)]);
g.units[4].absorbsLeft = 1;
r = applyDetonate(g, 1, boom);
check('12. A choice is needed and nothing changes yet', !!r && !!r.needsChoice && g.units[0].hp === 50 && g.actionPoints === 3);

const pending = r.needsChoice;
const plan = planBlastAbsorption(g.units, pending.unit, pending.result.hits, ['d']);
r = finishDetonation(g, pending.unit, pending.result, plan, pending.cost);
check('13. The chosen unit is shielded', g.units[3].hp === 100 && g.units[2].hp === 0 && g.units[4].hp === 0 && r.winnerId === undefined);

for (const [n, targetX, targetY] of [[14, '1', 0], [15, 0.5, 0.5]]) {
  g = makeGame([unit('Support', 'a', 1, 0, 0), unit('Sniper', 'b', 2, 1, 0)]);
  r = applyMove(g, 1, { unitId: 'a', targetX, targetY });
  check(n + '. A move to a non-integer tile is rejected', r === null && g.units[0].x === 0 && g.units[0].y === 0 && g.actionPoints === 3);
}

console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed > 0 ? 1 : 0);
