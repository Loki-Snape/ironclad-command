const { buildBotHistory } = require('./utils/botHistory');

const { bots, matches, complete } = buildBotHistory();
let passed = 0;
let failed = 0;
function check(label, ok) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (ok) passed++; else failed++;
}

const elo = (name) => bots.find((b) => b.name === name).elo;
check('1. 24 bots with unique names', bots.length === 24 && new Set(bots.map((b) => b.name)).size === 24);
check('2. Every bot ends within 25 of its target', complete && bots.every((b) => Math.abs(b.elo - b.target) <= 25));
check('3. Jai, then Stick_Man_Vaibhav, then Loki-Snape are the top 3',
  [...bots].sort((a, b) => b.elo - a.elo).slice(0, 3).map((b) => b.name).join() === 'Jai,Stick_Man_Vaibhav,Loki-Snape');
check('4. Jai is above 1800', elo('Jai') > 1800);
check('5. Every bot has wins and losses', bots.every((b) => b.wins > 0 && b.losses > 0));
check('6. Each rating follows from the match list', bots.every((b) => 1200 + matches.reduce((sum, m) =>
  sum + (m.a === b.name ? m.changeA : 0) + (m.b === b.name ? m.changeB : 0), 0) === b.elo));
console.log(matches.length + ' matches');
console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
process.exitCode = failed > 0 ? 1 : 0;
