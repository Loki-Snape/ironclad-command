const { io } = require('socket.io-client');
const URL = 'http://localhost:5000';
const A = { userId: 9001, username: 'botA' };
const B = { userId: 9002, username: 'botB' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const connected = (s) => new Promise((r) => s.on('connect', r));

(async () => {
    const a = io(URL);
    const b = io(URL);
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

    b.on('OPPONENT_DISCONNECTED', (d) => console.log('2. B saw OPPONENT_DISCONNECTED', d));
    b.on('OPPONENT_RECONNECTED', (d) => console.log('4. B saw OPPONENT_RECONNECTED', d));
    b.on('GAME_OVER', (d) => console.log('!! B got GAME_OVER (should NOT happen)', d));

    a.disconnect();
    await wait(1500);

    const a2 = io(URL);
    await connected(a2);
    a2.on('REJOINED', (d) => console.log('3. A REJOINED, room', d.roomId, 'units', d.gameState.units.length, 'opponentDisconnected', d.opponentDisconnected));
    a2.on('REJOIN_FAILED', (d) => console.log('!! REJOIN_FAILED', d));
    a2.emit('REJOIN_GAME', { userId: A.userId });

    await wait(12000);
    console.log('5. no GAME_OVER above means the forfeit timer was cancelled');

    const c = io(URL);
    await connected(c);
    c.on('REJOIN_FAILED', (d) => console.log('6. unknown user gets REJOIN_FAILED', d));
    c.emit('REJOIN_GAME', { userId: 12345 });
    await wait(500);
    process.exit(0);
})();