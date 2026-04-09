/**
 * Player — the local player entity.
 * Handles movement, shooting, dash, health, crystals.
 * Rendered using the procedural skin textures from BootScene.
 */

import { getSkinById } from '../data/skins.js';

// Physics constants (keep in sync with shared/constants.js)
const SPEED          = 230;
const RADIUS         = 26;
const MAX_HP         = 100;
const AMMO_MAX       = 3;
const RELOAD_TIME    = 2200;  // ms per bullet
const INVINCIBLE_MS  = 600;
const DASH_SPEED     = 750;
const DASH_DUR       = 180;
const DASH_COOL      = 3500;

export default class Player extends Phaser.Physics.Arcade.Sprite {
  /**
   * @param {Phaser.Scene} scene
   * @param {number}  x
   * @param {number}  y
   * @param {string}  skinId  Skin ID from skins.js
   * @param {string}  name    Display name
   * @param {boolean} isLocal True for the human player
   */
  constructor(scene, x, y, skinId = 'default', name = 'Player', isLocal = true) {
    super(scene, x, y, `skin_${skinId}`);

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.skinId  = skinId;
    this.name    = name;
    this.isLocal = isLocal;
    this.id      = isLocal ? 'local' : `player_${Math.random().toString(36).slice(2, 8)}`;

    // Stats
    this.hp       = MAX_HP;
    this.maxHp    = MAX_HP;
    this.ammo     = AMMO_MAX;
    this.maxAmmo  = AMMO_MAX;
    this.crystals = 0;
    this.kills    = 0;
    this.isDead   = false;
    this.outsideZone = false;

    // Timers / state
    this._reloadTimer   = 0;    // ms since last shot (for reload progress)
    this._invincibleTimer = 0;
    this._dashTimer     = 0;    // cooldown timer
    this._dashDuration  = 0;    // remaining dash time
    this._isDashing     = false;
    this._aimAngle      = 0;

    // Physics body
    this.body.setCircle(RADIUS, -RADIUS, -RADIUS);
    this.body.setMaxVelocity(DASH_SPEED, DASH_SPEED);
    this.body.setAllowGravity(false);

    // Depth ordering (higher = drawn on top of world)
    this.setDepth(50);

    // Name tag above head
    this._nameTag = scene.add.text(x, y - 42, name, {
      fontSize: '12px',
      fontFamily: 'Arial, sans-serif',
      color: isLocal ? '#aaddff' : '#ffaaaa',
      stroke: '#000000',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(55);

    // Ambient glow (matches skin glow color)
    const skin = getSkinById(skinId);
    if (skin.glow) {
      this._aura = scene.add.pointlight(x, y, skin.glow, 80, 0.5, 0.06)
        .setDepth(49);
    }

    // Crystal carry indicator (shown when holding crystals)
    this._crystalIndicator = scene.add.text(x, y - 56, '', {
      fontSize: '13px',
      fontFamily: '"Arial Black", sans-serif',
      color: '#00ffcc',
      stroke: '#004433',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(56);

    // Win hold timer arc (shown when about to win)
    this._holdArc = scene.add.graphics().setDepth(57);

    // Hit flash overlay (white when hit)
    this._flashOverlay = scene.add.sprite(x, y, `skin_${skinId}`)
      .setAlpha(0)
      .setDepth(51)
      .setTint(0xffffff)
      .setBlendMode(Phaser.BlendModes.ADD);

    // Shadow
    this._shadow = scene.add.image(x, y + 18, 'trail')
      .setScale(3.5, 1.2)
      .setAlpha(0.3)
      .setDepth(48)
      .setTint(0x000000);

    // Dash trail particles
    this._dashParticles = scene.add.particles(0, 0, 'trail', {
      follow: this,
      lifespan: 250,
      scale: { start: 1.2, end: 0 },
      alpha: { start: 0.6, end: 0 },
      speed: { min: 10, max: 30 },
      quantity: 2,
      tint: skin.trailColor || 0xaaddff,
      blendMode: 'ADD',
      depth: 45,
      active: false,
    });
    this._dashParticles.stop();
  }

  // ── Getters ─────────────────────────────────────────────────────────────

  get reloadPct() {
    if (this.ammo >= this.maxAmmo) return 0;
    return Phaser.Math.Clamp(this._reloadTimer / RELOAD_TIME, 0, 1);
  }

  get canDash()   { return this._dashTimer <= 0 && !this._isDashing; }
  get isDashing() { return this._isDashing; }
  get aimAngle()  { return this._aimAngle; }

  // ── Move ────────────────────────────────────────────────────────────────

  /**
   * Apply movement vector (both keyboard and joystick call this).
   * @param {number} dx  -1 to 1
   * @param {number} dy  -1 to 1
   */
  move(dx, dy) {
    if (this.isDead || this._isDashing) return;

    const len = Math.sqrt(dx * dx + dy * dy);
    if (len === 0) {
      this.body.setVelocity(0, 0);
      return;
    }

    const nx = dx / len;
    const ny = dy / len;
    this.body.setVelocity(nx * SPEED, ny * SPEED);
  }

  stop() {
    if (!this._isDashing) this.body.setVelocity(0, 0);
  }

  // ── Aim ─────────────────────────────────────────────────────────────────

  /**
   * Point the player toward a world-space target.
   * @param {number} wx  World X
   * @param {number} wy  World Y
   */
  aimAt(wx, wy) {
    this._aimAngle = Math.atan2(wy - this.y, wx - this.x);
    this.setRotation(this._aimAngle);
  }

  aimAngleDirect(rad) {
    this._aimAngle = rad;
    this.setRotation(rad);
  }

  // ── Shoot ────────────────────────────────────────────────────────────────

  /**
   * Attempt to fire.  Returns { x, y, angle, ownerId, skinId } if bullet was spawned,
   * or null if no ammo.
   */
  tryShoot() {
    if (this.isDead || this.ammo <= 0) return null;

    this.ammo--;
    if (this.ammo < this.maxAmmo) this._reloadTimer = 0; // reset reload clock

    // Muzzle flash
    this._muzzleFlash();

    // Return bullet data (GameScene creates the actual Bullet object)
    return {
      x:       this.x + Math.cos(this._aimAngle) * 40,
      y:       this.y + Math.sin(this._aimAngle) * 40,
      angle:   this._aimAngle,
      ownerId: this.id,
      skinId:  this.skinId,
    };
  }

  _muzzleFlash() {
    const mx = this.x + Math.cos(this._aimAngle) * 42;
    const my = this.y + Math.sin(this._aimAngle) * 42;

    const flash = this.scene.add.graphics().setDepth(60);
    const skin  = getSkinById(this.skinId);
    flash.fillStyle(skin.trailColor || 0xffdd44, 0.8);
    flash.fillCircle(mx, my, 12);
    this.scene.tweens.add({
      targets: flash,
      alpha: 0,
      scaleX: 2,
      scaleY: 2,
      duration: 150,
      onComplete: () => flash.destroy(),
    });
  }

  // ── Dash ─────────────────────────────────────────────────────────────────

  dash() {
    if (!this.canDash || this.isDead) return;

    this._isDashing    = true;
    this._dashDuration = DASH_DUR;
    this._dashTimer    = DASH_COOL;

    // Apply burst velocity in aim direction
    const vx = Math.cos(this._aimAngle) * DASH_SPEED;
    const vy = Math.sin(this._aimAngle) * DASH_SPEED;
    this.body.setVelocity(vx, vy);

    // Trail effect
    this._dashParticles.start();

    // Brief invincibility during dash
    this._invincibleTimer = DASH_DUR + 50;
  }

  // ── Take damage ───────────────────────────────────────────────────────────

  takeDamage(amount, attackerId) {
    if (this.isDead || this._invincibleTimer > 0) return false;

    this.hp = Math.max(0, this.hp - amount);
    this._invincibleTimer = INVINCIBLE_MS;

    // Hit flash effect
    this._triggerHitFlash();

    // Screen shake for local player
    if (this.isLocal) {
      this.scene.cameras.main.shake(80, 0.008);
    }

    // Drop crystals if any
    if (this.hp <= 0) {
      this._die(attackerId);
      return true;
    }

    return false;
  }

  _triggerHitFlash() {
    this._flashOverlay.setPosition(this.x, this.y).setAlpha(0.85);
    this.scene.tweens.add({
      targets: this._flashOverlay,
      alpha: 0,
      duration: 300,
    });

    // Red tint on body
    this.setTint(0xff6666);
    this.scene.time.delayedCall(200, () => {
      if (!this.active) return;
      this.clearTint();
    });
  }

  _die(killerId) {
    this.isDead = true;
    this.setActive(false);
    this.body.stop();
    this.body.enable = false;

    // Death particles
    this.scene.add.particles(this.x, this.y, 'splat', {
      lifespan: 800,
      speed: { min: 100, max: 300 },
      scale: { start: 1.5, end: 0 },
      alpha: { start: 1, end: 0 },
      angle: { min: 0, max: 360 },
      quantity: 20,
      tint: getSkinById(this.skinId).body,
      blendMode: 'NORMAL',
    }).explode(20);

    // Death shrink animation
    this.scene.tweens.add({
      targets: this,
      scaleX: 0, scaleY: 0,
      alpha: 0,
      duration: 400,
      ease: 'Back.in',
      onComplete: () => this.setVisible(false),
    });

    this._nameTag.setAlpha(0.3);
    this._crystalIndicator.setVisible(false);
  }

  // ── Crystal management ────────────────────────────────────────────────────

  addCrystal() {
    this.crystals++;
    this._updateCrystalIndicator();
    // Pop animation
    this.scene.tweens.add({
      targets: this,
      scaleX: { from: 1.3, to: 1 },
      scaleY: { from: 1.3, to: 1 },
      duration: 200,
      ease: 'Back.out',
    });
  }

  dropCrystals() {
    const dropped = this.crystals;
    this.crystals = 0;
    this._updateCrystalIndicator();
    return dropped;
  }

  _updateCrystalIndicator() {
    if (this.crystals > 0) {
      this._crystalIndicator.setText(`💎 ${this.crystals}`);
    } else {
      this._crystalIndicator.setText('');
    }
  }

  // ── Win hold arc ──────────────────────────────────────────────────────────

  updateWinHoldArc(pct) {
    this._holdArc.clear();
    if (pct <= 0) return;

    const angle = Phaser.Math.DegToRad(-90);
    const sweep = Phaser.Math.DegToRad(360 * pct);
    this._holdArc.lineStyle(4, 0x00ffcc, 0.85);
    this._holdArc.beginPath();
    this._holdArc.arc(this.x, this.y, 38, angle, angle + sweep, false);
    this._holdArc.strokePath();
  }

  // ── Update (called every frame) ───────────────────────────────────────────

  update(dt) {
    if (this.isDead) return;

    // Follow-through positions for overlays
    const { x, y } = this;
    this._nameTag.setPosition(x, y - 44);
    this._crystalIndicator.setPosition(x, y - 58);
    this._flashOverlay.setPosition(x, y);
    this._shadow.setPosition(x, y + 18);
    if (this._aura) this._aura.setPosition(x, y);

    // Reload
    if (this.ammo < this.maxAmmo) {
      this._reloadTimer += dt;
      if (this._reloadTimer >= RELOAD_TIME) {
        this.ammo = Math.min(this.maxAmmo, this.ammo + 1);
        this._reloadTimer = this.ammo < this.maxAmmo ? 0 : this._reloadTimer;
      }
    }

    // Invincibility countdown
    if (this._invincibleTimer > 0) {
      this._invincibleTimer -= dt;
      // Flickering effect
      this.setAlpha(Math.floor(this._invincibleTimer / 80) % 2 === 0 ? 0.5 : 1);
    } else {
      this.setAlpha(1);
    }

    // Dash
    if (this._dashTimer > 0)    this._dashTimer    -= dt;
    if (this._dashDuration > 0) this._dashDuration -= dt;
    if (this._isDashing && this._dashDuration <= 0) {
      this._isDashing = false;
      this._dashParticles.stop();
      this.body.setVelocity(0, 0);
    }
  }

  destroy() {
    this._nameTag.destroy();
    this._crystalIndicator.destroy();
    this._holdArc.destroy();
    this._flashOverlay.destroy();
    this._shadow.destroy();
    this._dashParticles.destroy();
    if (this._aura) this._aura.destroy();
    super.destroy();
  }
}
