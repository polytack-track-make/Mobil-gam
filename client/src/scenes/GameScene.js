/**
 * GameScene — The main game.
 * Handles the map, physics groups, game loop, zone, win/lose logic,
 * both keyboard/mouse and touch (joystick) controls.
 */

import Player  from '../entities/Player.js';
import Bot     from '../entities/Bot.js';
import Bullet  from '../entities/Bullet.js';
import Crystal from '../entities/Crystal.js';
import Joystick from '../ui/Joystick.js';
import HUD     from '../ui/HUD.js';

// ── Map definition ────────────────────────────────────────────────────────────
// 0 = grass, 1 = wall, 2 = water
// 50×50 tiles, each 64px → 3200×3200 world
const MAP_W = 50;
const MAP_H = 50;

function generateMap() {
  const map = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(0));

  // Border walls
  for (let x = 0; x < MAP_W; x++) {
    map[0][x] = 1; map[MAP_H - 1][x] = 1;
  }
  for (let y = 0; y < MAP_H; y++) {
    map[y][0] = 1; map[y][MAP_W - 1] = 1;
  }

  // Symmetric wall clusters (hand-crafted feel)
  const blocks = [
    // Four corner rooms
    [3, 3, 8, 3], [38, 3, 8, 3], [3, 44, 8, 3], [38, 44, 8, 3],
    // Side corridors
    [1,  20, 4, 10], [45, 20, 4, 10],
    [20, 1,  10, 4], [20, 45, 10, 4],
    // Center pillars
    [22, 22, 6, 6],
    // Mid-field cover
    [10, 12, 4, 2], [36, 12, 4, 2],
    [10, 36, 4, 2], [36, 36, 4, 2],
    [12, 22, 2, 6], [36, 22, 2, 6],
    // Diagonal cover near center
    [17, 17, 3, 3], [30, 17, 3, 3],
    [17, 30, 3, 3], [30, 30, 3, 3],
  ];

  blocks.forEach(([bx, by, bw, bh]) => {
    for (let y = by; y < by + bh && y < MAP_H; y++) {
      for (let x = bx; x < bx + bw && x < MAP_W; x++) {
        map[y][x] = 1;
      }
    }
  });

  // Water patches
  const waterPatches = [
    [5,  5,  3, 3], [42, 5,  3, 3],
    [5,  42, 3, 3], [42, 42, 3, 3],
    [23, 6,  4, 3], [23, 41, 4, 3],
  ];
  waterPatches.forEach(([bx, by, bw, bh]) => {
    for (let y = by; y < by + bh && y < MAP_H; y++) {
      for (let x = bx; x < bx + bw && x < MAP_W; x++) {
        if (map[y][x] === 0) map[y][x] = 2;
      }
    }
  });

  return map;
}

// Crystal spawn positions (center region, between walls)
const CRYSTAL_SPAWNS = [
  [25, 25], [23, 23], [27, 23], [23, 27], [27, 27],
  [21, 25], [29, 25], [25, 21], [25, 29],
  [19, 20], [31, 20], [19, 30], [31, 30],
  [22, 15], [28, 15], [22, 35], [28, 35],
  [15, 22], [35, 22], [15, 28], [35, 28],
];

// Player spawn points (near edges, safe from walls)
const PLAYER_SPAWNS = [
  { x: 3, y: 3 }, { x: 25, y: 2 }, { x: 46, y: 3 },
  { x: 2, y: 25 }, { x: 47, y: 25 },
  { x: 3, y: 46 }, { x: 25, y: 47 }, { x: 46, y: 46 },
];

// ─────────────────────────────────────────────────────────────────────────────

