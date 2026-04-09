/**
 * Crystal — collectible gem that players pick up to win.
 * Bobs up/down and rotates slowly. Has a magnetic pickup radius.
 */

export default class Crystal extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, y) {
    super(scene, x, y, 'crystal');

    scene.add.existing(this);
    scene.physics.add.existing(this, true); // static body

    this.setDepth(10);

    // Bobbing animation
    scene.tweens.add({
      targets: this,
      y: y - 8,
      rotation: Math.PI * 0.15,
      duration: 900 + Math.random() * 300,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });

    // Ambient glow pulse
    this._glow = scene.add.pointlight(x, y, 0x00ffcc, 60, 0.7, 0.08)
      .setDepth(9);

    scene.tweens.add({
      targets: this._glow,
      attenuation: 0.04,
      duration: 1000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });

    this._baseY = y;
    this._owner = null;    // player that has this crystal (carried state)
  }

  get carriedBy() { return this._owner; }
  set carriedBy(p) { this._owner = p; }

  collect(player) {
    this._owner = player;
    this.setVisible(false);
    this.body.enable = false;
    if (this._glow) this._glow.setVisible(false);
  }

  drop(x, y) {
    this._owner = null;
    this.setPosition(x, y);
    this.setVisible(true);
    this.body.enable  = true;
    this.body.reset(x, y);
    if (this._glow) {
      this._glow.setPosition(x, y).setVisible(true);
    }
    // Little bounce effect
    this.scene.tweens.add({
      targets: this,
      scaleX: { from: 1.5, to: 1 },
      scaleY: { from: 1.5, to: 1 },
      duration: 300,
      ease: 'Back.out',
    });
  }

  destroy() {
    if (this._glow) this._glow.destroy();
    super.destroy();
  }
}
