const { createUnit, planBlastAbsorption, UNIT_TYPES } = require('./config/units');
const { applyMove, applyAttack, applyHeal, applyDetonate, finishDetonation, applyEndTurn } = require('./engine/actions');
const { chooseAction, chooseAbsorb, skillForElo } = require('./engine/botAI');

let passed = 0;
let failed = 0;
function check(label, ok) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (ok) passed++; else failed++;
}

let seed = 5;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const unit = (type, id, owner, x, y) => createUnit(type, id, owner, x, y);
const makeGame = (units, turn = 1) => ({ players: { p1: { userId: 1 }, p2: { userId: 2 } }, turn, actionPoints: 3, actionsThisTurn: 0, damageThisTurn: false, idleTurns: 0, turnsSinceDamage: 0, gridSize: 11, units });

function perform(game, me, action) {
  if (action.kind === 'move') return applyMove(game, me, action.args);
  if (action.kind === 'attack') return applyAttack(game, me, action.args);
  if (action.kind === 'heal') return applyHeal(game, me, action.args);
  let out = applyDetonate(game, me, action.args);
  if (out && out.needsChoice) {
    const n = out.needsChoice;
    const picked = chooseAbsorb(game.units, n.plan.options, n.plan.count);
    out = finishDetonation(game, n.unit, n.result, planBlastAbsorption(game.units, n.unit, n.result.hits, picked), n.cost);
  }
  return out;
}

const types = Object.keys(UNIT_TYPES);
const deck = () => [...types].sort(() => random() - 0.5).slice(0, 3);

// Plays one whole match between two skill levels. Returns the winner (1 or 2), 'draw', or 'illegal'.
function play(skill1, skill2, first) {
  const game = makeGame([
    ...deck().map((t, i) => unit(t, 'a' + i, 1, [0, 5, 10][i], 0)),
    ...deck().map((t, i) => unit(t, 'b' + i, 2, [10, 5, 0][i], 10)),
  ], first);
  for (let turns = 0; turns < 150;) {
    const me = game.turn;
    const action = chooseAction(game, me, me === 1 ? skill1 : skill2, random);
    if (action.kind === 'end') {
      applyEndTurn(game, me);
      turns++;
      if (game.idleTurns >= 4 || game.turnsSinceDamage >= 22) return 'draw';
      continue;
    }
    const out = perform(game, me, action);
    if (!out || out.error) return 'illegal';
    if (out.winnerId !== undefined) return out.winnerId;
    if (out.draw) return 'draw';
  }
  return 'draw';
}

let g = makeGame([unit('Assault', 'a', 1, 5, 5), unit('Sniper', 'b', 2, 5, 6)]);
g.units[1].hp = 30;
const before = JSON.stringify(g);
const action = chooseAction(g, 1, 1, random);
check('1. Takes a killing blow', action.kind === 'attack' && action.args.targetId === 'b');
check('2. Thinking does not change the real game', JSON.stringify(g) === before);

g = makeGame([unit('Doctor', 'd', 1, 0, 0), unit('Assault', 'a', 1, 0, 1), unit('Assault', 'b', 2, 9, 9)]);
g.units[1].hp = 20;
check('3. Heals a badly hurt ally', chooseAction(g, 1, 1, random).kind === 'heal');

g = makeGame([unit('SuicideBomber', 's', 1, 5, 5), unit('Assault', 'x', 1, 0, 0), unit('Assault', 'b', 2, 5, 6), unit('Sniper', 'c', 2, 4, 5)]);
check('4. Detonates when the blast wins', chooseAction(g, 1, 1, random).kind === 'detonate');

check('5. Skill follows ELO', skillForElo(1842) > 0.9 && skillForElo(1200) === 0.5 && skillForElo(624) === 0.15);

const squad = [unit('Assault', 'a', 2, 0, 0), unit('Doctor', 'd', 2, 1, 0)];
squad[0].hp = 10;
check('6. Shields the most valuable unit', chooseAbsorb(squad, ['a', 'd'], 1).join() === 'd');

let results = [];
for (let i = 0; i < 20; i++) results.push(play(1, 1, (i % 2) + 1));
check('7. Twenty full matches with no illegal action', !results.includes('illegal'));

results = [];
for (let i = 0; i < 20; i++) results.push(play(1, 0.15, (i % 2) + 1));
const wins = results.filter((r) => r === 1).length;
check('8. Full skill beats the weakest skill at least 14 times in 20 (won ' + wins + ')', wins >= 14);

console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
process.exitCode = failed > 0 ? 1 : 0;
