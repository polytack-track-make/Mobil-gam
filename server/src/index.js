/**
 * Blitz Arena — Game Server
 *
 * Handles:
 *  - REST API  (auth, profiles, skin purchases)
 *  - Socket.io (real-time matchmaking + game state sync)
 *  - Room management (GameRoom instances)
 */

const express   = require('express');
const http      = require('http');
const { Server } = require('socket.io');
const cors      = require('cors');
const path      = require('path');
const GAME      = require('../../shared/constants');
const GameRoom  = require('./game/GameRoom');
const authRouter    = require('./routes/auth');
const profileRouter = require('./routes/profile');
const storeRouter   = require('./routes/store');

// ── App setup ─────────────────────────────────────────────────────────────────

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, {
  cors: {
    origin:      process.env.CLIENT_URL || 'http://localhost:8080',
    methods:     ['GET', 'POST'],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
  pingInterval: 5000,
  pingTimeout:  10000,
});

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:8080', credentials: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, '../../client/dist')));

// ── Routes ────────────────────────────────────────────────────────────────────

app.use('/api/auth',    authRouter);
app.use('/api/profile', profileRouter);
app.use('/api/store',   storeRouter);

app.get('/health', (_req, res) => res.json({ ok: true, ts: Date.now() }));

// Serve client for any unknown route (SPA fallback)
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, '../../client/dist/index.html'));
});

// ── Matchmaking queue ─────────────────────────────────────────────────────────

/** @type {Map<string, { socket, playerId, playerName, skinId, queuedAt }>} */
const queue   = new Map();
/** @type {Map<string, GameRoom>} */
const rooms   = new Map();

const MIN_PLAYERS     = GAME.MATCH.MIN_PLAYERS;
const MAX_PLAYERS     = GAME.MATCH.MAX_PLAYERS;
const QUEUE_WAIT_MS   = 8000;  // after this, fill with bots

function tryFormMatch() {
  if (queue.size < MIN_PLAYERS) return;

  // Take up to MAX_PLAYERS from the front of the queue
  const players = [...queue.values()].slice(0, MAX_PLAYERS);
  const room    = new GameRoom(io, players);
  rooms.set(room.id, room);

  players.forEach(p => {
    queue.delete(p.socket.id);
    p.socket.join(room.id);
    p.socket.emit(GAME.EVENTS.MATCH_FOUND, { roomId: room.id });
  });

  room.start();

  // Clean up room when game ends
  room.on('ended', () => rooms.delete(room.id));
}

// ── Socket.io connections ─────────────────────────────────────────────────────

io.on('connection', (socket) => {
  console.log(`[Socket] Connected: ${socket.id}`);

  // ── Auth ──────────────────────────────────────────────────────────────────
  socket.on(GAME.EVENTS.AUTH, ({ playerId, playerName, skinId, token }) => {
    // In production, validate JWT token here.
    // For now accept any connection with a name.
    const name = (playerName || 'Player').slice(0, 16);
    socket.playerId   = playerId || socket.id;
    socket.playerName = name;
    socket.skinId     = skinId || 'default';
    socket.emit(GAME.EVENTS.AUTH_OK, { playerId: socket.playerId });
    console.log(`[Auth] Player "${name}" authenticated`);
  });

  // ── Matchmaking ───────────────────────────────────────────────────────────
  socket.on(GAME.EVENTS.JOIN_QUEUE, ({ playerName, skinId }) => {
    if (queue.has(socket.id)) return; // already queued

    const entry = {
      socket,
      playerId:   socket.playerId || socket.id,
      playerName: (playerName || socket.playerName || 'Player').slice(0, 16),
      skinId:     skinId || socket.skinId || 'default',
      queuedAt:   Date.now(),
    };
    queue.set(socket.id, entry);

    // Notify queue position
    socket.emit(GAME.EVENTS.QUEUE_UPDATE, { position: queue.size, waiting: queue.size });
    io.emit(GAME.EVENTS.QUEUE_UPDATE, { waiting: queue.size });

    console.log(`[Queue] "${entry.playerName}" joined (${queue.size} waiting)`);

    // Try to form a match immediately
    tryFormMatch();

    // If still in queue after QUEUE_WAIT_MS, force-start with bots
    setTimeout(() => {
      if (queue.has(socket.id)) {
        // Pull this player alone and add bots
        const single = [queue.get(socket.id)];
        const room   = new GameRoom(io, single, GAME.MATCH.BOT_FILL_COUNT);
        rooms.set(room.id, room);

        queue.delete(socket.id);
        socket.join(room.id);
        socket.emit(GAME.EVENTS.MATCH_FOUND, { roomId: room.id });

        room.start();
        room.on('ended', () => rooms.delete(room.id));
      }
    }, QUEUE_WAIT_MS);
  });

  socket.on(GAME.EVENTS.QUEUE_UPDATE, () => {
    // Client can request queue status update
    socket.emit(GAME.EVENTS.QUEUE_UPDATE, { waiting: queue.size });
  });

  // ── In-game input ─────────────────────────────────────────────────────────
  socket.on(GAME.EVENTS.PLAYER_INPUT, (input) => {
    // Find the room this player is in
    const room = [...rooms.values()].find(r => r.hasPlayer(socket.id));
    if (room) room.handleInput(socket.id, input);
  });

  // ── Disconnect ────────────────────────────────────────────────────────────
  socket.on('disconnect', (reason) => {
    console.log(`[Socket] Disconnected: ${socket.id} (${reason})`);

    // Remove from queue
    if (queue.has(socket.id)) {
      queue.delete(socket.id);
      io.emit(GAME.EVENTS.QUEUE_UPDATE, { waiting: queue.size });
    }

    // Notify game room
    const room = [...rooms.values()].find(r => r.hasPlayer(socket.id));
    if (room) room.handleDisconnect(socket.id);
  });
});

// ── Start server ──────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`\n🎮 Blitz Arena Server running on http://localhost:${PORT}`);
  console.log(`   Mode: ${process.env.NODE_ENV || 'development'}`);
  console.log(`   Max players per room: ${MAX_PLAYERS}`);
  console.log(`   Queue wait before bots: ${QUEUE_WAIT_MS / 1000}s\n`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('[Server] Shutting down gracefully...');
  server.close(() => process.exit(0));
});
