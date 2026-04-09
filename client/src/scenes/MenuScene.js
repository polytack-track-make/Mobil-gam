/**
 * MenuScene — Animated main menu with skin selection, settings, and results screen.
 */

import { SKINS, RARITY } from '../data/skins.js';

const FONT_TITLE = '"Arial Black", Impact, sans-serif';
const FONT_BODY  = 'Arial, sans-serif';

export default class MenuScene extends Phaser.Scene {
  constructor() {
    super({ key: 'MenuScene' });
    this._selectedSkin = 'default';
    this._playerName   = localStorage.getItem('blitz_name') || 'Player';
    this._gems         = parseInt(localStorage.getItem('blitz_gems') || '500', 10);
    this._owned        = JSON.parse(localStorage.getItem('blitz_owned') || '["default","forest","crimson"]');
  }

  init(data) {
    if (data?.fromGame) {
      this._lastResult  = data.result;
      this._lastKills   = data.kills || 0;
      this._lastCrystals = data.crystals || 0;
    }
  }

  create() {
    const W = this.scale.width;
    const H = this.scale.height;

    this._buildAnimatedBackground(W, H);
    this._buildTitle(W);

    if (this._lastResult) {
      this._buildResultsBanner(W, H);
    }

    this._buildSkinCarousel(W, H);
    this._buildNameInput(W, H);
    this._buildPlayButton(W, H);
    this._buildGemCounter(W);
    this._buildSkinStore(W, H);
    this._buildSettingsHint(W, H);
  }

  // ── Animated background ───────────────────────────────────────────────────

  _buildAnimatedBackground(W, H) {
    // Dark gradient background
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x050510, 0x050510, 0x0a0a2a, 0x0a0a2a, 1);
    bg.fillRect(0, 0, W, H);

    // Floating star particles
    this._stars = [];
    for (let i = 0; i < 60; i++) {
      const x    = Math.random() * W;
      const y    = Math.random() * H;
      const size = Math.random() * 2.5 + 0.5;
      const star = this.add.graphics().setDepth(1);
      star.fillStyle(0xffffff, 0.4 + Math.random() * 0.6);
      star.fillCircle(x, y, size);
      this._stars.push({ gfx: star, x, y, speed: 0.2 + Math.random() * 0.8 });

      // Twinkle
      this.tweens.add({
        targets: star,
        alpha: { from: 0.2, to: 1 },
        duration: 800 + Math.random() * 2000,
        yoyo: true,
        repeat: -1,
        delay: Math.random() * 2000,
      });
    }

