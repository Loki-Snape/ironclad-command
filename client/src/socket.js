import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL;
const API_URL = import.meta.env.VITE_API_URL;

// Runs on every connect and reconnect, so the token is always fresh.
async function auth(done) {
  try {
    const res = await fetch(`${API_URL}/auth/socket-token`, { credentials: 'include' });
    if (res.status === 401) {
      done({});
      return;
    }
    if (!res.ok) throw new Error('token request failed');
    const data = await res.json();
    done({ token: data.token });
  } catch {
    setTimeout(() => auth(done), 2000);
  }
}

export const socket = io(SOCKET_URL, {
  autoConnect: false,
  auth,
});
