const { createUnit, planBlastAbsorption, UNIT_TYPES } = require('./config/units');
const { applyMove, applyAttack, applyHeal, applyDetonate, finishDetonation, applyEndTurn } = require('./engine/actions');
const { chooseAction, chooseAbsorb, wantsDraw } = require('./engine/botAI');
const { PROFILES, profileFor } = require('./engine/botProfiles');
const { BOTS } = require('./utils/botHistory');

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
const jai = profileFor('Jai');
let slowest = 0;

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

// One whole match. Returns the winner (1 or 2), 'draw', or 'illegal'.
function play(first, second, deck1, deck2) {
  const game = makeGame([
    ...deck1.map((t, i) => unit(t, 'a' + i, 1, [0, 5, 10][i], 0)),
    ...deck2.map((t, i) => unit(t, 'b' + i, 2, [10, 5, 0][i], 10)),
  ]);
  for (let turns = 0; turns < 150;) {
    const me = game.turn;
    const started = Date.now();
    const action = chooseAction(game, me, me === 1 ? first : second, random);
    slowest = Math.max(slowest, Date.now() - started);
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

// 20 matches, each pair of decks played once from each side.
function series(name, other) {
  const tally = { wins: 0, losses: 0, illegal: 0 };
  for (let i = 0; i < 10; i++) {
    const d = deck();
    const e = deck();
    for (const swapped of [false, true]) {
      const result = swapped ? play(profileFor(other), profileFor(name), d, e) : play(profileFor(name), profileFor(other), d, e);
      if (result === 'illegal') tally.illegal++;
      else if (result !== 'draw') tally[(result === 1) !== swapped ? 'wins' : 'losses']++;
    }
  }
  console.log('   ' + name + ' vs ' + other + ': ' + tally.wins + ' wins, ' + tally.losses + ' losses');
  return tally;
}

check('1. Every bot and Tuk-Tuk has its own profile', BOTS.every(([name]) => PROFILES[name]) && !!PROFILES['Tuk-Tuk']);
const mistakes = BOTS.map(([name]) => profileFor(name).mistake);
check('2. Mistakes grow down the ladder, Jai makes none', mistakes[0] === 0 && mistakes.every((m, i) => i === 0 || m > mistakes[i - 1]));

let g = makeGame([unit('Assault', 'a', 1, 5, 5), unit('Sniper', 'b', 2, 5, 6)]);
g.units[1].hp = 30;
const before = JSON.stringify(g);
const action = chooseAction(g, 1, jai, random);
check('3. Jai takes a killing blow', action.kind === 'attack' && action.args.targetId === 'b');
check('4. Thinking does not change the real game', JSON.stringify(g) === before);

g = makeGame([unit('Doctor', 'd', 1, 0, 0), unit('Assault', 'a', 1, 0, 1), unit('Assault', 'b', 2, 9, 9)]);
g.units[1].hp = 20;
check('5. Jai heals a badly hurt ally', chooseAction(g, 1, jai, random).kind === 'heal');

g = makeGame([unit('SuicideBomber', 's', 1, 5, 5), unit('Assault', 'x', 1, 0, 0), unit('Assault', 'b', 2, 5, 6), unit('Sniper', 'c', 2, 4, 5)]);
check('6. Jai detonates when the blast wins', chooseAction(g, 1, jai, random).kind === 'detonate');

g = makeGame([unit('SuicideBomber', 's', 1, 5, 5), unit('Assault', 'x', 1, 5, 4), unit('Assault', 'b', 2, 10, 10)]);
const wasted = (name) => {
  let count = 0;
  for (let i = 0; i < 100; i++) if (chooseAction(g, 1, profileFor(name), random).kind === 'detonate') count++;
  return count;
};
check('7. Only the weakest tiers ever waste a detonation',
  wasted('FirstTimer') > 0 && wasted('oops_wrongtile') > 0 && wasted('NoobSlayer21') === 0 && wasted('Harsh_07') === 0);

const easy = series('Jai', 'FirstTimer');
check('8. Jai beats FirstTimer at least 15 times in 20', easy.wins >= 15);
const middle = series('Jai', 'IronVeer');
check('9. Jai wins more than he loses against IronVeer', middle.wins > middle.losses);
check('10. No illegal action in any match', easy.illegal + middle.illegal === 0);
check('11. Every decision takes under 1.5 seconds (slowest ' + slowest + ' ms)', slowest < 1500);

const squad = (owner) => ['Assault', 'Sniper', 'Support'].map((t, i) => unit(t, owner + '_' + i, owner, i, owner === 1 ? 0 : 10));
g = makeGame([...squad(1), ...squad(2)]);
check('12. A bot declines a draw in an even, fresh match', wantsDraw(g, 1) === false);
g.units[0].hp = 0;
check('13. A bot accepts when a unit behind, not when a unit ahead', wantsDraw(g, 1) === true && wantsDraw(g, 2) === false);
g = makeGame([...squad(1), ...squad(2)]);
g.turnsSinceDamage = 12;
check('14. A bot accepts in a stuck even match', wantsDraw(g, 1) === true);
g.units[3].hp = 50;
check('15. A bot that is ahead declines even when stuck', wantsDraw(g, 1) === false);

const ladder = [['Nalla Nikama', 'Rotu Baba'], ['Chammu Chacha', 'Nalla Nikama'], ['Tuk-Tuk', 'Chammu Chacha']];
ladder.forEach(([strong, weak], i) => {
  const t = series(strong, weak);
  check((16 + i) + '. ' + strong + ' beats ' + weak + ' more than it loses', t.wins > t.losses && t.illegal === 0);
});

const { counterDeck } = require('./engine/counterDecks');
const boss = { wins: 0, losses: 0, illegal: 0 };
for (let i = 0; i < types.length; i++) {
  for (let j = i + 1; j < types.length; j++) {
    for (let k = j + 1; k < types.length; k++) {
      const mine = [types[i], types[j], types[k]];
      for (const tukFirst of [true, false]) {
        const result = tukFirst
          ? play(profileFor('Tuk-Tuk'), jai, counterDeck(mine), mine)
          : play(jai, profileFor('Tuk-Tuk'), mine, counterDeck(mine));
        if (result === 'illegal') boss.illegal++;
        else if (result !== 'draw') boss[(result === 1) === tukFirst ? 'wins' : 'losses']++;
      }
    }
  }
}
console.log('   Tuk-Tuk vs Jai, all 20 decks: ' + boss.wins + ' wins, ' + boss.losses + ' losses');
check('19. Tuk-Tuk with a counter deck wins over twice as often as it loses to Jai',
  boss.wins > boss.losses * 2 && boss.illegal === 0);
check('20. Every decision still takes under 1.5 seconds (slowest ' + slowest + ' ms)', slowest < 1500);

console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
process.exitCode = failed > 0 ? 1 : 0;
