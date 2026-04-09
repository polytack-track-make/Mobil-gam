/**
 * HUD — All in-game UI: health, ammo, crystals, zone timer, minimap, kill feed.
 * All elements use setScrollFactor(0) to stay fixed on screen.
 */

const FONT_MAIN  = '"Arial Black", Impact, sans-serif';
const FONT_BODY  = 'Arial, sans-serif';
const DEPTH      = 200;

export default class HUD {
  /**
   * @param {Phaser.Scene} scene
   * @param {import('../entities/Player').default} player
   */
  constructor(scene, player) {
    this.scene  = scene;
    this.player = player;
    this.W      = scene.scale.width;
    this.H      = scene.scale.height;

    this._killFeed = [];      // array of { text, timer }
    this._prevHp   = player.hp;
    this._prevAmmo = player.ammo;

    this._build();
  }

  _build() {
    this._buildHealthBar();
    this._buildAmmoIndicator();
    this._buildCrystalCounter();
    this._buildZoneTimer();
    this._buildPlayerCount();
    this._buildKillFeed();
    this._buildMinimap();
    this._buildZoneWarning();
    this._buildCrystalWinBar();
  }

  // ── Health bar ─────────────────────────────────────────────────────────────

  _buildHealthBar() {
    const x = 20;
    const y = this.H - 54;

    this._hpBg = this.scene.add.graphics()
      .setScrollFactor(0)
      .setDepth(DEPTH);
    this._hpBg.fillStyle(0x000000, 0.55);
    this._hpBg.fillRoundedRect(x, y, 130, 18, 9);

    this._hpFill = this.scene.add.graphics()
      .setScrollFactor(0)
      .setDepth(DEPTH + 1);

    this._hpIcon = this.scene.add.text(x + 4, y + 1, '♥', {
      fontSize: '13px', color: '#ff4466',
    }).setScrollFactor(0).setDepth(DEPTH + 2);

    this._hpText = this.scene.add.text(x + 20, y + 2, '100', {
      fontSize: '12px', color: '#ffffff', fontFamily: FONT_MAIN,
    }).setScrollFactor(0).setDepth(DEPTH + 2);

    this._drawHealthFill(this.player.hp, this.player.maxHp);
  }

  _drawHealthFill(hp, maxHp) {
    const x = 20;
    const y = this.H - 54;
    const pct = Phaser.Math.Clamp(hp / maxHp, 0, 1);
    const w   = Math.max(0, 116 * pct);

    const col = pct > 0.55 ? 0x44ee44
              : pct > 0.25  ? 0xffaa00
              :                0xff2222;

    this._hpFill.clear();
    if (w > 0) {
      this._hpFill.fillStyle(col, 1);
      this._hpFill.fillRoundedRect(x + 2, y + 2, w, 14, 7);
      this._hpFill.fillStyle(0xffffff, 0.25);
      this._hpFill.fillRoundedRect(x + 2, y + 2, w, 6, { tl: 7, tr: 7, bl: 0, br: 0 });
    }

    this._hpText.setText(Math.ceil(hp).toString());
  }

  // ── Ammo ──────────────────────────────────────────────────────────────────

  _buildAmmoIndicator() {
    const y   = this.H - 28;
    const max = 3;

    this._ammoLabel = this.scene.add.text(20, y, 'AMMO', {
      fontSize: '9px', color: '#aabbcc', fontFamily: FONT_BODY,
    }).setScrollFactor(0).setDepth(DEPTH + 1);

    this._ammoIcons = [];
    for (let i = 0; i < max; i++) {
      const icon = this.scene.add.image(46 + i * 22, y + 2, 'ammo_full')
        .setScale(0.85)
        .setScrollFactor(0)
        .setDepth(DEPTH + 1);
      this._ammoIcons.push(icon);
    }

    this._reloadBar   = this.scene.add.graphics().setScrollFactor(0).setDepth(DEPTH + 1);
    this._reloadLabel = this.scene.add.text(20, y - 14, '', {
      fontSize: '10px', color: '#ffcc44', fontFamily: FONT_BODY,
    }).setScrollFactor(0).setDepth(DEPTH + 1);
  }

  _updateAmmo(ammo, maxAmmo, reloadPct) {
    this._ammoIcons.forEach((icon, i) => {
      icon.setTexture(i < ammo ? 'ammo_full' : 'ammo_empty');
      icon.setAlpha(i < ammo ? 1 : 0.4);
    });

    this._reloadBar.clear();
    if (reloadPct > 0 && reloadPct < 1 && ammo < maxAmmo) {
      const bx = 20;
      const by = this.H - 42;
      this._reloadBar.fillStyle(0x222233, 0.8);
      this._reloadBar.fillRoundedRect(bx, by, 96, 8, 4);
      this._reloadBar.fillStyle(0xffcc44, 1);
      this._reloadBar.fillRoundedRect(bx, by, 96 * reloadPct, 8, 4);
      this._reloadLabel.setText('RELOADING');
    } else {
      this._reloadLabel.setText('');
    }
  }

  // ── Crystal counter ───────────────────────────────────────────────────────

