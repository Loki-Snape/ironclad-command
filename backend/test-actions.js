const { createUnit } = require('./config/units');
const { applyMove, applyAttack } = require('./engine/actions');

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

console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed > 0 ? 1 : 0);
