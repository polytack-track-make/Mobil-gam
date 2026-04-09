/**
 * Profile routes — Player stats, leaderboard, skin selection
 */

const express = require('express');
const jwt     = require('jsonwebtoken');
const router  = express.Router();
const { _users, _secret } = require('./auth');

function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });
  try {
    req.user = jwt.verify(header.slice(7), _secret);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

function getUser(req) {
  return [..._users.values()].find(u => u.id === req.user.userId);
}

router.get('/me', authMiddleware, (req, res) => {
  const user = getUser(req);
  if (!user) return res.status(404).json({ error: 'User not found' });

  res.json({
    userId:      user.id,
    username:    user.username,
    gems:        user.gems,
    ownedSkins:  user.ownedSkins,
    selectedSkin: user.selectedSkin,
    stats:       user.stats,
  });
});

router.patch('/skin', authMiddleware, (req, res) => {
  const user = getUser(req);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const { skinId } = req.body;
  if (!user.ownedSkins.includes(skinId)) {
    return res.status(403).json({ error: 'Skin not owned' });
  }

  user.selectedSkin = skinId;
  res.json({ selectedSkin: skinId });
});

router.get('/leaderboard', (req, res) => {
  const board = [..._users.values()]
    .sort((a, b) => b.stats.wins - a.stats.wins || b.stats.kills - a.stats.kills)
    .slice(0, 50)
    .map((u, i) => ({
      rank:     i + 1,
      username: u.username,
      wins:     u.stats.wins,
      kills:    u.stats.kills,
      matches:  u.stats.matches,
      skinId:   u.selectedSkin,
    }));

  res.json({ leaderboard: board });
});

module.exports = router;