  _buildCrystalCounter() {
    const cx = this.W / 2;

    this._crystalBg = this.scene.add.graphics().setScrollFactor(0).setDepth(DEPTH);
    this._crystalBg.fillStyle(0x000000, 0.55);
    this._crystalBg.fillRoundedRect(cx - 60, 12, 120, 36, 10);

    this._crystalIcon = this.scene.add.image(cx - 28, 30, 'crystal')
      .setScale(0.9)
      .setScrollFactor(0)
      .setDepth(DEPTH + 1);

    this._crystalText = this.scene.add.text(cx - 10, 15, '0 / 10', {
      fontSize: '18px', fontFamily: FONT_MAIN, color: '#00ffcc',
      stroke: '#004433', strokeThickness: 3,
    }).setScrollFactor(0).setDepth(DEPTH + 1);

    this._crystalLabel = this.scene.add.text(cx - 10, 34, 'CRYSTALS', {
      fontSize: '9px', fontFamily: FONT_BODY, color: '#55ccaa',
    }).setScrollFactor(0).setDepth(DEPTH + 1);
  }

  // ── Zone timer ────────────────────────────────────────────────────────────

  _buildZoneTimer() {
    this._zoneBg = this.scene.add.graphics().setScrollFactor(0).setDepth(DEPTH);
    this._zoneBg.fillStyle(0x000000, 0.55);
    this._zoneBg.fillRoundedRect(this.W - 130, 12, 118, 36, 10);

    this._zoneText = this.scene.add.text(this.W - 72, 15, '3:00', {
      fontSize: '20px', fontFamily: FONT_MAIN, color: '#ffffff',
      stroke: '#224466', strokeThickness: 3,
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(DEPTH + 1);

    this._zoneLabel = this.scene.add.text(this.W - 72, 34, 'TIME', {
      fontSize: '9px', fontFamily: FONT_BODY, color: '#aabbcc',
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(DEPTH + 1);

    this._zoneShrinkLabel = this.scene.add.text(this.W - 72, 50, '', {
      fontSize: '9px', fontFamily: FONT_BODY, color: '#ff6600',
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(DEPTH + 1);
  }

  // ── Player count ──────────────────────────────────────────────────────────

  _buildPlayerCount() {
    this._playerCountBg = this.scene.add.graphics().setScrollFactor(0).setDepth(DEPTH);
    this._playerCountBg.fillStyle(0x000000, 0.55);
    this._playerCountBg.fillRoundedRect(this.W - 130, 56, 118, 26, 8);

    this._playerCountText = this.scene.add.text(this.W - 72, 62, '🎮 8 alive', {
      fontSize: '12px', fontFamily: FONT_BODY, color: '#ccddee',
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(DEPTH + 1);
  }

  // ── Kill feed ─────────────────────────────────────────────────────────────

  _buildKillFeed() {
    this._killFeedContainer = this.scene.add.container(this.W - 260, 90)
      .setScrollFactor(0)
      .setDepth(DEPTH + 2);
  }

  addKillEntry(killerName, victimName, killerColor, victimColor) {
    const y = this._killFeed.length * 22;

    const bg = this.scene.add.graphics();
    bg.fillStyle(0x000000, 0.5);
    bg.fillRoundedRect(0, 0, 240, 20, 6);

    const txt = this.scene.add.text(6, 2, `${killerName} ✖ ${victimName}`, {
      fontSize: '11px', fontFamily: FONT_BODY, color: '#ffffff',
    });

    const entry = this.scene.add.container(0, y, [bg, txt]);
    this._killFeedContainer.add(entry);

    const obj = { container: entry, timer: 4000 };
    this._killFeed.push(obj);

    // Fade out after timer
    this.scene.tweens.add({
      targets: entry,
      alpha: { from: 1, to: 0 },
      delay: 3200,
      duration: 800,
      onComplete: () => {
        entry.destroy();
        this._killFeed = this._killFeed.filter(k => k !== obj);
        this._repositionKillFeed();
      },
    });
  }

  _repositionKillFeed() {
    this._killFeed.forEach((k, i) => {
      this.scene.tweens.add({
        targets: k.container,
        y: i * 22,
        duration: 150,
        ease: 'Sine.out',
      });
    });
  }

  // ── Minimap ───────────────────────────────────────────────────────────────

  _buildMinimap() {
    const SIZE  = 100;
    const PAD   = 12;
    const bx    = PAD;
    const by    = this.H - SIZE - PAD - 60;

    this._minimapBg = this.scene.add.graphics().setScrollFactor(0).setDepth(DEPTH);
    this._minimapBg.fillStyle(0x000000, 0.55);
    this._minimapBg.fillRoundedRect(bx, by, SIZE, SIZE, 8);
    this._minimapBg.lineStyle(1.5, 0x334455, 0.9);
    this._minimapBg.strokeRoundedRect(bx, by, SIZE, SIZE, 8);

    this._minimapDots = this.scene.add.graphics().setScrollFactor(0).setDepth(DEPTH + 1);

    this._mmX = bx;
    this._mmY = by;
    this._mmSize = SIZE;
  }

  _updateMinimap(players, crystals, worldW, worldH, zoneCenter, zoneRadius) {
    this._minimapDots.clear();

    const toMM = (wx, wy) => ({
      x: this._mmX + (wx / worldW) * this._mmSize,
      y: this._mmY + (wy / worldH) * this._mmSize,
    });

    // Zone circle
    if (zoneCenter && zoneRadius) {
      const zc = toMM(zoneCenter.x, zoneCenter.y);
      const zr = (zoneRadius / worldW) * this._mmSize;
      this._minimapDots.lineStyle(1, 0xff2200, 0.7);
      this._minimapDots.strokeCircle(zc.x, zc.y, zr);
    }

    // Crystals
    crystals.forEach(c => {
      const p = toMM(c.x, c.y);
      this._minimapDots.fillStyle(0x00ffcc, 0.9);
      this._minimapDots.fillRect(p.x - 2, p.y - 2, 4, 4);
    });

    // Other players (red)
    players.forEach(pl => {
      if (pl.isDead) return;
      const p = toMM(pl.x, pl.y);
      this._minimapDots.fillStyle(pl.isLocal ? 0x4488ff : 0xff4444, 1);
      this._minimapDots.fillCircle(p.x, p.y, pl.isLocal ? 3.5 : 2.5);
    });
  }

  // ── Zone warning overlay ──────────────────────────────────────────────────

  _buildZoneWarning() {
    this._zoneWarning = this.scene.add.text(this.W / 2, this.H / 2 + 80, '', {
      fontSize: '24px',
      fontFamily: FONT_MAIN,
      color: '#ff4400',
      stroke: '#000000',
      strokeThickness: 5,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH + 5).setAlpha(0);
  }

  showZoneWarning(show) {
    const target = show ? 1 : 0;
    if (this._zoneWarning.alpha === target) return;
    this.scene.tweens.add({
      targets: this._zoneWarning,
      alpha: target,
      duration: 400,
    });
    if (show) {
      this._zoneWarning.setText('⚠ GET IN THE ZONE!');
      this.scene.tweens.add({
        targets: this._zoneWarning,
        scaleX: { from: 1, to: 1.05 },
        scaleY: { from: 1, to: 1.05 },
        yoyo: true,
        repeat: -1,
        duration: 600,
      });
    }
  }

  // ── Crystal win progress bar ───────────────────────────────────────────────

  _buildCrystalWinBar() {
    this._winBarBg = this.scene.add.graphics().setScrollFactor(0).setDepth(DEPTH);
    this._winBarFill = this.scene.add.graphics().setScrollFactor(0).setDepth(DEPTH + 1);
    this._winBarText = this.scene.add.text(this.W / 2, 58, '', {
      fontSize: '10px', fontFamily: FONT_BODY, color: '#00ffcc',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(DEPTH + 2);

    this._winBarVisible = false;
  }

  showCrystalWinBar(holdPct) {
    if (!this._winBarVisible) {
      this._winBarBg.clear();
      this._winBarBg.fillStyle(0x000000, 0.6);
      this._winBarBg.fillRoundedRect(this.W / 2 - 80, 54, 160, 12, 6);
      this._winBarVisible = true;
    }

    this._winBarFill.clear();
    this._winBarFill.fillStyle(0x00ffcc, 1);
    this._winBarFill.fillRoundedRect(this.W / 2 - 78, 56, 156 * holdPct, 8, 4);
    this._winBarText.setText(`Hold to win: ${Math.ceil(holdPct * 15)}s`);
  }

  hideCrystalWinBar() {
    if (!this._winBarVisible) return;
    this._winBarBg.clear();
    this._winBarFill.clear();
    this._winBarText.setText('');
    this._winBarVisible = false;
  }

  // ── Main update ───────────────────────────────────────────────────────────

  update(dt, gameState) {
    if (!gameState) return;

    const { player, players, crystals, timeLeft, zoneShrinking,
            zoneCenter, zoneRadius, worldW, worldH } = gameState;

    // Health
    if (player.hp !== this._prevHp) {
      this._drawHealthFill(player.hp, player.maxHp);
      this._prevHp = player.hp;
    }

    // Ammo
    this._updateAmmo(player.ammo, player.maxAmmo, player.reloadPct);

    // Crystals
    this._crystalText.setText(`${player.crystals} / 10`);

    // Timer
    const mins = Math.floor(timeLeft / 60000);
    const secs = Math.floor((timeLeft % 60000) / 1000);
    this._zoneText.setText(`${mins}:${secs.toString().padStart(2, '0')}`);
    this._zoneShrinkLabel.setText(zoneShrinking ? '⚡ ZONE SHRINKING' : '');

    // Player count
    const alive = players.filter(p => !p.isDead).length;
    this._playerCountText.setText(`👤 ${alive} alive`);

    // Minimap
    this._updateMinimap(players, crystals, worldW, worldH, zoneCenter, zoneRadius);

    // Zone warning
    this.showZoneWarning(player.outsideZone);
  }
}
