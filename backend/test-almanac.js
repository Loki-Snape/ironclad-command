const path = require('path');
const { pathToFileURL } = require('url');
const { UNIT_TYPES } = require('./config/units');

let passed = 0;
let failed = 0;
function check(label, ok) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (ok) passed++; else failed++;
}

(async () => {
  const file = path.join(__dirname, '../client/src/config/almanac.js');
  const { ALMANAC } = await import(pathToFileURL(file).href);
  check('1. Same units as the server', ALMANAC.map((u) => u.type).sort().join() === Object.keys(UNIT_TYPES).sort().join());
  check('2. HP, attack and range match', ALMANAC.every((u) => {
    const s = UNIT_TYPES[u.type];
    return s && s.hp === u.hp && s.atk === u.atk && s.range === u.range;
  }));
  const sniper = ALMANAC.find((u) => u.type === 'Sniper');
  const doctor = ALMANAC.find((u) => u.type === 'Doctor');
  check('3. Sniper shots and Doctor attacks match',
    sniper.shots === UNIT_TYPES.Sniper.ammo && sniper.emptyAtk === UNIT_TYPES.Sniper.emptyAmmo.atk &&
    doctor.schedule.join() === UNIT_TYPES.Doctor.attackSchedule.join());
  console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
  process.exitCode = failed > 0 ? 1 : 0;
})();
