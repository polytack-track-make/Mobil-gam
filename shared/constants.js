/**
 * Blitz Arena - Shared Game Constants
 * Used by both client and server for consistency
 */

const GAME = {
  VERSION: '1.0.0',
  NAME: 'Blitz Arena',

  // Display
  WIDTH: 1280,
  HEIGHT: 720,
  WORLD_WIDTH: 3200,
  WORLD_HEIGHT: 3200,
  TILE_SIZE: 64,

  // Player settings
  PLAYER: {
    SPEED: 230,
    RADIUS: 26,
    MAX_HEALTH: 100,
    AMMO_MAX: 3,
    RELOAD_TIME: 2200,       // ms per bullet
    INVINCIBLE_TIME: 600,    // ms of invincibility after being hit
    DASH_SPEED: 750,
    DASH_DURATION: 180,      // ms
    DASH_COOLDOWN: 3500,     // ms
    RESPAWN_PROTECTED: 2000, // ms of spawn protection
  },

  // Bullet settings
  BULLET: {
    SPEED: 720,
    DAMAGE: 25,
    RADIUS: 7,
    LIFETIME: 1500,          // ms before bullet disappears
  },

  // Crystal settings
  CRYSTAL: {
    RADIUS: 14,
    TO_WIN: 10,              // crystals needed to win
    WIN_HOLD_TIME: 15000,    // ms must hold to win
    MAX_ON_MAP: 20,
    RESPAWN_TIME: 4000,
  },

  // Zone (danger storm) settings
  ZONE: {
    INITIAL_RADIUS: 1500,
    FINAL_RADIUS: 380,
    SHRINK_START: 30000,     // ms when zone starts shrinking
    SHRINK_DURATION: 75000,  // ms the zone takes to reach final size
    DAMAGE_PER_TICK: 3,      // damage every 250ms while outside zone
    TICK_RATE: 250,
  },

  // Match settings
  MATCH: {
    DURATION: 180000,        // 3 minutes max
    MIN_PLAYERS: 1,
    MAX_PLAYERS: 8,
    BOT_FILL_COUNT: 5,       // bots added when not enough players
    START_DELAY: 3000,       // countdown before game starts
  },

  // Network tick rates
  TICK: {
    SERVER: 20,              // server updates per second
    CLIENT_SEND: 30,         // client sends input per second
  },

  // Socket.io events
  EVENTS: {
    AUTH: 'auth',
    AUTH_OK: 'auth_ok',
    AUTH_FAIL: 'auth_fail',

    JOIN_QUEUE: 'join_queue',
    QUEUE_UPDATE: 'queue_update',
    MATCH_FOUND: 'match_found',

    MATCH_START: 'match_start',
    GAME_STATE: 'game_state',
    GAME_END: 'game_end',
    GAME_TICK: 'game_tick',

    PLAYER_INPUT: 'player_input',
    PLAYER_HIT: 'player_hit',
    PLAYER_DEAD: 'player_dead',
    PLAYER_RESPAWN: 'player_respawn',

    CRYSTAL_SPAWNED: 'crystal_spawned',
    CRYSTAL_PICKED: 'crystal_picked',
    CRYSTAL_DROPPED: 'crystal_dropped',

    PURCHASE_SKIN: 'purchase_skin',
    PURCHASE_OK: 'purchase_ok',
    PURCHASE_FAIL: 'purchase_fail',

    EMOTE: 'emote',
  },

  // Spawn points (normalized 0-1, multiplied by world size)
  SPAWN_REGIONS: [
    { x: 0.15, y: 0.15 }, { x: 0.5,  y: 0.12 }, { x: 0.85, y: 0.15 },
    { x: 0.12, y: 0.5  }, { x: 0.88, y: 0.5  },
    { x: 0.15, y: 0.85 }, { x: 0.5,  y: 0.88 }, { x: 0.85, y: 0.85 },
  ],
};

// Support both CommonJS (server) and browser globals
if (typeof module !== 'undefined' && module.exports) {
  module.exports = GAME;
} else if (typeof window !== 'undefined') {
  window.GAME_CONSTANTS = GAME;
}
