const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const bcrypt = require('bcryptjs');
const { UNIT_TYPES, DEFAULT_SQUAD, validateDeck } = require('../config/units');
const { createSocketToken } = require('../utils/socketToken');
const { createLimiter } = require('../utils/rateLimit');

const loginFailures = createLimiter(10, 5 * 60 * 1000); // per username
const signups = createLimiter(30, 10 * 60 * 1000);      // all users together
const feedbackSends = createLimiter(5, 60 * 60 * 1000); // per user

const SERVER_ERROR = 'Something went wrong. Please try again.';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /signup
router.post('/signup', async (req, res) => {
  try {
    const { username, password } = req.body;
    // validation
    if (!username || typeof username !== 'string' || username.trim() === '') {
      return res.status(400).json({ success: false, error: 'Username must be a non‑empty string' });
    }
    if (username.length > 50) {
      return res.status(400).json({ success: false, error: 'Username must be 50 characters or fewer' });
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters' });
    }
    if (username.includes('@')) {
      return res.status(400).json({ success: false, error: 'Username cannot contain @' });
    }
    // Email is optional here so older clients and test scripts keep working.
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (email && (email.length > 254 || !EMAIL_PATTERN.test(email))) {
      return res.status(400).json({ success: false, error: 'Enter a valid email address' });
    }
    if (!signups.hit('all')) {
      return res.status(429).json({ success: false, error: 'Too many new accounts. Try again in a few minutes.' });
    }
    // check if username exists
    const existing = await pool.query('SELECT id FROM users WHERE username = $1', [username]);
    if (existing.rowCount > 0) {
      return res.status(409).json({ success: false, error: 'Username already taken' });
    }
    if (email) {
      const used = await pool.query('SELECT id FROM users WHERE lower(email) = $1', [email]);
      if (used.rowCount > 0) {
        return res.status(409).json({ success: false, error: 'Email already registered' });
      }
    }
    // hash password
    const saltRounds = 10;
    const password_hash = await bcrypt.hash(password, saltRounds);
    // insert user, returning id and elo_rating (default defined in schema)
    const insertResult = await pool.query(
      'INSERT INTO users (username, password_hash, email) VALUES ($1, $2, $3) RETURNING id, username, elo_rating, wins, losses, draws',
      [username, password_hash, email || null]
    );
    const newUser = insertResult.rows[0];
    req.session.userId = newUser.id;
    req.session.username = newUser.username;
    return res.status(201).json({ success: true, user: newUser });
  } catch (error) {
    // Two signups at the same moment can both pass the checks above.
    if (error.code === '23505') {
      return res.status(409).json({ success: false, error: 'Username or email already taken' });
    }
    console.error('Signup error:', error);
    return res.status(500).json({ success: false, error: SERVER_ERROR });
  }
});

// POST /login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    // The login box accepts a username or an email.
    const login = String(username);
    let userResult = await pool.query('SELECT * FROM users WHERE username = $1', [login]);
    if (userResult.rowCount === 0 && login.includes('@')) {
      userResult = await pool.query('SELECT * FROM users WHERE lower(email) = lower($1)', [login.trim()]);
    }
    // Failures count per account, so switching between username and email gives no extra tries.
    const key = userResult.rowCount > 0 ? 'id:' + userResult.rows[0].id : 'name:' + login.toLowerCase();
    if (loginFailures.blocked(key)) {
      return res.status(429).json({ success: false, error: 'Too many failed logins. Try again in 5 minutes.' });
    }
    if (userResult.rowCount === 0) {
      loginFailures.hit(key);
      return res.status(401).json({ success: false, error: 'Invalid username or password' });
    }
    const user = userResult.rows[0];
    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) {
      loginFailures.hit(key);
      return res.status(401).json({ success: false, error: 'Invalid username or password' });
    }
    // store in session
    loginFailures.reset(key);
    req.session.userId = user.id;
    req.session.username = user.username;
    const responseUser = {
      id: user.id,
      username: user.username,
      elo_rating: user.elo_rating,
      wins: user.wins,
      losses: user.losses,
      draws: user.draws
    };
    return res.status(200).json({ success: true, user: responseUser });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ success: false, error: SERVER_ERROR });
  }
});

// GET /me - check session and return user data
router.get('/me', async (req, res) => {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }
    const result = await pool.query(
      'SELECT id, username, elo_rating, wins, losses, draws FROM users WHERE id = $1',
      [req.session.userId]
    );
    if (result.rowCount === 0) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }
    const user = result.rows[0];
    return res.status(200).json({ success: true, user });
  } catch (error) {
    console.error('Me endpoint error:', error);
    return res.status(500).json({ success: false, error: SERVER_ERROR });
  }
});

