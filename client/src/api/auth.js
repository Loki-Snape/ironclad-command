const API_URL = import.meta.env.VITE_API_URL;

export async function signup(username, email, password) {
  const res = await fetch(`${API_URL}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username, email, password })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Signup failed');
  return data.user;
}

export async function login(username, password) {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username, password })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Login failed');
  return data.user;
}

export async function checkSession() {
  const res = await fetch(`${API_URL}/auth/me`, {
    credentials: 'include'
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.user;
}

export async function logout() {
  await fetch(`${API_URL}/auth/logout`, {
    method: 'POST',
    credentials: 'include'
  });
}

// Fetch leaderboard
export async function getLeaderboard() {
  const res = await fetch(`${API_URL}/auth/leaderboard`, { credentials: 'include' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to load leaderboard');
  return data;
}

// Fetch profile
export async function getProfile(userId) {
  const res = await fetch(`${API_URL}/auth/profile/${userId}`, { credentials: 'include' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to load profile');
  return data.profile;
}

// Fetch the saved deck
export async function getDeck() {
  const res = await fetch(`${API_URL}/auth/deck`, { credentials: 'include' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to load deck');
  return data;
}

// Save the deck (array of 3 unit type names)
export async function saveDeck(deck) {
  const res = await fetch(`${API_URL}/auth/deck`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ deck })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to save deck');
  return data.deck;
}

// Fetch a player's recent matches
export async function getMatchHistory(userId) {
  const res = await fetch(`${API_URL}/auth/profile/${userId}/history`, { credentials: 'include' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to load match history');
  return data.matches;
}

// Send a bug report or feedback
export async function sendFeedback(type, message) {
  const res = await fetch(`${API_URL}/auth/feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ type, message })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not send your message');
}


// Fetch a recorded match
export async function getReplay(matchId) {
  const res = await fetch(`${API_URL}/auth/replay/${matchId}`, { credentials: 'include' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load the replay');
  return data.replay;
}
