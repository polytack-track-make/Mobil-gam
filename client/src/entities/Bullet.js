/**
 * Bullet — projectile fired by players and bots.
 * Uses Phaser Arcade physics for movement.
 * Cleaned up automatically via the group/lifetime system.
 */

import { SKINS } from '../data/skins.js';

export default class Bullet extends Phaser.Physics.Arcade.Sprite {
  /**
   * @param {Phaser.Scene} scene
   * @param {number}       x
   * @param {number}       y
   */
  constructor(scene, x, y) {
    super(scene, x, y, 'bullet');

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(30);
    this.body.setCircle(7);
    this.body.setAllowGravity(false);

    // Public fields set by fire()
    this.ownerId = null;
    this.damage  = 25;
    this._life   = 0;
    this._maxLife = 1500;
    this._trail  = [];

    // Particle trail emitter (cached on first fire)
    this._emitter = null;
  }

  /**
   * Fire this bullet.
   * @param {number} x        Origin X
   * @param {number} y        Origin Y
   * @param {number} angle    Direction in radians
   * @param {number} ownerId  Who fired it
   * @param {number} speed    px/s
   * @param {number} damage
   * @param {number} lifetime ms
   * @param {string} skinId   Skin of the owner (for bullet color)
   */
  fire(x, y, angle, ownerId, speed = 700, damage = 25, lifetime = 1500, skinId = 'default') {
    this.setActive(true).setVisible(true);
    this.setPosition(x, y);

    this.ownerId   = ownerId;
    this.damage    = damage;
    this._life     = 0;
    this._maxLife  = lifetime;

    // Set velocity from angle
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    this.setVelocity(vx, vy);
    this.setRotation(angle);

    // Color bullet based on skin
    const skin   = SKINS.find(s => s.id === skinId) || SKINS[0];
    const tint   = skin.trailColor || 0xffdd44;
    this.setTint(tint);

    // Start trail
    this._setupTrail(tint);
  }

  _setupTrail(color) {
    if (this._emitter) {
      this._emitter.setTint(color);
      this._emitter.start();
      return;
    }

    this._emitter = this.scene.add.particles(0, 0, 'trail', {
      follow: this,
      lifespan: 220,
      scale: { start: 0.5, end: 0 },
      alpha: { start: 0.7, end: 0 },
      speed: 0,
      quantity: 1,
      tint: color,
      blendMode: 'ADD',
      depth: 29,
    });
  }

  update(dt) {
    if (!this.active) return;

    this._life += dt;

    if (this._life >= this._maxLife) {
      this.kill();
      return;
    }

    // Slight scale pulse
    const pct = this._life / this._maxLife;
    this.setScale(1 - pct * 0.3);
  }

  /** Spawn a hit effect at current position then deactivate. */
  hit(scene) {
    // Burst particles
    scene.add.particles(this.x, this.y, 'spark', {
      lifespan: 350,
      speed: { min: 80, max: 200 },
      scale: { start: 1, end: 0 },
      alpha: { start: 1, end: 0 },
      angle: { min: 0, max: 360 },
      quantity: 8,
      tint: this.tint,
      blendMode: 'ADD',
    }).explode(8);

    this.kill();
  }

  kill() {
    if (this._emitter) this._emitter.stop();
    this.setActive(false).setVisible(false);
    this.body.stop();
  }
}
