require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const pool = require('./config/db');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);
const authRoutes = require('./routes/auth');
const initGameSockets = require('./sockets/gameSocket');
const app = express();
app.set('trust proxy', 1);
const allowedOrigin = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
app.use(cors({ origin: allowedOrigin, credentials: true }));
app.use(express.json());
app.use(session({
  store: new pgSession({
    pool: pool,
    tableName: 'session',
    createTableIfMissing: true,
    pruneSessionInterval: 3600
  }),
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 24 * 60 * 60 * 1000
  }
}));
app.use('/api/auth', authRoutes);
app.get('/', (req, res) => {
  res.json({ message: 'Ironclad Command Backend Running' });
});

app.get('/db-test', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW() as current_time');
    res.json({ success: true, time: result.rows[0].current_time });
  } catch (error) {
    console.error('DB test error:', error);
    res.status(500).json({ success: false, error: 'Database check failed' });
  }
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: allowedOrigin,
    methods: ['GET', 'POST']
  }
});

initGameSockets(io);

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log('Ironclad Command Server running on port ' + PORT);
});
