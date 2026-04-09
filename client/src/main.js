/**
 * Blitz Arena — Entry point.
 * Configures and launches the Phaser 3 game instance.
 */

import Phaser from 'phaser';
import BootScene from './scenes/BootScene.js';
import MenuScene from './scenes/MenuScene.js';
import GameScene from './scenes/GameScene.js';

const config = {
  type: Phaser.AUTO,           // WebGL preferred, Canvas fallback

  // Responsive sizing
  scale: {
    mode:   Phaser.Scale.FIT,
    parent: 'game-container',
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width:  1280,
    height: 720,
  },

  backgroundColor: '#050510',

  physics: {
    default: 'arcade',
    arcade: {
      gravity:  { x: 0, y: 0 },
      debug:    false,
      fps:      60,
    },
  },

  // Order matters: Boot must be first (creates textures)
  scene: [BootScene, MenuScene, GameScene],

  // Renderer settings for crisp pixel look while keeping antialiasing on shapes
  render: {
    antialias: true,
    pixelArt:  false,
    roundPixels: false,
  },

  // Show FPS in dev mode
  fps: {
    target: 60,
    forceSetTimeOut: false,
  },
};

// Prevent context menu on right-click (would interfere with aiming)
document.addEventListener('contextmenu', e => e.preventDefault());

// Prevent scroll/zoom on mobile
document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

// Launch
const game = new Phaser.Game(config);

// Expose for debugging in dev
if (process.env.NODE_ENV === 'development') {
  window.__BLITZ__ = game;
}

export default game;
