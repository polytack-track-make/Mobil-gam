/**
 * Bot — AI-controlled opponent.
 * State machine: IDLE → COLLECT → CHASE → ATTACK → FLEE
 *
 * Extends Player so it inherits all visual and physics behavior.
 */

import Player from './Player.js';
import { SKINS } from '../data/skins.js';

// Bot difficulty presets
const DIFFICULTY = {
  easy:   { reactionMs: 900, accuracy: 0.55, crystalPrio: 0.6, fleeHpPct: 0.25 },
  medium: { reactionMs: 550, accuracy: 0.72, crystalPrio: 0.45, fleeHpPct: 0.20 },
  hard:   { reactionMs: 300, accuracy: 0.88, crystalPrio: 0.35, fleeHpPct: 0.15 },
};

const BOT_NAMES = [
  'ShadowFox', 'IronClad', 'CrystalMoon', 'NightShade', 'BlazeThorn',
  'GhostRift', 'StormEcho', 'VoidRacer', 'ArcLight', 'DarkPulse',
];

let _botIndex = 0;

export default class Bot extends Player {
  /**
   * @param {Phaser.Scene}  scene
   * @param {number}        x
   * @param {number}        y
   * @param {string}        difficulty  'easy' | 'medium' | 'hard'
   */
  constructor(scene, x, y, difficulty = 'medium') {
    // Pick a random bot skin (exclude default for variety)
    const premiumSkins = SKINS.filter(s => s.id !== 'default');
    const skin = premiumSkins[Math.floor(Math.random() * premiumSkins.length)];
    const name = BOT_NAMES[(_botIndex++) % BOT_NAMES.length];

    super(scene, x, y, skin.id, name, false /* isLocal = false */);
    this.id = `bot_${name.toLowerCase()}`;

    // AI parameters
    this._diff   = DIFFICULTY[difficulty] || DIFFICULTY.medium;
    this._state  = 'IDLE';
    this._target = null;         // Player target for combat
    this._crystalTarget = null;  // Crystal to collect
    this._stateTimer = 0;
    this._shootTimer = 0;
    this._reactionDelay = 0;
    this._wanderAngle   = Math.random() * Math.PI * 2;
    this._wanderTimer   = 0;
    this._decisionTimer = 0;     // How often to re-evaluate state

    // Decision cooldown varies by difficulty
    this._decisionInterval = 500 + (1 - this._diff.accuracy) * 500;
  }

  // ── AI update ─────────────────────────────────────────────────────────────

  /**
   * @param {number}   dt         Delta time in ms
   * @param {Player[]} players    All living non-bot players
   * @param {import('./Crystal').default[]} crystals  All pickable crystals
   * @param {object}   zone       { cx, cy, radius } safe zone
   * @param {Function} onShoot    Callback when bot fires: (botRef) => void
   * @param {Function} onDash     Callback when bot dashes: (botRef) => void
   */
  updateAI(dt, players, crystals, zone, onShoot, onDash) {
    if (this.isDead) return;

    // Update base Player logic (reload, dash timers, etc.)
    super.update(dt);

    this._decisionTimer -= dt;
    this._shootTimer    -= dt;

    // Re-evaluate state periodically
    if (this._decisionTimer <= 0) {
      this._decisionTimer = this._decisionInterval;
      this._chooseState(players, crystals, zone);
    }

    // Execute current state
    switch (this._state) {
      case 'IDLE':    this._doWander(dt); break;
      case 'COLLECT': this._doCollect(dt, crystals); break;
      case 'CHASE':   this._doChase(dt, onShoot, onDash); break;
      case 'ATTACK':  this._doAttack(dt, onShoot, onDash); break;
      case 'FLEE':    this._doFlee(dt, players, zone); break;
      case 'ZONE_ESCAPE': this._doZoneEscape(dt, zone); break;
    }
  }

  // ── State selection ────────────────────────────────────────────────────────

  _chooseState(players, crystals, zone) {
    const living = players.filter(p => !p.isDead && p !== this);

    // Highest priority: escape zone danger
    if (zone && this._isOutsideZone(zone)) {
      this._state = 'ZONE_ESCAPE';
      return;
    }

    // Flee if low HP
    if (this.hp / this.maxHp < this._diff.fleeHpPct && living.length > 0) {
      this._state = 'FLEE';
      this._target = this._getNearestEnemy(living);
      return;
    }

    // Prioritize crystals if we don't have many and there are unclaimed ones
    const freeCrystals = crystals.filter(c => c.visible && !c.carriedBy);
    const wantCrystal  = this.crystals < 5 || Math.random() < this._diff.crystalPrio;

    if (freeCrystals.length > 0 && wantCrystal) {
      this._crystalTarget = this._getNearestCrystal(freeCrystals);
      this._state = 'COLLECT';
      return;
    }

    // Attack or chase if there are enemies
    if (living.length > 0) {
      this._target = this._getNearestEnemy(living);
      const dist = Phaser.Math.Distance.Between(this.x, this.y, this._target.x, this._target.y);
      this._state = dist < 350 ? 'ATTACK' : 'CHASE';
      return;
    }

    this._state = 'IDLE';
  }