    // Floating crystals in background
    for (let i = 0; i < 8; i++) {
      const c = this.add.image(
        Math.random() * W,
        Math.random() * H,
        'crystal',
      ).setAlpha(0.08).setScale(1.5 + Math.random() * 2).setDepth(2);

      this.tweens.add({
        targets: c,
        y: `+=${Math.random() * 80 - 40}`,
        rotation: Math.PI * 2,
        duration: 4000 + Math.random() * 4000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });
    }
  }

  // ── Title ─────────────────────────────────────────────────────────────────

  _buildTitle(W) {
    // Glow under title
    const glow = this.add.graphics().setDepth(3);
    glow.fillStyle(0x4488ff, 0.12);
    glow.fillEllipse(W / 2, 90, 600, 100);

    const title = this.add.text(W / 2, 72, 'BLITZ ARENA', {
      fontSize: '60px',
      fontFamily: FONT_TITLE,
      color: '#ffffff',
      stroke: '#1155bb',
      strokeThickness: 10,
      shadow: { offsetX: 4, offsetY: 4, color: '#001133', blur: 12, fill: true },
    }).setOrigin(0.5).setDepth(10);

    // Shimmer animation
    this.tweens.add({
      targets: title,
      scaleX: { from: 1, to: 1.015 },
      scaleY: { from: 1, to: 1.015 },
      duration: 1800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });

    this.add.text(W / 2, 128, 'BATTLE • COLLECT • SURVIVE', {
      fontSize: '13px',
      fontFamily: FONT_BODY,
      color: '#6699cc',
      letterSpacing: 4,
    }).setOrigin(0.5).setDepth(10);
  }

  // ── Results banner ────────────────────────────────────────────────────────

  _buildResultsBanner(W, H) {
    const isWin = this._lastResult?.startsWith('win');
    const color = isWin ? 0x44ee44 : 0xff4444;
    const label = isWin ? '🏆 VICTORY!' : '💀 DEFEATED';

    const banner = this.add.graphics().setDepth(15);
    banner.fillStyle(color, 0.18);
    banner.fillRoundedRect(W / 2 - 220, 150, 440, 60, 12);
    banner.lineStyle(2, color, 0.7);
    banner.strokeRoundedRect(W / 2 - 220, 150, 440, 60, 12);

    this.add.text(W / 2, 168, label, {
      fontSize: '22px', fontFamily: FONT_TITLE,
      color: isWin ? '#44ff88' : '#ff6666',
    }).setOrigin(0.5).setDepth(16);

    this.add.text(W / 2, 193, `Kills: ${this._lastKills}   Crystals: ${this._lastCrystals}`, {
      fontSize: '13px', fontFamily: FONT_BODY, color: '#aabbcc',
    }).setOrigin(0.5).setDepth(16);

    this._lastResult = null;
  }

  // ── Skin carousel ─────────────────────────────────────────────────────────

  _buildSkinCarousel(W, H) {
    const cy = H / 2 - 30;

    // Label
    this.add.text(W / 2, cy - 90, 'SELECT SKIN', {
      fontSize: '12px', fontFamily: FONT_BODY, color: '#6699aa', letterSpacing: 3,
    }).setOrigin(0.5).setDepth(10);

    // Skin preview (large centered character)
    this._skinPreview = this.add.image(W / 2, cy - 20, `skin_${this._selectedSkin}`)
      .setScale(2.5)
      .setDepth(12);

    // Skin name / rarity
    const skinData = SKINS.find(s => s.id === this._selectedSkin);
    const rarityDef = RARITY[skinData?.rarity] || RARITY.FREE;

    this._skinNameText = this.add.text(W / 2, cy + 60, skinData?.name || 'Classic', {
      fontSize: '20px', fontFamily: FONT_TITLE,
      color: `#${rarityDef.color.toString(16).padStart(6, '0')}`,
      stroke: '#000000', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(12);

    this._skinDescText = this.add.text(W / 2, cy + 84, skinData?.description || '', {
      fontSize: '11px', fontFamily: FONT_BODY, color: '#778899',
    }).setOrigin(0.5).setDepth(12);

    this._rarityText = this.add.text(W / 2, cy + 100, rarityDef.label.toUpperCase(), {
      fontSize: '10px', fontFamily: FONT_BODY,
      color: `#${rarityDef.color.toString(16).padStart(6, '0')}`,
      letterSpacing: 3,
    }).setOrigin(0.5).setDepth(12);

    // Preview rotation
    this.tweens.add({
      targets: this._skinPreview,
      scaleX: { from: 2.3, to: 2.5 },
      scaleY: { from: 2.3, to: 2.5 },
      duration: 1200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });

    // Arrow buttons
    const owned = SKINS.filter(s => this._owned.includes(s.id));
    let idx = owned.findIndex(s => s.id === this._selectedSkin) || 0;

    const arrowStyle = {
      fontSize: '28px', fontFamily: FONT_TITLE,
      color: '#ffffff', stroke: '#224488', strokeThickness: 4,
    };

    const leftArrow = this.add.text(W / 2 - 120, cy - 20, '◀', arrowStyle)
      .setOrigin(0.5).setDepth(12).setInteractive({ useHandCursor: true });
    const rightArrow = this.add.text(W / 2 + 120, cy - 20, '▶', arrowStyle)
      .setOrigin(0.5).setDepth(12).setInteractive({ useHandCursor: true });

    const selectSkin = (newIdx) => {
      idx = ((newIdx % owned.length) + owned.length) % owned.length;
      this._selectedSkin = owned[idx].id;

      // Animate transition
      this.tweens.add({
        targets: this._skinPreview,
        scaleX: 0,
        duration: 100,
        onComplete: () => {
          this._skinPreview.setTexture(`skin_${this._selectedSkin}`);
          this.tweens.add({ targets: this._skinPreview, scaleX: 2.5, duration: 150, ease: 'Back.out' });
        },
      });

      const sd   = SKINS.find(s => s.id === this._selectedSkin);
      const rd   = RARITY[sd?.rarity] || RARITY.FREE;
      const hex  = `#${rd.color.toString(16).padStart(6, '0')}`;
      this._skinNameText.setText(sd?.name || 'Classic').setColor(hex);
      this._skinDescText.setText(sd?.description || '');
      this._rarityText.setText(rd.label.toUpperCase()).setColor(hex);
    };

    leftArrow.on('pointerdown',  () => selectSkin(idx - 1));
    rightArrow.on('pointerdown', () => selectSkin(idx + 1));

    // Hover effects
    [leftArrow, rightArrow].forEach(a => {
      a.on('pointerover',  () => a.setColor('#44aaff'));
      a.on('pointerout',   () => a.setColor('#ffffff'));
    });

    // Skin dots indicator
    this._buildSkinDots(W, cy, owned, idx, selectSkin);
  }

  _buildSkinDots(W, cy, owned, currentIdx, onSelect) {
    const dotsY  = cy + 115;
    const dotGap = 14;
    const total  = owned.length;
    const startX = W / 2 - (total - 1) * dotGap / 2;

    this._dots = [];
    owned.forEach((skin, i) => {
      const dot = this.add.graphics().setDepth(12);
      const isActive = i === currentIdx;
      dot.fillStyle(isActive ? 0x4488ff : 0x334455, 1);
      dot.fillCircle(startX + i * dotGap, dotsY, isActive ? 5 : 3);
      dot.setInteractive(
        new Phaser.Geom.Circle(startX + i * dotGap, dotsY, 8),
        Phaser.Geom.Circle.Contains,
      );
      dot.on('pointerdown', () => onSelect(i));
      this._dots.push(dot);
    });
  }

  // ── Name input ────────────────────────────────────────────────────────────

  _buildNameInput(W, H) {
    const y = H / 2 + 120;

    const inputBg = this.add.graphics().setDepth(10);
    inputBg.fillStyle(0x111122, 0.85);
    inputBg.fillRoundedRect(W / 2 - 120, y - 14, 240, 32, 8);
    inputBg.lineStyle(1.5, 0x334466, 0.8);
    inputBg.strokeRoundedRect(W / 2 - 120, y - 14, 240, 32, 8);

    this._nameDisplay = this.add.text(W / 2, y + 2, this._playerName, {
      fontSize: '16px', fontFamily: FONT_BODY, color: '#ccddff',
    }).setOrigin(0.5).setDepth(11);

    // Click to edit
    inputBg.setInteractive(
      new Phaser.Geom.Rectangle(W / 2 - 120, y - 14, 240, 32),
      Phaser.Geom.Rectangle.Contains,
    );
    inputBg.on('pointerdown', () => {
      const name = window.prompt('Enter your name (max 16 chars):', this._playerName);
      if (name && name.trim().length > 0) {
        this._playerName = name.trim().slice(0, 16);
        localStorage.setItem('blitz_name', this._playerName);
        this._nameDisplay.setText(this._playerName);
      }
    });

    this.add.text(W / 2, y - 22, 'YOUR NAME', {
      fontSize: '9px', fontFamily: FONT_BODY, color: '#445566', letterSpacing: 2,
    }).setOrigin(0.5).setDepth(11);
  }

  // ── Play button ───────────────────────────────────────────────────────────

  _buildPlayButton(W, H) {
    const y = H - 110;

    const btnGfx = this.add.graphics().setDepth(12);
    btnGfx.fillStyle(0x1166ff, 1);
    btnGfx.fillRoundedRect(W / 2 - 140, y - 22, 280, 56, 14);
    btnGfx.fillStyle(0x4488ff, 0.45);
    btnGfx.fillRoundedRect(W / 2 - 136, y - 18, 272, 22, { tl: 14, tr: 14, bl: 0, br: 0 });

    const btnText = this.add.text(W / 2, y + 6, '⚡ PLAY NOW', {
      fontSize: '26px', fontFamily: FONT_TITLE,
      color: '#ffffff', stroke: '#0033aa', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(13);

    // Make entire button area interactive
    const hitArea = this.add.rectangle(W / 2, y + 6, 280, 56, 0x000000, 0)
      .setDepth(14)
      .setInteractive({ useHandCursor: true });

    hitArea.on('pointerover', () => {
      this.tweens.add({ targets: [btnGfx, btnText], scaleX: 1.04, scaleY: 1.04, duration: 100 });
      btnText.setColor('#ffffaa');
    });
    hitArea.on('pointerout', () => {
      this.tweens.add({ targets: [btnGfx, btnText], scaleX: 1, scaleY: 1, duration: 100 });
      btnText.setColor('#ffffff');
    });
    hitArea.on('pointerdown', () => {
      this.tweens.add({
        targets: [btnGfx, btnText],
        scaleX: 0.96, scaleY: 0.96,
        duration: 80,
        yoyo: true,
        onComplete: () => {
          this.cameras.main.fade(400, 0, 0, 0);
          this.time.delayedCall(400, () => {
            this.scene.start('GameScene', {
              skinId:     this._selectedSkin,
              playerName: this._playerName,
              botCount:   5,
              difficulty: 'medium',
            });
          });
        },
      });
    });

    // Pulse to draw attention
    this.tweens.add({
      targets: btnText,
      alpha: { from: 1, to: 0.75 },
      duration: 1000,
      yoyo: true,
      repeat: -1,
    });
  }

  // ── Gem counter ───────────────────────────────────────────────────────────

  _buildGemCounter(W) {
    const bg = this.add.graphics().setDepth(10);
    bg.fillStyle(0x000000, 0.5);
    bg.fillRoundedRect(W - 140, 14, 126, 34, 10);

    this.add.image(W - 124, 30, 'crystal').setScale(0.8).setDepth(11);
    this._gemText = this.add.text(W - 108, 21, `${this._gems} Gems`, {
      fontSize: '15px', fontFamily: FONT_TITLE, color: '#00ffcc',
      stroke: '#003322', strokeThickness: 3,
    }).setDepth(11);
  }

  // ── Skin store ────────────────────────────────────────────────────────────

  _buildSkinStore(W, H) {
    // "STORE" tab at bottom
    const storeBtn = this.add.text(W / 2, H - 50, '🛒 SKIN STORE', {
      fontSize: '14px', fontFamily: FONT_BODY, color: '#6699aa',
    }).setOrigin(0.5).setDepth(12).setInteractive({ useHandCursor: true });

    storeBtn.on('pointerover', () => storeBtn.setColor('#aaccff'));
    storeBtn.on('pointerout',  () => storeBtn.setColor('#6699aa'));
    storeBtn.on('pointerdown', () => this._openStore(W, H));
  }

  _openStore(W, H) {
    // Overlay
    const overlay = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.75)
      .setDepth(200)
      .setInteractive();

    const panel = this.add.graphics().setDepth(201);
    panel.fillStyle(0x0a0a1e, 0.97);
    panel.fillRoundedRect(30, 40, W - 60, H - 80, 16);
    panel.lineStyle(2, 0x2244aa, 1);
    panel.strokeRoundedRect(30, 40, W - 60, H - 80, 16);

    this.add.text(W / 2, 68, '🛒 SKIN STORE', {
      fontSize: '24px', fontFamily: FONT_TITLE, color: '#ffffff',
    }).setOrigin(0.5).setDepth(202);

    this.add.image(W - 76, 55, 'crystal').setScale(0.7).setDepth(202);
    this.add.text(W - 60, 46, `${this._gems}`, {
      fontSize: '16px', fontFamily: FONT_TITLE, color: '#00ffcc',
    }).setDepth(202);

    // Grid of skins (exclude free ones)
    const storeSkins = SKINS.filter(s => s.rarity !== 'FREE');
    const COLS = 4;
    const CARD_W = 140;
    const CARD_H = 160;
    const startX = W / 2 - (COLS * (CARD_W + 12)) / 2 + CARD_W / 2;
    const startY = 120;

    const toDestroy = [overlay, panel];

    storeSkins.forEach((skin, i) => {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const cx  = startX + col * (CARD_W + 12);
      const cy  = startY + row * (CARD_H + 12);

      const isOwned = this._owned.includes(skin.id);
      const rarity  = RARITY[skin.rarity];

      // Card background
      const card = this.add.graphics().setDepth(202);
      card.fillStyle(isOwned ? 0x112233 : 0x0d0d1a, 0.95);
      card.fillRoundedRect(cx - CARD_W / 2, cy - CARD_H / 2, CARD_W, CARD_H, 10);
      card.lineStyle(2, isOwned ? 0x00ffcc : rarity.color, isOwned ? 0.9 : 0.5);
      card.strokeRoundedRect(cx - CARD_W / 2, cy - CARD_H / 2, CARD_W, CARD_H, 10);
      toDestroy.push(card);

      // Skin sprite
      const preview = this.add.image(cx, cy - 30, `skin_${skin.id}`)
        .setScale(1.6).setDepth(203);
      toDestroy.push(preview);

      // Name
      const nameT = this.add.text(cx, cy + 28, skin.name, {
        fontSize: '12px', fontFamily: FONT_TITLE,
        color: `#${rarity.color.toString(16).padStart(6, '0')}`,
      }).setOrigin(0.5).setDepth(203);
      toDestroy.push(nameT);

      // Rarity label
      const rarT = this.add.text(cx, cy + 44, rarity.label, {
        fontSize: '10px', fontFamily: FONT_BODY,
        color: `#${rarity.color.toString(16).padStart(6, '0')}`,
        alpha: 0.8,
      }).setOrigin(0.5).setDepth(203);
      toDestroy.push(rarT);

      if (isOwned) {
        const ownT = this.add.text(cx, cy + 62, '✓ OWNED', {
          fontSize: '11px', fontFamily: FONT_BODY, color: '#00ffcc',
        }).setOrigin(0.5).setDepth(203);
        toDestroy.push(ownT);
      } else {
        // Buy button
        const buyBg = this.add.graphics().setDepth(203);
        buyBg.fillStyle(rarity.color, 0.25);
        buyBg.fillRoundedRect(cx - 48, cy + 52, 96, 26, 8);
        toDestroy.push(buyBg);

        const costT = this.add.text(cx, cy + 64, `💎 ${rarity.gems}`, {
          fontSize: '13px', fontFamily: FONT_TITLE, color: '#ffffff',
        }).setOrigin(0.5).setDepth(204).setInteractive({ useHandCursor: true });
        toDestroy.push(costT);

        costT.on('pointerdown', () => {
          if (this._gems >= rarity.gems) {
            this._gems -= rarity.gems;
            this._owned.push(skin.id);
            localStorage.setItem('blitz_gems', this._gems.toString());
            localStorage.setItem('blitz_owned', JSON.stringify(this._owned));
            this._gemText.setText(`${this._gems} Gems`);
            // Close and reopen store to refresh
            toDestroy.forEach(o => { try { o.destroy(); } catch (_) {} });
            this._openStore(W, H);
          } else {
            // Flash red: not enough gems
            costT.setColor('#ff4444');
            this.time.delayedCall(600, () => costT.setColor('#ffffff'));
          }
        });
      }
    });

    // Close button
    const closeBtn = this.add.text(W - 50, 54, '✕', {
      fontSize: '22px', fontFamily: FONT_TITLE, color: '#aabbcc',
    }).setOrigin(0.5).setDepth(204).setInteractive({ useHandCursor: true });
    toDestroy.push(closeBtn);

    closeBtn.on('pointerdown', () => {
      toDestroy.forEach(o => { try { o.destroy(); } catch (_) {} });
      closeBtn.destroy();
    });
  }

  // ── Settings hint ─────────────────────────────────────────────────────────

  _buildSettingsHint(W, H) {
    this.add.text(20, H - 24, 'WASD + Mouse • Space = Dash • F = Shoot', {
      fontSize: '10px', fontFamily: FONT_BODY, color: '#334455',
    }).setDepth(10);

    this.add.text(W - 20, H - 24, 'v1.0.0', {
      fontSize: '10px', fontFamily: FONT_BODY, color: '#223344',
    }).setOrigin(1, 0).setDepth(10);
  }
}
