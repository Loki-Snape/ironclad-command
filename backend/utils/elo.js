function calculateElo(ratingA, ratingB, actualScoreA) {
  if (actualScoreA !== 0 && actualScoreA !== 0.5 && actualScoreA !== 1) {
    throw new Error('actualScoreA must be 0, 0.5 or 1');
  }
  const K = 32;
  const expectedA = 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
  const expectedB = 1 - expectedA;
  const actualScoreB = 1 - actualScoreA;
  const newRatingA = Math.round(ratingA + K * (actualScoreA - expectedA));
  const newRatingB = Math.round(ratingB + K * (actualScoreB - expectedB));
  return {
    newRatingA,
    newRatingB,
    changeA: newRatingA - ratingA,
    changeB: newRatingB - ratingB
  };
}

module.exports = { calculateElo };
