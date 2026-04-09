/**
 * Store routes — Skin purchases, gem packs, transaction history
 * In production, integrate Stripe here (Step 5).
 */

const express = require('express');
const jwt     = require('jsonwebtoken');
const router  = express.Router();
const { _users, _secret } = require('./auth');
const { SKINS, RARITY } = require('../../../client/src/data/skins-cjs');

// Gem pack definitions
const GEM_PACKS = [
  { id: 'gems_100',  label: 'Handful of Gems',  gems: 100,  price_usd: 0.99  },
  { id: 'gems_500',  label: 'Bag of Gems',       gems: 500,  price_usd: 3.99  },
  { id: 'gems_1200', label: 'Chest of Gems',     gems: 1200, price_usd: 7.99  },
  { id: 'gems_2800', label: 'Vault of Gems',     gems: 2800, price_usd: 14.99 },
  { id: 'gems_6500', label: 'Treasure of Gems',  gems: 6500, price_usd: 29.99 },
];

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

// List available skins for purchase
router.get('/skins', (req, res) => {
  res.json({ skins: SKINS });
});

// Purchase a skin with gems
router.post('/skin/buy', authMiddleware, (req, res) => {
  const user = getUser(req);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const { skinId } = req.body;
  const skin = SKINS?.find?.(s => s.id === skinId);
  if (!skin) return res.status(404).json({ error: 'Skin not found' });

  if (user.ownedSkins.includes(skinId)) {
    return res.status(409).json({ error: 'Skin already owned' });
  }

  const rarity = { FREE: 0, COMMON: 100, RARE: 250, EPIC: 500, LEGENDARY: 1200 };
  const cost   = rarity[skin.rarity] ?? 100;

  if (user.gems < cost) {
    return res.status(402).json({ error: 'Not enough gems', needed: cost, have: user.gems });
  }

  user.gems -= cost;
  user.ownedSkins.push(skinId);

  res.json({ success: true, gems: user.gems, ownedSkins: user.ownedSkins });
});

// List gem packs
router.get('/gems', (req, res) => {
  res.json({ packs: GEM_PACKS });
});

// Purchase gem pack (Stripe integration point)
router.post('/gems/buy', authMiddleware, (req, res) => {
  // TODO in Step 5: validate Stripe payment intent before granting gems
  const { packId, stripePaymentIntentId } = req.body;
  const pack = GEM_PACKS.find(p => p.id === packId);

  if (!pack) return res.status(404).json({ error: 'Pack not found' });

  // In production: verify stripePaymentIntentId with Stripe API
  if (!stripePaymentIntentId) {
    return res.status(400).json({ error: 'Payment verification required', stripe_required: true });
  }

  const user = getUser(req);
  if (!user) return res.status(404).json({ error: 'User not found' });

  user.gems += pack.gems;
  res.json({ success: true, gems: user.gems, granted: pack.gems });
});

module.exports = router;