export default class GameScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GameScene' });
  }

  // ── init (called by MenuScene with config) ────────────────────────────────

  init(data) {
    this._skinId    = data?.skinId    || 'default';
    this._playerName = data?.playerName || 'You';
    this._botCount  = data?.botCount  ?? 5;
    this._difficulty = data?.difficulty || 'medium';
  }

  // ── create ─────────────────────────────────────────────────────────────────

  create() {
    const WW = MAP_W * 64;
    const WH = MAP_H * 64;

    this._worldW = WW;
    this._worldH = WH;

    // Game state
    this._running     = false;
    this._timeLeft    = 180_000;    // 3 minutes
    this._zoneCx      = WW / 2;
    this._zoneCy      = WH / 2;
    this._zoneRadius  = 1500;
    this._zoneFinal   = 380;
    this._zoneShrinking = false;
    this._zoneStart   = 30_000;     // zone starts shrinking at 30s
    this._zoneDuration = 75_000;
    this._zoneDamageTick = 0;
    this._winState    = null;
    this._gameOver    = false;

    // Physics world bounds
    this.physics.world.setBounds(0, 0, WW, WH);

    // ── Build map ─────────────────────────────────────────────────────────
    this._buildMap();

    // ── Camera ────────────────────────────────────────────────────────────
    this.cameras.main.setBounds(0, 0, WW, WH);
    this.cameras.main.setZoom(1.1);

    // ── Physics groups ────────────────────────────────────────────────────
    this._bullets  = this.physics.add.group({
      classType: Bullet,
      maxSize: 80,
      runChildUpdate: true,
    });

    this._crystalGroup = this.physics.add.staticGroup();

    // ── Spawn player ──────────────────────────────────────────────────────
    const sp = PLAYER_SPAWNS[0];
    this._player = new Player(
      this,
      sp.x * 64 + 32,
      sp.y * 64 + 32,
      this._skinId,
      this._playerName,
      true,
    );
    this.cameras.main.startFollow(this._player, true, 0.08, 0.08);

    // ── Spawn bots ────────────────────────────────────────────────────────
    this._bots = [];
    for (let i = 0; i < this._botCount; i++) {
      const bsp = PLAYER_SPAWNS[(i + 1) % PLAYER_SPAWNS.length];
      const bot = new Bot(this, bsp.x * 64 + 32, bsp.y * 64 + 32, this._difficulty);
      this._bots.push(bot);
    }

    // All entities (player + bots)
    this._allPlayers = [this._player, ...this._bots];

    // ── Spawn crystals ────────────────────────────────────────────────────
    this._crystals = [];
    CRYSTAL_SPAWNS.slice(0, 15).forEach(([cx, cy]) => {
      const c = new Crystal(this, cx * 64 + 32, cy * 64 + 32);
      this._crystals.push(c);
      this._crystalGroup.add(c, true);
    });

    // ── Controls ──────────────────────────────────────────────────────────
    this._keys = this.input.keyboard.addKeys({
      up:    Phaser.Input.Keyboard.KeyCodes.W,
      down:  Phaser.Input.Keyboard.KeyCodes.S,
      left:  Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
      dash:  Phaser.Input.Keyboard.KeyCodes.SPACE,
      shoot: Phaser.Input.Keyboard.KeyCodes.F,
    });

    this._joystick = new Joystick(this, { baseRadius: 55, thumbRadius: 28 });
    this._setupTouchControls();

    // ── HUD ───────────────────────────────────────────────────────────────
    this._hud = new HUD(this, this._player);

    // ── Colliders ─────────────────────────────────────────────────────────
    this._setupColliders();

    // ── Zone visual ───────────────────────────────────────────────────────
    this._buildZoneVisual();

    // ── Countdown ─────────────────────────────────────────────────────────
    this._showCountdown();
  }

  // ── Map building ──────────────────────────────────────────────────────────

  _buildMap() {
    const map    = generateMap();
    const ts     = 64;

    // Static group for walls (for physics collisions)
    this._walls = this.physics.add.staticGroup();

    // Background: fill entire world with grass
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const tile = map[y][x];
        const wx   = x * ts;
        const wy   = y * ts;

        if (tile === 0) {
          this.add.image(wx + ts / 2, wy + ts / 2, 'tile_grass').setDepth(0);
        } else if (tile === 1) {
          this.add.image(wx + ts / 2, wy + ts / 2, 'tile_wall').setDepth(1);
          // Static physics body for wall collision
          const wallBody = this.physics.add.staticImage(wx + ts / 2, wy + ts / 2, 'tile_wall')
            .setDepth(1)
            .setAlpha(0);  // invisible (visual is above)
          this._walls.add(wallBody);
        } else if (tile === 2) {
          this.add.image(wx + ts / 2, wy + ts / 2, 'tile_water').setDepth(0);
          // Water damages players (handled in update)
        }
      }
    }

    // Store map reference for zone/water checks
    this._map = map;
  }

  // ── Zone visual ──────────────────────────────────────────────────────────

  _buildZoneVisual() {
    // Danger zone: render as overlay outside the safe circle
    // We use a Graphics object that we redraw each frame
    this._zoneGraphics = this.add.graphics().setDepth(5);
    this._zonePulseGraphics = this.add.graphics().setDepth(6);

    // Warning particles at zone edge
    this._zoneParticles = this.add.particles(0, 0, 'zone_particle', {
      lifespan: 1000,
      speed: { min: 20, max: 80 },
      scale: { start: 1, end: 0 },
      alpha: { start: 0.8, end: 0 },
      quantity: 0,  // emitter off until zone shrinks
      depth: 7,
      blendMode: 'ADD',
    });

    this._drawZone();
  }

  _drawZone() {
    const { _zoneCx: cx, _zoneCy: cy, _zoneRadius: r } = this;
    const WW = this._worldW;
    const WH = this._worldH;

    this._zoneGraphics.clear();

    // Fill entire world red, then punch out the safe circle
    this._zoneGraphics.fillStyle(0xff0000, 0.22);
    this._zoneGraphics.fillRect(0, 0, WW, WH);

    // Clear the safe zone (additive punch-out using negative fill — use masking)
    // Phaser workaround: draw safe zone as opaque (same as background tone)
    // We use a render texture mask approach
    this._zoneGraphics.fillStyle(0x000000, 0);    // transparent = mask clear

    // Draw the zone border ring
    this._zonePulseGraphics.clear();
    const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 300);
    this._zonePulseGraphics.lineStyle(6 + pulse * 4, 0xff4400, 0.7 + pulse * 0.3);
    this._zonePulseGraphics.strokeCircle(cx, cy, r);

    // Inner warning ring
    this._zonePulseGraphics.lineStyle(2, 0xff8800, 0.4);
    this._zonePulseGraphics.strokeCircle(cx, cy, r - 30);
  }

  // ── Touch controls ────────────────────────────────────────────────────────

  _setupTouchControls() {
    const W = this.scale.width;
    const H = this.scale.height;

    // Shoot button (right side)
    this._shootBtn = this.add.image(W - 80, H - 80, 'btn_shoot')
      .setScrollFactor(0)
      .setDepth(150)
      .setInteractive()
      .setAlpha(0.85);

    this._shootBtn.on('pointerdown', () => this._handleShoot());

    // Dash button (right side, above shoot)
    this._dashBtn = this.add.image(W - 155, H - 80, 'btn_dash')
      .setScrollFactor(0)
      .setDepth(150)
      .setInteractive()
      .setAlpha(0.85);

    this._dashBtn.on('pointerdown', () => {
      if (this._player.canDash) this._player.dash();
    });

    // Right-half drag for aiming (mouse + touch)
    this._aimPointer = null;
    this._aimActive  = false;
    this._aimX = 0;
    this._aimY = 0;

    this.input.on('pointerdown', (ptr) => {
      if (ptr.x > W * 0.5) {
        this._aimActive = true;
        this._aimPointer = ptr.id;
      }
    });

    this.input.on('pointermove', (ptr) => {
      if (ptr.id === this._aimPointer && this._aimActive) {
        // Convert screen pointer to world coords for aiming
        const worldPt = this.cameras.main.getWorldPoint(ptr.x, ptr.y);
        this._player.aimAt(worldPt.x, worldPt.y);
        this._aimX = worldPt.x;
        this._aimY = worldPt.y;
      }
    });

    this.input.on('pointerup', (ptr) => {
      if (ptr.id === this._aimPointer) {
        this._aimActive = false;
        this._aimPointer = null;
      }
    });
  }

  // ── Colliders ────────────────────────────────────────────────────────────

  _setupColliders() {
    // Player ↔ walls
    this.physics.add.collider(this._player, this._walls);
    this._bots.forEach(b => this.physics.add.collider(b, this._walls));

    // Player ↔ Player (soft push)
    this.physics.add.collider(this._player, this._bots);
    this.physics.add.collider(this._bots,   this._bots);

    // Bullets ↔ walls → destroy bullet
    this.physics.add.collider(this._bullets, this._walls, (bullet) => {
      bullet.hit(this);
    });

    // Bullets ↔ player → take damage
    this.physics.add.overlap(this._bullets, this._player, (player, bullet) => {
      if (!bullet.active || bullet.ownerId === player.id) return;
      bullet.hit(this);
      const killed = player.takeDamage(bullet.damage, bullet.ownerId);
      if (killed) this._handlePlayerKilled(player, bullet.ownerId);
    });

    // Bullets ↔ bots
    this._bots.forEach(bot => {
      this.physics.add.overlap(this._bullets, bot, (b, bullet) => {
        if (!bullet.active || bullet.ownerId === b.id) return;
        bullet.hit(this);
        const killed = b.takeDamage(bullet.damage, bullet.ownerId);
        if (killed) this._handlePlayerKilled(b, bullet.ownerId);
      });
    });

    // Player ↔ crystals → pick up
    this.physics.add.overlap(this._player, this._crystalGroup, (player, crystal) => {
      if (!crystal.visible || crystal.carriedBy) return;
      crystal.collect(player);
      player.addCrystal();
      this._showPickupText(crystal.x, crystal.y, '+1 💎');
    });

    this._bots.forEach(bot => {
      this.physics.add.overlap(bot, this._crystalGroup, (b, crystal) => {
        if (!crystal.visible || crystal.carriedBy) return;
        crystal.collect(b);
        b.addCrystal();
      });
    });
  }

  // ── Countdown then start ──────────────────────────────────────────────────

  _showCountdown() {
    const W = this.scale.width;
    const H = this.scale.height;

    const overlay = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6)
      .setScrollFactor(0)
      .setDepth(300);

    const txt = this.add.text(W / 2, H / 2, '3', {
      fontSize: '96px',
      fontFamily: '"Arial Black", sans-serif',
      color: '#ffffff',
      stroke: '#4488ff',
      strokeThickness: 8,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(301);

    let count = 3;
    const tick = () => {
      this.tweens.add({
        targets: txt,
        scaleX: { from: 1.5, to: 1 },
        scaleY: { from: 1.5, to: 1 },
        alpha:  { from: 1,   to: 0.5 },
        duration: 800,
        ease: 'Cubic.out',
      });
      count--;
      if (count > 0) {
        txt.setText(count.toString());
        this.time.delayedCall(1000, tick);
      } else {
        txt.setText('GO!').setColor('#00ffcc');
        this.tweens.add({
          targets: [overlay, txt],
          alpha: 0,
          delay: 600,
          duration: 400,
          onComplete: () => {
            overlay.destroy();
            txt.destroy();
            this._running = true;
          },
        });
      }
    };
    this.time.delayedCall(400, tick);
  }

  // ── Shoot helper ──────────────────────────────────────────────────────────

  _handleShoot() {
    const data = this._player.tryShoot();
    if (!data) return;
    this._spawnBullet(data);
  }

  _spawnBullet(data) {
    const bullet = this._bullets.get(data.x, data.y);
    if (!bullet) return;
    bullet.fire(data.x, data.y, data.angle, data.ownerId, 700, 25, 1500, data.skinId);
  }

  _handleBotShoot(bot) {
    const data = bot.tryShoot();
    if (!data) return;
    this._spawnBullet(data);
  }

  _handleBotDash(bot) {
    bot.dash();
  }

  // ── Kill handling ─────────────────────────────────────────────────────────

  _handlePlayerKilled(victim, killerId) {
    // Drop crystals
    const dropped = victim.dropCrystals();
    for (let i = 0; i < dropped; i++) {
      const nearby = this._crystals.find(c => !c.visible && !c.carriedBy);
      if (nearby) {
        const ox = (Math.random() - 0.5) * 80;
        const oy = (Math.random() - 0.5) * 80;
        nearby.drop(victim.x + ox, victim.y + oy);
      }
    }

    // Kill feed
    const killer = this._allPlayers.find(p => p.id === killerId);
    if (killer) {
      killer.kills++;
      this._hud.addKillEntry(killer.name, victim.name);
    }

    // Show big message if local player died
    if (victim.isLocal) {
      this._showDeathScreen();
    } else if (victim.isLocal === false) {
      this._showPickupText(victim.x, victim.y - 20, '💀 Eliminated!', 0xff4444);
    }

    // Check win condition
    this._checkWinCondition();
  }

  _showDeathScreen() {
    const W = this.scale.width;
    const H = this.scale.height;

    // Can still spectate for 3 seconds, then show results
    const msg = this.add.text(W / 2, H / 2, 'YOU WERE ELIMINATED', {
      fontSize: '42px',
      fontFamily: '"Arial Black", sans-serif',
      color: '#ff4444',
      stroke: '#000000',
      strokeThickness: 6,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(290).setAlpha(0);

    this.tweens.add({ targets: msg, alpha: 1, duration: 500 });
    this.time.delayedCall(3000, () => this._endGame('defeat'));
  }

  // ── Zone update ───────────────────────────────────────────────────────────

  _updateZone(dt) {
    const elapsed = 180_000 - this._timeLeft;

    if (elapsed >= this._zoneStart) {
      this._zoneShrinking = true;
      const shrinkPct = Math.min((elapsed - this._zoneStart) / this._zoneDuration, 1);
      this._zoneRadius = Phaser.Math.Linear(1500, this._zoneFinal, shrinkPct);

      // Spawn zone particles at edge
      if (Math.random() < 0.3) {
        const angle = Math.random() * Math.PI * 2;
        this._zoneParticles.emitParticleAt(
          this._zoneCx + Math.cos(angle) * this._zoneRadius,
          this._zoneCy + Math.sin(angle) * this._zoneRadius,
          3,
        );
      }
    }

    // Zone damage tick
    this._zoneDamageTick += dt;
    if (this._zoneDamageTick >= 250) {
      this._zoneDamageTick = 0;
      this._allPlayers.forEach(p => {
        if (p.isDead) return;
        const d = Phaser.Math.Distance.Between(p.x, p.y, this._zoneCx, this._zoneCy);
        if (d > this._zoneRadius) {
          p.outsideZone = true;
          p.takeDamage(3, 'zone');
        } else {
          p.outsideZone = false;
        }
      });
    }

    this._drawZone();
  }

  // ── Water check ───────────────────────────────────────────────────────────

  _updateWater(dt) {
    // Damage players standing in water
    this._allPlayers.forEach(p => {
      if (p.isDead) return;
      const tx = Math.floor(p.x / 64);
      const ty = Math.floor(p.y / 64);
      if (this._map[ty]?.[tx] === 2) {
        p.takeDamage(2 * (dt / 250), 'water');
      }
    });
  }

  // ── Win condition ─────────────────────────────────────────────────────────

  _checkWinCondition() {
    const living = this._allPlayers.filter(p => !p.isDead);

    // Last player standing
    if (living.length === 1) {
      const winner = living[0];
      if (winner.isLocal) {
        this._endGame('win_last');
      } else {
        this._endGame('defeat');
      }
      return;
    }

    if (living.length === 0) {
      this._endGame('draw');
      return;
    }
  }

  _updateCrystalWin(dt) {
    // Check if any player has 10 crystals
    this._allPlayers.forEach(p => {
      if (p.isDead || p.crystals < 10) return;

      if (!p._holdStart) {
        p._holdStart = this.time.now;
      }

      const held = this.time.now - p._holdStart;
      const pct  = Math.min(held / 15000, 1);

      if (p.isLocal) {
        this._hud.showCrystalWinBar(pct);
        p.updateWinHoldArc(pct);
      }

      if (pct >= 1) {
        this._endGame(p.isLocal ? 'win_crystal' : 'defeat');
      }
    });

    // Reset hold if crystals drop below 10
    this._allPlayers.forEach(p => {
      if (p.crystals < 10 && p._holdStart) {
        p._holdStart = null;
        if (p.isLocal) {
          this._hud.hideCrystalWinBar();
          p.updateWinHoldArc(0);
        }
      }
    });
  }

  // ── End game ──────────────────────────────────────────────────────────────

  _endGame(result) {
    if (this._gameOver) return;
    this._gameOver = true;
    this._running  = false;

    // Brief pause then show results
    this.time.delayedCall(1200, () => {
      this.scene.start('MenuScene', {
        fromGame: true,
        result,
        kills:    this._player.kills,
        crystals: this._player.crystals,
      });
    });
  }

  // ── Keyboard / Mouse input ────────────────────────────────────────────────

  _handleDesktopInput() {
    const { up, down, left, right, dash, shoot } = this._keys;
    const player = this._player;

    let dx = 0, dy = 0;
    if (left.isDown)  dx -= 1;
    if (right.isDown) dx += 1;
    if (up.isDown)    dy -= 1;
    if (down.isDown)  dy += 1;

    if (dx !== 0 || dy !== 0) {
      player.move(dx, dy);
    } else {
      player.stop();
    }

    // Aim at mouse cursor
    const worldPt = this.input.activePointer.positionToCamera(this.cameras.main);
    player.aimAt(worldPt.x, worldPt.y);

    // Shoot on left click or F key
    if (Phaser.Input.Keyboard.JustDown(shoot)) this._handleShoot();
    if (this.input.activePointer.isDown && this.input.activePointer.x > this.scale.width * 0.3) {
      // Rate-limit click shooting
      if (!this._clickShootCd || this.time.now > this._clickShootCd) {
        this._handleShoot();
        this._clickShootCd = this.time.now + 250;
      }
    }

    if (Phaser.Input.Keyboard.JustDown(dash) && player.canDash) player.dash();
  }

  _handleMobileInput() {
    const vec = this._joystick.getVector();
    if (vec.magnitude > 0) {
      this._player.move(vec.x, vec.y);
      // Auto-aim in movement direction when joystick active
      if (!this._aimActive) {
        this._player.aimAngleDirect(Math.atan2(vec.y, vec.x));
      }
    } else {
      this._player.stop();
    }
  }

  // ── Utility ───────────────────────────────────────────────────────────────

  _showPickupText(x, y, text, color = 0x00ffcc) {
    const t = this.add.text(x, y, text, {
      fontSize: '16px',
      fontFamily: '"Arial Black", sans-serif',
      color: `#${color.toString(16).padStart(6, '0')}`,
      stroke: '#000000',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(100);

    this.tweens.add({
      targets: t,
      y: y - 50,
      alpha: { from: 1, to: 0 },
      duration: 1000,
      ease: 'Cubic.out',
      onComplete: () => t.destroy(),
    });
  }

  // ── update ────────────────────────────────────────────────────────────────

  update(time, dt) {
    if (!this._running || this._gameOver) return;

    this._timeLeft -= dt;

    if (this._timeLeft <= 0) {
      this._endGame('timeout');
      return;
    }

    // Input
    if (this._joystick.active || this.sys.game.device.input.touch) {
      this._handleMobileInput();
    } else {
      this._handleDesktopInput();
    }
    // Always handle desktop aim + shoot even on mobile (for testing in browser)
    if (!this.sys.game.device.input.touch) {
      this._handleDesktopInput();
    }

    // Player update
    this._player.update(dt);

    // Bot AI update
    const zone = {
      cx: this._zoneCx,
      cy: this._zoneCy,
      radius: this._zoneRadius,
    };
    this._bots.forEach(bot => {
      bot.updateAI(
        dt,
        this._allPlayers,
        this._crystals,
        zone,
        (b) => this._handleBotShoot(b),
        (b) => this._handleBotDash(b),
      );
    });

    // Bullet updates
    this._bullets.getChildren().forEach(b => b.update(dt));

    // Zone update
    this._updateZone(dt);

    // Water damage
    this._updateWater(dt);

    // Crystal win condition
    this._updateCrystalWin(dt);

    // Win/lose check
    this._checkWinCondition();

    // HUD update
    this._hud.update(dt, {
      player: {
        hp:       this._player.hp,
        maxHp:    this._player.maxHp,
        ammo:     this._player.ammo,
        maxAmmo:  this._player.maxAmmo,
        reloadPct: this._player.reloadPct,
        crystals: this._player.crystals,
        outsideZone: this._player.outsideZone,
      },
      players: this._allPlayers.map(p => ({
        x: p.x, y: p.y, isDead: p.isDead, isLocal: p.isLocal,
      })),
      crystals: this._crystals.filter(c => c.visible).map(c => ({ x: c.x, y: c.y })),
      timeLeft: this._timeLeft,
      zoneShrinking: this._zoneShrinking,
      zoneCenter: { x: this._zoneCx, y: this._zoneCy },
      zoneRadius: this._zoneRadius,
      worldW: this._worldW,
      worldH: this._worldH,
    });

    // Dash button visual cooldown
    if (this._dashBtn) {
      const canDash = this._player.canDash;
      this._dashBtn.setAlpha(canDash ? 0.85 : 0.4);
    }
  }
}
