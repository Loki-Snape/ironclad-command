require('dotenv').config();
const initGameSockets = require('./sockets/gameSocket');
const isDead = initGameSockets.isDeadPosition;

function unit(id, owner, type, x, y, hp) {
  return {
    id,
    owner,
    type,
    hp,
    maxHp: 100,
    x,
    y,
    atk: 35,
    range: type === 'Sniper' || type === 'SuicideBomber' ? 3 : type === 'Support' ? 2 : 1,
  };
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

const players = { p1: { userId: 1 }, p2: { userId: 2 } };

// 1. Trapped Assault
const test1 = {
  players,
  units: [
    unit('a1', 1, 'Assault', 2, 1, 100),
    unit('b1', 2, 'Assault', 4, 0, 100),
    unit('g1', 1, 'Assault', 2, 0, 0),
    unit('g2', 1, 'Assault', 1, 1, 0),
    unit('g3', 1, 'Assault', 3, 1, 0),
    unit('g4', 1, 'Assault', 2, 2, 0),
  ],
};
check('Test 1: Trapped Assault - p1 is dead', isDead(test1, 1), true);
check('Test 1: Trapped Assault - p2 is not dead', isDead(test1, 2), false);

// 2. Same as test 1 but b1 is a Sniper
const test2 = {
  players,
  units: [
    unit('a1', 1, 'Assault', 2, 1, 100),
    unit('b1', 2, 'Sniper', 4, 0, 100),
    unit('g1', 1, 'Assault', 2, 0, 0),
    unit('g2', 1, 'Assault', 1, 1, 0),
    unit('g3', 1, 'Assault', 3, 1, 0),
    unit('g4', 1, 'Assault', 2, 2, 0),
  ],
};
check('Test 2: Trapped Assault vs Sniper - p1 is not dead', isDead(test2, 1), false);

// 3. Same as test 1 but (2,2) has no grave
const test3 = {
  players,
  units: [
    unit('a1', 1, 'Assault', 2, 1, 100),
    unit('b1', 2, 'Assault', 4, 0, 100),
    unit('g1', 1, 'Assault', 2, 0, 0),
    unit('g2', 1, 'Assault', 1, 1, 0),
    unit('g3', 1, 'Assault', 3, 1, 0),
  ],
};
check('Test 3: Open cell (2,2) - p1 is not dead', isDead(test3, 1), false);

// 4. Normal start
const test4 = {
  players,
  units: [
    unit('p1_1', 1, 'Assault', 0, 0, 100),
    unit('p1_2', 1, 'Sniper', 5, 0, 60),
    unit('p1_3', 1, 'Support', 10, 0, 80),
    unit('p2_1', 2, 'Assault', 10, 10, 100),
    unit('p2_2', 2, 'Sniper', 5, 10, 60),
    unit('p2_3', 2, 'Support', 0, 10, 80),
  ],
};
check('Test 4: Normal start - p1 is not dead', isDead(test4, 1), false);
check('Test 4: Normal start - p2 is not dead', isDead(test4, 2), false);

// 5. Both players trapped far apart
const test5 = {
  players,
  units: [
    unit('a1', 1, 'Assault', 0, 0, 100),
    unit('ga1', 1, 'Assault', 1, 0, 0),
    unit('ga2', 1, 'Assault', 0, 1, 0),
    unit('b1', 2, 'Assault', 10, 10, 100),
    unit('gb1', 2, 'Assault', 9, 10, 0),
    unit('gb2', 2, 'Assault', 10, 9, 0),
  ],
};
check('Test 5: Both players trapped far apart - p1 is dead', isDead(test5, 1), true);
check('Test 5: Both players trapped far apart - p2 is dead', isDead(test5, 2), true);

// 6. Trapped Assault vs a Suicide Bomber (range 3): the bomber can reach it, so p1 is not dead
const test6 = {
  players,
  units: [
    unit('a1', 1, 'Assault', 2, 1, 100),
    unit('b1', 2, 'SuicideBomber', 4, 0, 50),
    unit('g1', 1, 'Assault', 2, 0, 0),
    unit('g2', 1, 'Assault', 1, 1, 0),
    unit('g3', 1, 'Assault', 3, 1, 0),
    unit('g4', 1, 'Assault', 2, 2, 0),
  ],
};
check('Test 6: Trapped Assault vs Suicide Bomber - p1 is not dead', isDead(test6, 1), false);

// 7. A trapped Suicide Bomber can still detonate, so p1 is not dead even though no enemy can reach it
const test7 = {
  players,
  units: [
    unit('a1', 1, 'SuicideBomber', 2, 1, 50),
    unit('b1', 2, 'Assault', 4, 0, 100),
    unit('g1', 1, 'Assault', 2, 0, 0),
    unit('g2', 1, 'Assault', 1, 1, 0),
    unit('g3', 1, 'Assault', 3, 1, 0),
    unit('g4', 1, 'Assault', 2, 2, 0),
  ],
};
check('Test 7: Trapped Suicide Bomber can still detonate - p1 is not dead', isDead(test7, 1), false);

// 8. A trapped Doctor with heals left and its allies' graves next to it can still act (revive), so p1 is not dead
const d8 = unit('d1', 1, 'Doctor', 2, 1, 60);
d8.healsLeft = 3;
const test8 = {
  players,
  units: [
    d8,
    unit('b1', 2, 'Assault', 4, 0, 100),
    unit('g1', 1, 'Assault', 2, 0, 0),
    unit('g2', 1, 'Assault', 1, 1, 0),
    unit('g3', 1, 'Assault', 3, 1, 0),
    unit('g4', 1, 'Assault', 2, 2, 0),
  ],
};
check('Test 8: Trapped Doctor with heals left can still revive - p1 is not dead', isDead(test8, 1), false);

// 9. The same Doctor with no heals left and no attacks left has no legal action and nobody can reach it, so p1 is dead
const d9 = unit('d1', 1, 'Doctor', 2, 1, 60);
d9.healsLeft = 0;
const test9 = {
  players,
  units: [
    d9,
    unit('b1', 2, 'Assault', 4, 0, 100),
    unit('g1', 1, 'Assault', 2, 0, 0),
    unit('g2', 1, 'Assault', 1, 1, 0),
    unit('g3', 1, 'Assault', 3, 1, 0),
    unit('g4', 1, 'Assault', 2, 2, 0),
  ],
};
check('Test 9: Trapped Doctor with no heals and no attacks left - p1 is dead', isDead(test9, 1), true);

console.log(`Summary: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
