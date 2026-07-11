const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const bcrypt = require('bcryptjs');

// POST /signup
router.post('/signup', async (req, res) => {
  try {
    const { username, password } = req.body;
    // validation
    if (!username || typeof username !== 'string' || username.trim() === '') {
      return res.status(400).json({ success: false, error: 'Username must be a non‑empty string' });
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters' });
    }
    // check if username exists
    const existing = await pool.query('SELECT id FROM users WHERE username = $1', [username]);
    if (existing.rowCount > 0) {
      return res.status(409).json({ success: false, error: 'Username already taken' });
    }
    // hash password
    const saltRounds = 10;
    const password_hash = await bcrypt.hash(password, saltRounds);
    // insert user, returning id and elo_rating (default defined in schema)
    const insertResult = await pool.query(
      'INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id, username, elo_rating',
      [username, password_hash]
    );
    const newUser = insertResult.rows[0];
    return res.status(201).json({ success: true, user: newUser });
  } catch (error) {
    console.error('Signup error:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const userResult = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
    if (userResult.rowCount === 0) {
      return res.status(401).json({ success: false, error: 'Invalid username or password' });
    }
    const user = userResult.rows[0];
    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) {
      return res.status(401).json({ success: false, error: 'Invalid username or password' });
    }
    // store in session
    req.session.userId = user.id;
    req.session.username = user.username;
    const responseUser = {
      id: user.id,
      username: user.username,
      elo_rating: user.elo_rating,
      wins: user.wins,
      losses: user.losses
    };
    return res.status(200).json({ success: true, user: responseUser });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// GET /me - check session and return user data
router.get('/me', async (req, res) => {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }
    const result = await pool.query(
      'SELECT id, username, elo_rating, wins, losses FROM users WHERE id = $1',
      [req.session.userId]
    );
    if (result.rowCount === 0) {
      return res.status(401).json({ success: false, error: 'Not authenticated' });
    }
    const user = result.rows[0];
    return res.status(200).json({ success: true, user });
  } catch (error) {
    console.error('Me endpoint error:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// POST /logout - destroy session
router.post('/logout', (req, res) => {
  try {
    req.session.destroy(err => {
      if (err) {
        console.error('Logout error:', err);
        return res.status(500).json({ success: false, error: err.message });
      }
      // Optionally clear cookie (depends on session config)
      res.clearCookie('connect.sid');
      return res.status(200).json({ success: true });
    });
  } catch (error) {
    console.error('Logout exception:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
