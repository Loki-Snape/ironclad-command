const { io } = require('socket.io-client');
const URL = 'http://localhost:5000';

const id1 = Number(process.argv[2]);
const id2 = Number(process.argv[3]);
if (!process.argv[2] || !process.argv[3] || Number.isNaN(id1) || Number.isNaN(id2)) {
  console.log('Usage: node test-draw.js <id1> <id2>');
  process.exit(1);
}

const A = { userId: id1, username: 'testA' };
const B = { userId: id2, username: 'testB' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const connected = (s) => new Promise((r) => s.on('connect', r));

setTimeout(() => {
  console.log('!! Timed out. Is the backend running with ENABLE_DEBUG_DRAW=true and are both ids real users?');
  process.exit(1);
}, 20000);

(async () => {
  const a = io(URL);
  const b = io(URL);

  a.on('GAME_DRAW', (data) => console.log('GAME_DRAW received by A:', data));
  b.on('GAME_DRAW', (data) => console.log('GAME_DRAW received by B:', data));
  a.on('GAME_OVER', (data) => console.log('!! GAME_OVER received (should NOT happen)', data));
  b.on('GAME_OVER', (data) => console.log('!! GAME_OVER received (should NOT happen)', data));

  await Promise.all([connected(a), connected(b)]);

  let roomId;
  const tossStart = new Promise((r) => a.once('TOSS_START', (d) => { roomId = d.roomId; r(); }));
  a.emit('FIND_MATCH', A);
  b.emit('FIND_MATCH', B);
  await tossStart;

  const started = new Promise((r) => a.once('GAME_STARTED', r));
  a.emit('SUBMIT_GUESS', { roomId, guess: 10 });
  b.emit('SUBMIT_GUESS', { roomId, guess: 90 });
  await started;
  console.log('1. game started in', roomId);

  a.emit('DEBUG_FORCE_DRAW', { roomId });

  await wait(3000);
  console.log('2. done. Now check the database in Neon.');
  process.exit(0);
})();
