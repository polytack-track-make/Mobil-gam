/**
 * BootScene — Generates all game textures procedurally (no image files needed).
 * Every visual element in Blitz Arena is drawn with Phaser's Graphics API.
 */

import { SKINS } from '../data/skins.js';

export default class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  create() {
    this._createTerrainTextures();
    this._createPlayerTextures();
    this._createBulletTextures();
    this._createCrystalTexture();
    this._createUITextures();
    this._createParticleTextures();

    // Brief flash of loading screen
    const w = this.scale.width;
    const h = this.scale.height;

    const bg = this.add.rectangle(w / 2, h / 2, w, h, 0x111122);

    const logo = this.add.text(w / 2, h / 2 - 40, 'BLITZ ARENA', {
      fontSize: '52px',
      fontFamily: '"Arial Black", Arial, sans-serif',
      color: '#ffffff',
      stroke: '#4488ff',
      strokeThickness: 6,
    }).setOrigin(0.5);

    const sub = this.add.text(w / 2, h / 2 + 30, 'Loading assets...', {
      fontSize: '18px',
      fontFamily: 'Arial, sans-serif',
      color: '#8899aa',
    }).setOrigin(0.5);

    // Animate logo in then transition
    this.tweens.add({
      targets: logo,
      scaleX: { from: 0.7, to: 1 },
      scaleY: { from: 0.7, to: 1 },
      alpha: { from: 0, to: 1 },
      duration: 600,
      ease: 'Back.out',
      onComplete: () => {
        this.time.delayedCall(800, () => {
          this.tweens.add({
            targets: [bg, logo, sub],
            alpha: 0,
            duration: 400,
            onComplete: () => this.scene.start('MenuScene'),
          });
        });
      },
    });
  }

  // ── Terrain ────────────────────────────────────────────────────────────────

  _createTerrainTextures() {
    const ts = 64; // tile size

    // Grass tile (floor)
    const grass = this.make.graphics({ x: 0, y: 0, add: false });
    grass.fillStyle(0x2a5c2a);
    grass.fillRect(0, 0, ts, ts);
    grass.fillStyle(0x316131, 0.6);
    grass.fillRect(0, 0, ts / 2, ts / 2);
    grass.fillRect(ts / 2, ts / 2, ts / 2, ts / 2);
    // subtle detail lines
    grass.lineStyle(1, 0x3a7a3a, 0.4);
    for (let i = 0; i < 4; i++) {
      const rx = Phaser.Math.Between(4, 58);
      const ry = Phaser.Math.Between(4, 58);
      grass.lineBetween(rx, ry, rx + Phaser.Math.Between(-6, 6), ry + Phaser.Math.Between(4, 10));
    }
    grass.generateTexture('tile_grass', ts, ts);
    grass.destroy();

    // Stone wall tile
    const wall = this.make.graphics({ x: 0, y: 0, add: false });
    wall.fillStyle(0x5a5a6a);
    wall.fillRect(0, 0, ts, ts);
    wall.fillStyle(0x4a4a58, 0.7);
    wall.fillRect(2, 2, 28, 28);
    wall.fillRect(34, 2, 28, 28);
    wall.fillRect(18, 34, 28, 28);
    wall.lineStyle(2, 0x2a2a35, 0.8);
    wall.strokeRect(0, 0, ts, ts);
    wall.generateTexture('tile_wall', ts, ts);
    wall.destroy();

    // Water tile (hazard)
    const water = this.make.graphics({ x: 0, y: 0, add: false });
    water.fillStyle(0x1155aa);
    water.fillRect(0, 0, ts, ts);
    water.fillStyle(0x1a6acc, 0.5);
    water.fillRect(0, 0, ts / 2, ts / 2);
    water.fillRect(ts / 2, ts / 2, ts / 2, ts / 2);
    water.lineStyle(1, 0x88ccff, 0.3);
    water.lineBetween(5, 20, 45, 22);
    water.lineBetween(15, 42, 60, 44);
    water.generateTexture('tile_water', ts, ts);
    water.destroy();

    // Zone danger border (red pulsing tile)
    const danger = this.make.graphics({ x: 0, y: 0, add: false });
    danger.fillStyle(0xff2200, 0.35);
    danger.fillRect(0, 0, ts, ts);
    danger.lineStyle(3, 0xff4400, 0.9);
    danger.strokeRect(0, 0, ts, ts);
    danger.generateTexture('tile_danger', ts, ts);
    danger.destroy();

    // Safe zone circle mask (drawn as filled circle for use as overlay)
    const zoneGfx = this.make.graphics({ x: 0, y: 0, add: false });
    zoneGfx.fillStyle(0xff2200, 0.25);
    zoneGfx.fillCircle(32, 32, 32);
    zoneGfx.generateTexture('zone_dot', 64, 64);
    zoneGfx.destroy();
  }

  // ── Player / Skin textures ─────────────────────────────────────────────────

  _createPlayerTextures() {
    SKINS.forEach(skin => {
      this._drawPlayerSkin(skin);
      this._drawPlayerShadow(skin);
    });

    // Generic "enemy" silhouette (used when skin not loaded)
    this._drawPlayerSkin({
      id: 'enemy',
      body: 0xee4444, bodyShade: 0xaa1111,
      outline: 0xffffff, eyeColor: 0xffffff, pupilColor: 0x111111,
      eyeStyle: 'normal', hat: 'none', hatColor: 0xee4444, glow: null,
    });
  }

  _drawPlayerSkin(skin) {
    const R = 26;   // player radius
    const S = R * 2 + 6; // texture size (radius + outline)
    const cx = S / 2;
    const cy = S / 2;

    const g = this.make.graphics({ x: 0, y: 0, add: false });

    // Glow effect (optional)
    if (skin.glow) {
      g.fillStyle(skin.glow, 0.25);
      g.fillCircle(cx, cy, R + 8);
    }

    // Outer outline
    g.fillStyle(skin.outline, 1);
    g.fillCircle(cx, cy, R + 3);

    // Body gradient simulation (two layers)
    g.fillStyle(skin.body, 1);
    g.fillCircle(cx, cy, R);
    g.fillStyle(skin.bodyShade, 0.55);
    g.fillCircle(cx + 4, cy + 5, R - 2);

    // Highlight sheen
    g.fillStyle(0xffffff, 0.22);
    g.fillEllipse(cx - 8, cy - 9, 14, 10);

    // Eyes
    this._drawEyes(g, skin, cx, cy, R);

    // Hat/accessory
    this._drawHat(g, skin, cx, cy, R);

    g.generateTexture(`skin_${skin.id}`, S, S);
    g.destroy();
  }

  _drawEyes(g, skin, cx, cy, R) {
    const eyeY  = cy - R * 0.1;
    const eyeGap = R * 0.42;
    const eyeR  = R * 0.22;
    const pupilR = eyeR * 0.55;

    const eyes = [cx - eyeGap, cx + eyeGap];

    eyes.forEach(ex => {
      // White of eye
      g.fillStyle(skin.eyeColor, 1);
      g.fillCircle(ex, eyeY, eyeR);

      // Pupil
      g.fillStyle(skin.pupilColor, 1);

      switch (skin.eyeStyle) {
        case 'star': {
          // Five-point star pupil
          const pts = [];
          for (let i = 0; i < 10; i++) {
            const angle = (i * Math.PI) / 5 - Math.PI / 2;
            const r = i % 2 === 0 ? pupilR : pupilR * 0.4;
            pts.push({ x: ex + Math.cos(angle) * r, y: eyeY + Math.sin(angle) * r });
          }
          g.fillPoints(pts, true);
          break;
        }
        case 'diamond': {
          g.fillTriangle(
            ex, eyeY - pupilR,
            ex + pupilR * 0.7, eyeY,
            ex - pupilR * 0.7, eyeY,
          );
          g.fillTriangle(
            ex, eyeY + pupilR,
            ex + pupilR * 0.7, eyeY,
            ex - pupilR * 0.7, eyeY,
          );
          break;
        }
        case 'swirl': {
          g.fillCircle(ex, eyeY, pupilR);
          g.fillStyle(skin.eyeColor, 0.6);
          g.fillCircle(ex + pupilR * 0.3, eyeY - pupilR * 0.3, pupilR * 0.4);
          break;
        }
        default:
          g.fillCircle(ex, eyeY, pupilR);
          // Glint
          g.fillStyle(0xffffff, 0.9);
          g.fillCircle(ex + pupilR * 0.35, eyeY - pupilR * 0.35, pupilR * 0.3);
      }
    });

    // Mouth (slight smile)
    g.lineStyle(2, skin.pupilColor, 0.7);
    g.beginPath();
    g.arc(cx, cy + R * 0.28, R * 0.2, 0.2, Math.PI - 0.2);
    g.strokePath();
  }

  _drawHat(g, skin, cx, cy, R) {
    const hatTop = cy - R - 2;

    switch (skin.hat) {
      case 'cap': {
        // Baseball cap brim
        g.fillStyle(skin.hatColor, 1);
        g.fillRect(cx - R * 0.7, hatTop - 4, R * 1.4, R * 0.55);
        // Brim
        g.fillStyle(Phaser.Display.Color.IntegerToColor(skin.hatColor).darken(20).color, 1);
        g.fillEllipse(cx + R * 0.2, hatTop - 1, R * 0.85, 10);
        break;
      }
      case 'crown': {
        g.fillStyle(0xffdd00, 1);
        const pts = [
          { x: cx - R * 0.6, y: hatTop + 2 },
          { x: cx - R * 0.6, y: hatTop - 14 },
          { x: cx - R * 0.2, y: hatTop - 6 },
          { x: cx,           y: hatTop - 18 },
          { x: cx + R * 0.2, y: hatTop - 6 },
          { x: cx + R * 0.6, y: hatTop - 14 },
          { x: cx + R * 0.6, y: hatTop + 2 },
        ];
        g.fillPoints(pts, true);
        // Jewels
        g.fillStyle(0xff2244, 1);
        g.fillCircle(cx, hatTop - 16, 4);
        g.fillStyle(0x2244ff, 1);
        g.fillCircle(cx - R * 0.38, hatTop - 10, 3);
        g.fillCircle(cx + R * 0.38, hatTop - 10, 3);
        break;
      }
      case 'halo': {
        g.lineStyle(5, 0xffffaa, 1);
        g.strokeEllipse(cx, hatTop - 8, R * 1.4, 10);
        g.lineStyle(3, 0xffffff, 0.6);
        g.strokeEllipse(cx, hatTop - 8, R * 1.4, 10);
        break;
      }
      case 'horns': {
        g.fillStyle(skin.hatColor, 1);
        // Left horn
        g.fillTriangle(cx - R * 0.5, hatTop + 2, cx - R * 0.7, hatTop - 18, cx - R * 0.25, hatTop);
        // Right horn
        g.fillTriangle(cx + R * 0.5, hatTop + 2, cx + R * 0.7, hatTop - 18, cx + R * 0.25, hatTop);
        break;
      }
      default:
        break;
    }
  }

  _drawPlayerShadow(skin) {
    const S = 58 + 6;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0x000000, 0.3);
    g.fillEllipse(S / 2, S / 2 + 10, 44, 14);
    g.generateTexture(`shadow_${skin.id}`, S, S);
    g.destroy();
  }

  // ── Bullets ───────────────────────────────────────────────────────────────

  _createBulletTextures() {
    const colors = [0xffdd00, 0xff8800, 0x44ccff, 0xffaaff];
    colors.forEach((col, i) => {
      const g = this.make.graphics({ x: 0, y: 0, add: false });
      // Glow
      g.fillStyle(col, 0.3);
      g.fillCircle(10, 10, 10);
      // Core
      g.fillStyle(col, 1);
      g.fillCircle(10, 10, 5);
      // Bright center
      g.fillStyle(0xffffff, 0.8);
      g.fillCircle(9, 9, 2);
      g.generateTexture(`bullet_${i}`, 20, 20);
      g.destroy();
    });

    // Default bullet
    const gd = this.make.graphics({ x: 0, y: 0, add: false });
    gd.fillStyle(0xffee88, 0.35);
    gd.fillCircle(10, 10, 10);
    gd.fillStyle(0xffdd00, 1);
    gd.fillCircle(10, 10, 5);
    gd.fillStyle(0xffffff, 0.85);
    gd.fillCircle(9, 9, 2);
    gd.generateTexture('bullet', 20, 20);
    gd.destroy();
  }

  // ── Crystal ───────────────────────────────────────────────────────────────

  _createCrystalTexture() {
    const S = 28;
    const cx = S / 2;
    const cy = S / 2;

    const g = this.make.graphics({ x: 0, y: 0, add: false });

    // Glow
    g.fillStyle(0x00ffcc, 0.22);
    g.fillCircle(cx, cy, 14);

    // Crystal shape (rotated square / diamond)
    g.fillStyle(0x00ffcc, 1);
    g.fillTriangle(cx, cy - 11, cx + 9, cy, cx - 9, cy);
    g.fillTriangle(cx, cy + 11, cx + 9, cy, cx - 9, cy);

    // Highlight
    g.fillStyle(0xffffff, 0.5);
    g.fillTriangle(cx - 2, cy - 9, cx + 5, cy - 2, cx - 5, cy - 2);

    // Outline
    g.lineStyle(1.5, 0x00ccaa, 1);
    g.strokeTriangle(cx, cy - 11, cx + 9, cy, cx - 9, cy);
    g.strokeTriangle(cx, cy + 11, cx + 9, cy, cx - 9, cy);

    g.generateTexture('crystal', S, S);
    g.destroy();
  }

  // ── UI Elements ───────────────────────────────────────────────────────────

  _createUITextures() {
    // Health bar background
    const hbg = this.make.graphics({ x: 0, y: 0, add: false });
    hbg.fillStyle(0x000000, 0.55);
    hbg.fillRoundedRect(0, 0, 120, 14, 7);
    hbg.generateTexture('hpbar_bg', 120, 14);
    hbg.destroy();

    // Health bar fill (green gradient simulation)
    const hfill = this.make.graphics({ x: 0, y: 0, add: false });
    hfill.fillStyle(0x44ee44, 1);
    hfill.fillRect(0, 0, 116, 10);
    hfill.fillStyle(0x88ff88, 0.5);
    hfill.fillRect(0, 0, 116, 4);
    hfill.generateTexture('hpbar_fill', 116, 10);
    hfill.destroy();

    // Ammo pip (filled)
    const ammoF = this.make.graphics({ x: 0, y: 0, add: false });
    ammoF.fillStyle(0xffdd44, 1);
    ammoF.fillCircle(8, 8, 7);
    ammoF.fillStyle(0xffff88, 0.6);
    ammoF.fillCircle(6, 6, 3);
    ammoF.generateTexture('ammo_full', 16, 16);
    ammoF.destroy();

    // Ammo pip (empty)
    const ammoE = this.make.graphics({ x: 0, y: 0, add: false });
    ammoE.lineStyle(2, 0x665500, 1);
    ammoE.strokeCircle(8, 8, 7);
    ammoE.generateTexture('ammo_empty', 16, 16);
    ammoE.destroy();

    // Joystick base
    const jBase = this.make.graphics({ x: 0, y: 0, add: false });
    jBase.fillStyle(0x000000, 0.35);
    jBase.fillCircle(55, 55, 55);
    jBase.lineStyle(2, 0xffffff, 0.25);
    jBase.strokeCircle(55, 55, 55);
    jBase.generateTexture('joy_base', 110, 110);
    jBase.destroy();

    // Joystick thumb
    const jThumb = this.make.graphics({ x: 0, y: 0, add: false });
    jThumb.fillStyle(0xffffff, 0.65);
    jThumb.fillCircle(28, 28, 28);
    jThumb.fillStyle(0xffffff, 0.3);
    jThumb.fillCircle(22, 22, 14);
    jThumb.generateTexture('joy_thumb', 56, 56);
    jThumb.destroy();

    // Shoot button
    const shootBtn = this.make.graphics({ x: 0, y: 0, add: false });
    shootBtn.fillStyle(0xff4422, 0.7);
    shootBtn.fillCircle(36, 36, 36);
    shootBtn.fillStyle(0xff6644, 0.5);
    shootBtn.fillCircle(28, 28, 22);
    shootBtn.lineStyle(3, 0xff8866, 0.8);
    shootBtn.strokeCircle(36, 36, 36);
    shootBtn.generateTexture('btn_shoot', 72, 72);
    shootBtn.destroy();

    // Dash button
    const dashBtn = this.make.graphics({ x: 0, y: 0, add: false });
    dashBtn.fillStyle(0x2244ff, 0.7);
    dashBtn.fillCircle(28, 28, 28);
    dashBtn.fillStyle(0x4466ff, 0.5);
    dashBtn.fillCircle(22, 22, 16);
    dashBtn.lineStyle(2, 0x6688ff, 0.8);
    dashBtn.strokeCircle(28, 28, 28);
    dashBtn.generateTexture('btn_dash', 56, 56);
    dashBtn.destroy();

    // Panel background
    const panel = this.make.graphics({ x: 0, y: 0, add: false });
    panel.fillStyle(0x0a0a1a, 0.88);
    panel.fillRoundedRect(0, 0, 300, 100, 12);
    panel.lineStyle(2, 0x2244aa, 0.9);
    panel.strokeRoundedRect(0, 0, 300, 100, 12);
    panel.generateTexture('panel', 300, 100);
    panel.destroy();

    // Star texture (for legendary glow)
    const star = this.make.graphics({ x: 0, y: 0, add: false });
    star.fillStyle(0xffffff, 1);
    const sp = [];
    for (let i = 0; i < 10; i++) {
      const angle = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? 8 : 3;
      sp.push({ x: 8 + Math.cos(angle) * r, y: 8 + Math.sin(angle) * r });
    }
    star.fillPoints(sp, true);
    star.generateTexture('star', 16, 16);
    star.destroy();
  }

  // ── Particles ─────────────────────────────────────────────────────────────

  _createParticleTextures() {
    // Hit spark
    const spark = this.make.graphics({ x: 0, y: 0, add: false });
    spark.fillStyle(0xffcc00, 1);
    spark.fillRect(0, 2, 12, 4);
    spark.fillRect(2, 0, 4, 12);
    spark.generateTexture('spark', 12, 12);
    spark.destroy();

    // Crystal shard (dropped crystal particles)
    const shard = this.make.graphics({ x: 0, y: 0, add: false });
    shard.fillStyle(0x00ffcc, 1);
    shard.fillTriangle(4, 0, 8, 8, 0, 8);
    shard.generateTexture('shard', 8, 8);
    shard.destroy();

    // Dash trail particle
    const trail = this.make.graphics({ x: 0, y: 0, add: false });
    trail.fillStyle(0xffffff, 1);
    trail.fillCircle(4, 4, 4);
    trail.generateTexture('trail', 8, 8);
    trail.destroy();

    // Blood/damage splat
    const splat = this.make.graphics({ x: 0, y: 0, add: false });
    splat.fillStyle(0xff2200, 1);
    splat.fillCircle(5, 5, 5);
    splat.generateTexture('splat', 10, 10);
    splat.destroy();

    // Zone warning particle
    const warn = this.make.graphics({ x: 0, y: 0, add: false });
    warn.fillStyle(0xff4400, 0.8);
    warn.fillCircle(4, 4, 4);
    warn.generateTexture('zone_particle', 8, 8);
    warn.destroy();
  }
}
