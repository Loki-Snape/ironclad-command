const crypto = require('crypto');

const sign = (body) => crypto.createHmac('sha256', process.env.SESSION_SECRET).update('socket.' + body).digest('base64url');

function createSocketToken(userId, username, ttlMs = 60000) {
  const body = Buffer.from(JSON.stringify({ userId, username, exp: Date.now() + ttlMs })).toString('base64url');
  return body + '.' + sign(body);
}

// Returns { userId, username }, or null if the token is forged, broken or expired.
function verifySocketToken(token) {
  if (typeof token !== 'string') return null;
  const [body, signature, extra] = token.split('.');
  if (!body || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!(data.exp > Date.now())) return null;
    return { userId: data.userId, username: data.username };
  } catch {
    return null;
  }
}

module.exports = { createSocketToken, verifySocketToken };
