const { calculateElo } = require('./elo');

console.log('1200 vs 1200 (win):', calculateElo(1200, 1200, 1));
console.log('1200 vs 1200 (draw):', calculateElo(1200, 1200, 0.5));
console.log('1400 vs 1200 (draw):', calculateElo(1400, 1200, 0.5));
console.log('1200 vs 1400 (draw):', calculateElo(1200, 1400, 0.5));

try {
  calculateElo(1200, 1200, 0.7);
} catch (err) {
  console.log('Rejected as expected:', err.message);
}