// GET /socket-token - short-lived proof of identity for the game socket
router.get('/socket-token', (req, res) => {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ success: false, error: 'Not authenticated' });
  }
  const token = createSocketToken(req.session.userId, req.session.username);
  return res.status(200).json({ success: true, token });
});

// POST /logout - destroy session
router.post('/logout', (req, res) => {
  try {
    req.session.destroy(err => {
      if (err) {
        console.error('Logout error:', err);
        return res.status(500).json({ success: false, error: SERVER_ERROR });
      }
      // Optionally clear cookie (depends on session config)
      res.clearCookie('connect.sid');
      return res.status(200).json({ success: true });
    });
  } catch (error) {
    console.error('Logout exception:', error);
    return res.status(500).json({ success: false, error: SERVER_ERROR });
  }
});

// GET /leaderboard
router.get('/leaderboard', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, username, elo_rating, wins, losses, draws FROM users ORDER BY elo_rating DESC, id ASC LIMIT 50'
    );
    const leaderboard = result.rows.map((row, idx) => {
      const matches_played = row.wins + row.losses + row.draws;
      const win_percent = matches_played > 0 ? Math.round((row.wins / matches_played) * 100) : 0;
      return {
        rank: idx + 1,
        id: row.id,
        username: row.username,
        elo_rating: row.elo_rating,
        wins: row.wins,
        losses: row.losses,
        draws: row.draws,
        matches_played,
        win_percent
      };
    });
    let me = null;
    if (req.session && req.session.userId) {
      const meResult = await pool.query(
        `SELECT u.id, u.username, u.elo_rating,
           (SELECT COUNT(*) + 1 FROM users o WHERE o.elo_rating > u.elo_rating OR (o.elo_rating = u.elo_rating AND o.id < u.id)) AS rank
         FROM users u WHERE u.id = $1`,
        [req.session.userId]
      );
      if (meResult.rowCount > 0) me = { ...meResult.rows[0], rank: parseInt(meResult.rows[0].rank, 10) };
    }
    return res.status(200).json({ success: true, leaderboard, me });
  } catch (error) {
    console.error('Leaderboard error:', error);
    return res.status(500).json({ success: false, error: SERVER_ERROR });
  }
});

// GET /profile/:userId
router.get('/profile/:userId', async (req, res) => {
  try {
    const userId = req.params.userId;
    const userResult = await pool.query(
      'SELECT id, username, elo_rating, wins, losses, draws FROM users WHERE id = $1',
      [userId]
    );
    if (userResult.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }
    const user = userResult.rows[0];
    const matches_played = user.wins + user.losses + user.draws;
    const win_percent = matches_played > 0 ? Math.round((user.wins / matches_played) * 100) : 0;
    const loss_percent = matches_played > 0 ? Math.round((user.losses / matches_played) * 100) : 0;
    const draw_percent = matches_played > 0 ? Math.round((user.draws / matches_played) * 100) : 0;
    const rankResult = await pool.query(
      'SELECT COUNT(*) + 1 as rank FROM users WHERE elo_rating > $1',
      [user.elo_rating]
    );
    const rank = parseInt(rankResult.rows[0].rank, 10);
    const historyResult = await pool.query(
      'SELECT winner_id FROM match_history WHERE player1_id = $1 OR player2_id = $1 ORDER BY played_at DESC LIMIT 50',
      [userId]
    );
    let current_streak = 0;
    // A draw has winner_id NULL, so it is not equal to userId and breaks the win streak.
    for (const row of historyResult.rows) {
      if (row.winner_id === parseInt(userId, 10)) {
        current_streak++;
      } else {
        break;
      }
    }
    const profile = {
      id: user.id,
      username: user.username,
      elo_rating: user.elo_rating,
      wins: user.wins,
      losses: user.losses,
      draws: user.draws,
      matches_played,
      win_percent,
      loss_percent,
      draw_percent,
      rank,
      current_streak
    };
    return res.status(200).json({ success: true, profile });
  } catch (error) {
    console.error('Profile error:', error);
    return res.status(500).json({ success: false, error: SERVER_ERROR });
  }
});

