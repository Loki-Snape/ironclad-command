// In-memory fixed window: at most `max` hits per key every `windowMs`.
function createLimiter(max, windowMs) {
  const entries = new Map();
  function current(key, now) {
    const entry = entries.get(key);
    if (entry && now < entry.resetAt) return entry;
    entries.delete(key);
    return null;
  }
  return {
    blocked(key, now = Date.now()) {
      const entry = current(key, now);
      return !!entry && entry.count >= max;
    },
    hit(key, now = Date.now()) {
      let entry = current(key, now);
      if (!entry) {
        if (entries.size >= 10000) {
          for (const [k, e] of entries) if (now >= e.resetAt) entries.delete(k);
        }
        entry = { count: 0, resetAt: now + windowMs };
        entries.set(key, entry);
      }
      entry.count += 1;
      return entry.count <= max;
    },
    reset(key) {
      entries.delete(key);
    },
  };
}

module.exports = { createLimiter };
