CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(254),
  password_hash VARCHAR(255) NOT NULL,
  elo_rating INT DEFAULT 1200 CHECK (elo_rating >= 0),
  wins INT DEFAULT 0,
  losses INT DEFAULT 0,
  draws INT DEFAULT 0,
  is_bot BOOLEAN NOT NULL DEFAULT FALSE,
  bot_home_elo INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE match_history (
  id SERIAL PRIMARY KEY,
  player1_id INT REFERENCES users(id) ON DELETE SET NULL,
  player2_id INT REFERENCES users(id) ON DELETE SET NULL,
  winner_id INT REFERENCES users(id) ON DELETE SET NULL,
  p1_elo_before INT NOT NULL,
  p2_elo_before INT NOT NULL,
  p1_elo_change INT NOT NULL,
  p2_elo_change INT NOT NULL,
  played_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_users_elo ON users(elo_rating DESC);
CREATE UNIQUE INDEX users_email_lower ON users (lower(email));

CREATE TABLE match_replays (
  match_id INT PRIMARY KEY REFERENCES match_history(id) ON DELETE CASCADE,
  data JSONB NOT NULL
);

CREATE TABLE user_decks (
  user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  slot1 VARCHAR(30) NOT NULL DEFAULT 'Assault',
  slot2 VARCHAR(30) NOT NULL DEFAULT 'Sniper',
  slot3 VARCHAR(30) NOT NULL DEFAULT 'Support',
  CHECK (slot1 <> slot2 AND slot1 <> slot3 AND slot2 <> slot3)
);

CREATE TABLE feedback (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(10) NOT NULL CHECK (type IN ('bug', 'feedback')),
  message VARCHAR(2000) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
