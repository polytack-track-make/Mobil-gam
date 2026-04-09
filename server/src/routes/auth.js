/**
 * Auth routes — Register, Login, Token refresh
 * Uses JWT for stateless auth. Passwords are bcrypt-hashed.
 * In Step 5 we'll connect to MongoDB. For now, uses an in-memory store.
 */

const express = require('express');
const jwt     = require('jsonwebtoken');
const bcrypt  = require('bcrypt');
const router  = express.Router();

const SECRET = process.env.JWT_SECRET || 'blitz_arena_dev_secret_change_in_prod';
const SALT_ROUNDS = 10;

// In-memory store (replace with MongoDB in Step 5)
const users = new Map();

router.post('/register', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password required' });
    }
    if (username.length < 3 || username.length > 20) {
      return res.status(400).json({ error: 'Username must be 3-20 characters' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    if (users.has(username.toLowerCase())) {
      return res.status(409).json({ error: 'Username already taken' });
    }

    const hash = await bcrypt.hash(password, SALT_ROUNDS);
    const user = {
      id:        `user_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      username,
      password:  hash,
      gems:      500,       // starting gems
      ownedSkins: ['default', 'forest', 'crimson'],
      selectedSkin: 'default',
      stats: { wins: 0, kills: 0, matches: 0 },
      createdAt: new Date().toISOString(),
    };

    users.set(username.toLowerCase(), user);

    const token = jwt.sign({ userId: user.id, username }, SECRET, { expiresIn: '30d' });
    res.status(201).json({ token, userId: user.id, username, gems: user.gems, ownedSkins: user.ownedSkins });
  } catch (err) {
    console.error('[Auth] Register error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = users.get(username?.toLowerCase());

    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(401).json({ error: 'Invalid credentials' });

    const token = jwt.sign({ userId: user.id, username: user.username }, SECRET, { expiresIn: '30d' });
    res.json({
      token,
      userId:      user.id,
      username:    user.username,
      gems:        user.gems,
      ownedSkins:  user.ownedSkins,
      selectedSkin: user.selectedSkin,
      stats:       user.stats,
    });
  } catch (err) {
    console.error('[Auth] Login error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/refresh', (req, res) => {
  const { token } = req.body;
  if (!token) return res.status(400).json({ error: 'Token required' });

  try {
    const decoded = jwt.verify(token, SECRET, { ignoreExpiration: true });
    const newToken = jwt.sign({ userId: decoded.userId, username: decoded.username }, SECRET, { expiresIn: '30d' });
    res.json({ token: newToken });
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
});

module.exports = router;
module.exports._users = users; // Exported for other routes
module.exports._secret = SECRET;
