const fs = require('fs');
const { debugEventsEnabled, registerDebugEvents } = require('./sockets/debugEvents');

let passed = 0;
let failed = 0;
function check(label, ok) {
  console.log((ok ? 'PASS: ' : 'FAIL: ') + label);
  if (ok) passed++; else failed++;
}

check('1. On locally with the flag', debugEventsEnabled({ ENABLE_DEBUG_DRAW: 'true', NODE_ENV: 'development' }) === true);
check('2. Off in production even with the flag', debugEventsEnabled({ ENABLE_DEBUG_DRAW: 'true', NODE_ENV: 'production' }) === false);
check('3. Off without the flag', debugEventsEnabled({ NODE_ENV: 'development' }) === false);

const names = [];
registerDebugEvents({ on: (name) => names.push(name) }, {});
check('4. Registers exactly the two debug events', names.join() === 'DEBUG_FORCE_DRAW,DEBUG_SET_UNITS');

const source = fs.readFileSync(__dirname + '/sockets/gameSocket.js', 'utf8');
check('5. gameSocket.js has no debug handlers of its own', !source.includes("socket.on('DEBUG_"));

console.log('Summary: ' + passed + ' passed, ' + failed + ' failed');
process.exitCode = failed > 0 ? 1 : 0;