  // ── State behaviours ──────────────────────────────────────────────────────

  _doWander(dt) {
    this._wanderTimer -= dt;
    if (this._wanderTimer <= 0) {
      this._wanderAngle += (Math.random() - 0.5) * Math.PI;
      this._wanderTimer  = 800 + Math.random() * 1200;
    }
    const dx = Math.cos(this._wanderAngle);
    const dy = Math.sin(this._wanderAngle);
    this.move(dx, dy);
    this.aimAngleDirect(this._wanderAngle);
  }

  _doCollect(dt, crystals) {
    if (!this._crystalTarget || !this._crystalTarget.visible) {
      this._state = 'IDLE';
      return;
    }
    const dx = this._crystalTarget.x - this.x;
    const dy = this._crystalTarget.y - this.y;
    const d  = Math.sqrt(dx * dx + dy * dy);
    if (d > 2) {
      this.move(dx / d, dy / d);
      this.aimAngleDirect(Math.atan2(dy, dx));
    }
  }

  _doChase(dt, onShoot, onDash) {
    if (!this._target || this._target.isDead) { this._state = 'IDLE'; return; }

    const dx = this._target.x - this.x;
    const dy = this._target.y - this.y;
    const d  = Math.sqrt(dx * dx + dy * dy);

    this.aimAt(this._target.x, this._target.y);
    if (d > 250) {
      this.move(dx / d, dy / d);
    } else {
      this._state = 'ATTACK';
    }

    this._tryShootAt(onShoot);
    if (d < 200 && this.canDash && Math.random() < 0.015) onDash(this);
  }

  _doAttack(dt, onShoot, onDash) {
    if (!this._target || this._target.isDead) { this._state = 'IDLE'; return; }

    const dx = this._target.x - this.x;
    const dy = this._target.y - this.y;
    const d  = Math.sqrt(dx * dx + dy * dy);

    this.aimAt(this._target.x, this._target.y);

    // Strafe: move perpendicular to target
    const perp = Math.atan2(dy, dx) + Math.PI / 2;
    const strafeSign = Math.sin(Date.now() / 700) > 0 ? 1 : -1;
    this.move(Math.cos(perp) * strafeSign, Math.sin(perp) * strafeSign);

    this._tryShootAt(onShoot);
    if (this.canDash && d < 150 && Math.random() < 0.012) onDash(this);
  }

  _doFlee(dt, players, zone) {
    const living = players.filter(p => !p.isDead && p !== this);
    if (living.length === 0) { this._state = 'IDLE'; return; }

    // Move away from nearest enemy
    const nearest = this._getNearestEnemy(living);
    const dx = this.x - nearest.x;
    const dy = this.y - nearest.y;
    const d  = Math.sqrt(dx * dx + dy * dy);

    if (d > 0) this.move(dx / d, dy / d);
    this.aimAt(nearest.x, nearest.y); // still face them

    if (this.hp / this.maxHp > this._diff.fleeHpPct + 0.1) {
      this._state = 'IDLE';
    }
  }

  _doZoneEscape(dt, zone) {
    if (!zone) { this._state = 'IDLE'; return; }
    const dx = zone.cx - this.x;
    const dy = zone.cy - this.y;
    const d  = Math.sqrt(dx * dx + dy * dy);

    if (d > 0) this.move(dx / d, dy / d);
    this.aimAngleDirect(Math.atan2(dy, dx));

    if (!this._isOutsideZone(zone)) this._state = 'IDLE';
  }

  // ── Shooting helper ───────────────────────────────────────────────────────

  _tryShootAt(onShoot) {
    if (this._shootTimer > 0 || this.ammo <= 0 || !this._target) return;

    // Inaccuracy: add angular spread based on difficulty
    const spread = (1 - this._diff.accuracy) * 0.4;
    const baseAngle = Math.atan2(
      this._target.y - this.y,
      this._target.x - this.x,
    );
    this._aimAngle = baseAngle + (Math.random() - 0.5) * spread;
    this.setRotation(this._aimAngle);

    onShoot(this);
    this._shootTimer = 300 + (1 - this._diff.accuracy) * 400;
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  _getNearestEnemy(players) {
    let best = null, bestD = Infinity;
    players.forEach(p => {
      const d = Phaser.Math.Distance.Between(this.x, this.y, p.x, p.y);
      if (d < bestD) { bestD = d; best = p; }
    });
    return best;
  }

  _getNearestCrystal(crystals) {
    let best = null, bestD = Infinity;
    crystals.forEach(c => {
      const d = Phaser.Math.Distance.Between(this.x, this.y, c.x, c.y);
      if (d < bestD) { bestD = d; best = c; }
    });
    return best;
  }

  _isOutsideZone(zone) {
    if (!zone) return false;
    const d = Phaser.Math.Distance.Between(this.x, this.y, zone.cx, zone.cy);
    return d > zone.radius - 60;
  }
}