// GET /profile/:userId/history - last 10 matches, newest first
router.get('/profile/:userId/history', async (req, res) => {
  try {
    const userId = Number(req.params.userId);
    if (!Number.isInteger(userId) || userId < 1 || userId > 2147483647) {
      return res.status(400).json({ success: false, error: 'Invalid user id' });
    }
    const result = await pool.query(
      `SELECT m.id, m.winner_id, o.username AS opponent,
         EXISTS (SELECT 1 FROM match_replays r WHERE r.match_id = m.id) AS has_replay,
         m.played_at AT TIME ZONE current_setting('TimeZone') AS played_at,
         CASE WHEN m.player1_id = $1 THEN m.p1_elo_before ELSE m.p2_elo_before END AS elo_before,
         CASE WHEN m.player1_id = $1 THEN m.p1_elo_change ELSE m.p2_elo_change END AS elo_change
       FROM match_history m
       LEFT JOIN users o ON o.id = CASE WHEN m.player1_id = $1 THEN m.player2_id ELSE m.player1_id END
       WHERE m.player1_id = $1 OR m.player2_id = $1
       ORDER BY m.played_at DESC, m.id DESC
       LIMIT 10`,
      [userId]
    );
    const matches = result.rows.map((row) => {
      let outcome = 'loss';
      if (row.winner_id === userId) outcome = 'win';
      else if (row.winner_id === null) outcome = row.opponent === null ? 'unknown' : 'draw';
      return {
        id: row.id,
        playedAt: row.played_at,
        opponent: row.opponent,
        result: outcome,
        eloChange: row.elo_change,
        eloAfter: row.elo_before + row.elo_change,
        hasReplay: row.has_replay
      };
    });
    return res.status(200).json({ success: true, matches });
  } catch (error) {
    console.error('Match history error:', error);
    return res.status(500).json({ success: false, error: 'Could not load match history' });
  }
});

// GET /replay/:matchId - a recorded match, for logged-in players
router.get('/replay/:matchId', async (req, res) => {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }
    const matchId = Number(req.params.matchId);
    if (!Number.isInteger(matchId) || matchId < 1 || matchId > 2147483647) {
      return res.status(400).json({ success: false, error: 'Invalid match id' });
    }
    const result = await pool.query('SELECT data FROM match_replays WHERE match_id = $1', [matchId]);
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'No replay for this match' });
    }
    return res.status(200).json({ success: true, replay: result.rows[0].data });
  } catch (error) {
    console.error('Replay error:', error);
    return res.status(500).json({ success: false, error: 'Could not load the replay' });
  }
});

// GET /deck - the logged-in user's saved deck, or the default squad
router.get('/deck', async (req, res) => {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }
    const result = await pool.query(
      'SELECT slot1, slot2, slot3 FROM user_decks WHERE user_id = $1',
      [req.session.userId]
    );
    const row = result.rows[0];
    const saved = row ? [row.slot1, row.slot2, row.slot3] : null;
    const usable = saved !== null && validateDeck(saved).ok;
    return res.status(200).json({
      success: true,
      deck: usable ? saved : DEFAULT_SQUAD,
      isDefault: !usable,
      available: Object.keys(UNIT_TYPES)
    });
  } catch (error) {
    console.error('Get deck error:', error);
    return res.status(500).json({ success: false, error: 'Could not load deck' });
  }
});

// PUT /deck - save the logged-in user's deck
router.put('/deck', async (req, res) => {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }
    const { deck } = req.body || {};
    const check = validateDeck(deck);
    if (!check.ok) {
      return res.status(400).json({ success: false, error: check.reason });
    }
    await pool.query(
      `INSERT INTO user_decks (user_id, slot1, slot2, slot3) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO UPDATE SET slot1 = EXCLUDED.slot1, slot2 = EXCLUDED.slot2, slot3 = EXCLUDED.slot3`,
      [req.session.userId, deck[0], deck[1], deck[2]]
    );
    return res.status(200).json({ success: true, deck });
  } catch (error) {
    console.error('Save deck error:', error);
    return res.status(500).json({ success: false, error: 'Could not save deck' });
  }
});

// POST /feedback - bug reports and feedback from logged-in users
router.post('/feedback', async (req, res) => {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }
    const { type, message } = req.body || {};
    if (type !== 'bug' && type !== 'feedback') {
      return res.status(400).json({ success: false, error: 'Choose bug or feedback' });
    }
    const text = typeof message === 'string' ? message.trim() : '';
    if (text.length < 10 || text.length > 2000) {
      return res.status(400).json({ success: false, error: 'Message must be 10 to 2000 characters' });
    }
    if (!feedbackSends.hit(String(req.session.userId))) {
      return res.status(429).json({ success: false, error: 'Too many messages. Try again in an hour.' });
    }
    await pool.query(
      'INSERT INTO feedback (user_id, type, message) VALUES ($1, $2, $3)',
      [req.session.userId, type, text]
    );
    return res.status(201).json({ success: true });
  } catch (error) {
    console.error('Feedback error:', error);
    return res.status(500).json({ success: false, error: 'Could not send your message' });
  }
});

module.exports = router;
