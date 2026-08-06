const { calculateElo } = require('./elo');

const result = calculateElo(1200, 1200, 1);
console.log('ELO calculation result:', result);
