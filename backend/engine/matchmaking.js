// How far apart two ratings may be. It widens the longer someone waits.
function windowFor(waitedMs) {
  return 200 + 40 * Math.floor(waitedMs / 1000);
}

// The first two queue entries that may play each other, or null. Entries without a rating yet are skipped.
function findPair(queue, now) {
  for (let i = 0; i < queue.length; i++) {
    for (let j = i + 1; j < queue.length; j++) {
      const a = queue[i];
      const b = queue[j];
      if (a.elo === null || b.elo === null || a.userId === b.userId) continue;
      const allowed = Math.max(windowFor(now - a.since), windowFor(now - b.since));
      if (Math.abs(a.elo - b.elo) <= allowed) return [a, b];
    }
  }
  return null;
}

// A bot joins at a random moment between 20 and 25 seconds.
function botDelayMs(random = Math.random) {
  return 20000 + Math.floor(random() * 5001);
}

module.exports = { windowFor, findPair, botDelayMs };
