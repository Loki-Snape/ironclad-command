CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  elo_rating INT DEFAULT 1200 CHECK (elo_rating >= 0),
  wins INT DEFAULT 0,
  losses INT DEFAULT 0,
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
