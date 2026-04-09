/**
 * Virtual Joystick — smooth, responsive mobile controls.
 * Appears where the player first touches on the left half of the screen.
 * Returns normalized direction vector and magnitude.
 */

export default class Joystick {
  /**
   * @param {Phaser.Scene} scene
   * @param {object} opts
   * @param {number} opts.baseRadius   Radius of the outer ring (px)
   * @param {number} opts.thumbRadius  Radius of the thumb nub (px)
   * @param {number} opts.deadzone     Minimum magnitude to register (0-1)
   */
  constructor(scene, opts = {}) {
    this.scene   = scene;
    this.baseR   = opts.baseRadius  || 55;
    this.thumbR  = opts.thumbRadius || 28;
    this.dead    = opts.deadzone    || 0.08;

    // Output state (read these every update)
    this.active  = false;
    this.dx      = 0;       // -1 to 1
    this.dy      = 0;       // -1 to 1
    this.magnitude = 0;     // 0 to 1
    this.angle   = 0;       // radians

    // Internal
    this._touchId   = null;
    this._originX   = 0;
    this._originY   = 0;
    this._depth     = 100;

    this._createGraphics();
    this._bindEvents();
  }

  _createGraphics() {
    // The joystick lives in a fixed (non-scrolling) layer
    this._base  = this.scene.add.image(0, 0, 'joy_base')
      .setAlpha(0)
      .setDepth(this._depth)
      .setScrollFactor(0);

    this._thumb = this.scene.add.image(0, 0, 'joy_thumb')
      .setAlpha(0)
      .setDepth(this._depth + 1)
      .setScrollFactor(0);
  }

  _bindEvents() {
    const input = this.scene.input;

    input.on('pointerdown', (ptr) => {
      // Only activate on the left half of the screen
      if (ptr.x > this.scene.scale.width * 0.5) return;
      // Don't claim a second touch if already tracking one
      if (this._touchId !== null) return;

      this._touchId = ptr.id;
      this._originX = ptr.x;
      this._originY = ptr.y;
      this.active   = true;

      this._base.setPosition(ptr.x, ptr.y).setAlpha(0.85);
      this._thumb.setPosition(ptr.x, ptr.y).setAlpha(0.95);
    });

    input.on('pointermove', (ptr) => {
      if (ptr.id !== this._touchId) return;
      this._update(ptr.x, ptr.y);
    });

    const release = (ptr) => {
      if (ptr.id !== this._touchId) return;
      this._reset();
    };
    input.on('pointerup',     release);
    input.on('pointercancel', release);
  }

  _update(px, py) {
    const rawDx = px - this._originX;
    const rawDy = py - this._originY;
    const dist  = Math.sqrt(rawDx * rawDx + rawDy * rawDy);
    const clamp = Math.min(dist, this.baseR);

    if (dist === 0) {
      this.dx = this.dy = this.magnitude = 0;
      this.angle = 0;
      this._thumb.setPosition(this._originX, this._originY);
      return;
    }

    const nx = rawDx / dist;
    const ny = rawDy / dist;

    this.angle     = Math.atan2(ny, nx);
    this.magnitude = Math.min(dist / this.baseR, 1);

    if (this.magnitude < this.dead) {
      this.dx = this.dy = 0;
    } else {
      // Rescale magnitude to start at 0 past deadzone
      const scaled = (this.magnitude - this.dead) / (1 - this.dead);
      this.dx = nx * scaled;
      this.dy = ny * scaled;
    }

    this._thumb.setPosition(
      this._originX + nx * clamp,
      this._originY + ny * clamp,
    );
  }

  _reset() {
    this._touchId  = null;
    this.active    = false;
    this.dx        = 0;
    this.dy        = 0;
    this.magnitude = 0;
    this.angle     = 0;

    this._base.setAlpha(0);
    this._thumb.setAlpha(0);
  }

  // Call once per frame to get current direction
  getVector() {
    return { x: this.dx, y: this.dy, magnitude: this.magnitude };
  }

  setDepth(d) {
    this._depth = d;
    this._base.setDepth(d);
    this._thumb.setDepth(d + 1);
    return this;
  }

  destroy() {
    this._base.destroy();
    this._thumb.destroy();
    this.scene.input.off('pointerdown');
    this.scene.input.off('pointermove');
    this.scene.input.off('pointerup');
    this.scene.input.off('pointercancel');
  }
}
