/**
 * GameRoom — Server-side authoritative game state for one match.
 * Manages players, bots (server-side), bullets, crystals, zone, and win logic.
 * Emits EventEmitter events: 'ended'
 */

const EventEmitter = require('events');
const GAME         = require('../../../shared/constants');

const TICK_MS = Math.floor(1000 / GAME.TICK.SERVER); // 50ms at 20 TPS

// Simple deterministic random seeded by room creation time
class Rng {
  constructor(seed = Date.now()) { this._s = seed; }
  next() {
    this._s ^= this._s << 13;
    this._s ^= this._s >> 17;
    this._s ^= this._s << 5;
    return (this._s >>> 0) / 0xFFFFFFFF;
  }
  between(min, max) { return min + this.next() * (max - min); }
  int(min, max) { return Math.floor(this.between(min, max + 1)); }
}

// ─────────────────────────────────────────────────────────────────────────────

class GameRoom extends EventEmitter {
  /**
   * @param {import('socket.io').Server} io
   * @param {Array<{socket, playerId, playerName, skinId}>} players
   * @param {number} botCount  Extra AI players to fill the room
   */
  constructor(io, players, botCount = 0) {
    super();

    this.id      = `room_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    this._io     = io;
    this._rng    = new Rng();
    this._ended  = false;

    // World dimensions
    this._WW     = GAME.WORLD_WIDTH;
    this._WH     = GAME.WORLD_HEIGHT;

    // ── Player state ─────────────────────────────────────────────────────
    this._players = new Map(); // socketId → playerState
    players.forEach((p, i) => {
      const spawn = this._spawnPoint(i);
      this._players.set(p.socket.id, {
        socketId:   p.socket.id,
        playerId:   p.playerId,
        name:       p.playerName,
        skinId:     p.skinId,
        x:          spawn.x,
        y:          spawn.y,
        hp:         GAME.PLAYER.MAX_HEALTH,
        ammo:       GAME.PLAYER.AMMO_MAX,
        crystals:   0,
        kills:      0,
        isDead:     false,
        isBot:      false,
        angle:      0,
        vx:         0,
        vy:         0,
        dashTimer:  0,
        reloadTimer: 0,
        invincible: 0,
      });
    });

    // ── Bot state ─────────────────────────────────────────────────────────
    const botNames = ['ShadowFox','IronClad','CrystalMoon','NightShade','BlazeThorn',
                      'GhostRift','StormEcho','VoidRacer','ArcLight','DarkPulse'];
    const botSkins = ['forest','crimson','captain','sunshine','inferno',
                      'ice_king','phantom','neptune','galaxy','storm'];

    for (let i = 0; i < botCount; i++) {
      const spawn  = this._spawnPoint(players.length + i);
      const botId  = `bot_${i}_${this.id}`;
      this._players.set(botId, {
        socketId:   botId,
        playerId:   botId,
        name:       botNames[i % botNames.length],
        skinId:     botSkins[i % botSkins.length],
        x:          spawn.x,
        y:          spawn.y,
        hp:         GAME.PLAYER.MAX_HEALTH,
        ammo:       GAME.PLAYER.AMMO_MAX,
        crystals:   0,
        kills:      0,
        isDead:     false,
        isBot:      true,
        angle:      0,
        vx:         0,
        vy:         0,
        dashTimer:  0,
        reloadTimer: 0,
        invincible: 0,
        // Bot AI state
        _state:     'IDLE',
        _decisionTimer: 0,
        _wanderAngle:   this._rng.next() * Math.PI * 2,
        _shootTimer:    0,
      });
    }

    // ── Crystals ─────────────────────────────────────────────────────────
    this._crystals = [];
    const crystalPositions = [
      [25,25],[23,23],[27,23],[23,27],[27,27],
      [21,25],[29,25],[25,21],[25,29],
    ];
    crystalPositions.forEach(([tx, ty], i) => {
      this._crystals.push({
        id:      `crystal_${i}`,
        x:       tx * 64 + 32,
        y:       ty * 64 + 32,
        visible: true,
        carrier: null,
      });
    });

    // ── Bullets ───────────────────────────────────────────────────────────
    this._bullets = [];
    this._nextBulletId = 0;

    // ── Zone ─────────────────────────────────────────────────────────────
    this._zoneCx     = this._WW / 2;
    this._zoneCy     = this._WH / 2;
    this._zoneRadius = GAME.ZONE.INITIAL_RADIUS;

    // ── Match timers ──────────────────────────────────────────────────────
    this._timeLeft  = GAME.MATCH.DURATION;
    this._startTime = null;
    this._ticker    = null;
    this._lastTick  = null;

    console.log(`[Room ${this.id}] Created: ${this._players.size} players (${botCount} bots)`);
  }

  // ── Public API ────────────────────────────────────────────────────────────

  hasPlayer(socketId) {
    return this._players.has(socketId);
  }

  start() {
    this._startTime = Date.now();
    this._lastTick  = this._startTime;

    // Broadcast initial state
    this._broadcast(GAME.EVENTS.MATCH_START, {
      roomId:  this.id,
      players: this._serializePlayers(),
      crystals: this._crystals,
      zoneRadius: this._zoneRadius,
      zoneCx: this._zoneCx,
      zoneCy: this._zoneCy,
      duration: GAME.MATCH.DURATION,
    });

    this._ticker = setInterval(() => this._tick(), TICK_MS);
    console.log(`[Room ${this.id}] Match started`);
  }

  /** Receive client input */
  handleInput(socketId, input) {
    const p = this._players.get(socketId);
    if (!p || p.isDead || p.isBot) return;

    // Apply velocity from input
    if (input.dx !== undefined && input.dy !== undefined) {
      const speed = GAME.PLAYER.SPEED;
      const len   = Math.sqrt(input.dx ** 2 + input.dy ** 2);
      if (len > 0) {
        p.vx = (input.dx / len) * speed;
        p.vy = (input.dy / len) * speed;
      } else {
        p.vx = 0; p.vy = 0;
      }
    }

    if (input.angle !== undefined) p.angle = input.angle;

    // Shoot
    if (input.shoot && p.ammo > 0) {
      this._playerShoot(p);
    }

    // Dash
    if (input.dash && p.dashTimer <= 0) {
      this._playerDash(p);
    }
  }

  handleDisconnect(socketId) {
    const p = this._players.get(socketId);
    if (!p) return;
    p.isDead = true;
    p.hp     = 0;
    this._broadcast(GAME.EVENTS.PLAYER_DEAD, { playerId: p.playerId, killedBy: null });
    console.log(`[Room ${this.id}] Player "${p.name}" disconnected`);
    this._checkEndCondition();
  }

  // ── Tick ──────────────────────────────────────────────────────────────────

  _tick() {
    const now = Date.now();
    const dt  = now - this._lastTick;
    this._lastTick = now;
    this._timeLeft = Math.max(0, this._timeLeft - dt);

    this._updatePlayers(dt);
    this._updateBotAI(dt);
    this._updateBullets(dt);
    this._updateZone(dt);
    this._checkCrystalPickups();
    this._checkEndCondition();

    // Broadcast state snapshot
    this._broadcast(GAME.EVENTS.GAME_TICK, this._buildStateSnapshot());

    if (this._timeLeft <= 0) this._endMatch('timeout');
  }

  _updatePlayers(dt) {
    this._players.forEach(p => {
      if (p.isDead) return;
      const dtS = dt / 1000;

      // Move
      p.x = Phaser_clamp(p.x + p.vx * dtS, 0, this._WW);
      p.y = Phaser_clamp(p.y + p.vy * dtS, 0, this._WH);

      // Cooldowns
      if (p.invincible > 0) p.invincible -= dt;
      if (p.dashTimer  > 0) p.dashTimer  -= dt;

      // Reload
      if (p.ammo < GAME.PLAYER.AMMO_MAX) {
        p.reloadTimer += dt;
        if (p.reloadTimer >= GAME.PLAYER.RELOAD_TIME) {
          p.ammo = Math.min(GAME.PLAYER.AMMO_MAX, p.ammo + 1);
          p.reloadTimer = 0;
        }
      }

      // Zone damage
      const distToZone = dist2d(p.x, p.y, this._zoneCx, this._zoneCy);
      if (distToZone > this._zoneRadius) {
        const dmgPerTick = GAME.ZONE.DAMAGE_PER_TICK * (dt / GAME.ZONE.TICK_RATE);
        this._damagePlayer(p, dmgPerTick, null);
      }
    });
  }

  _updateBullets(dt) {
    const dtS = dt / 1000;
    this._bullets = this._bullets.filter(b => {
      if (!b.active) return false;

      b.x += b.vx * dtS;
      b.y += b.vy * dtS;
      b.life -= dt;

      // Out of bounds or expired
      if (b.life <= 0 || b.x < 0 || b.x > this._WW || b.y < 0 || b.y > this._WH) {
        b.active = false;
        return false;
      }

      // Check collisions with players
      this._players.forEach(p => {
        if (!b.active || p.isDead || p.playerId === b.ownerId) return;
        if (dist2d(b.x, b.y, p.x, p.y) < GAME.PLAYER.RADIUS + GAME.BULLET.RADIUS) {
          this._damagePlayer(p, GAME.BULLET.DAMAGE, b.ownerId);
          this._broadcast(GAME.EVENTS.PLAYER_HIT, {
            victimId: p.playerId,
            x:        b.x,
            y:        b.y,
          });
          b.active = false;
        }
      });

      return b.active;
    });
  }

  _updateZone(dt) {
    const elapsed = GAME.MATCH.DURATION - this._timeLeft;
    if (elapsed >= GAME.ZONE.SHRINK_START) {
      const pct = Math.min((elapsed - GAME.ZONE.SHRINK_START) / GAME.ZONE.SHRINK_DURATION, 1);
      this._zoneRadius = lerp(GAME.ZONE.INITIAL_RADIUS, GAME.ZONE.FINAL_RADIUS, pct);
    }
  }

  _checkCrystalPickups() {
    this._crystals.forEach(c => {
      if (!c.visible || c.carrier) return;
      this._players.forEach(p => {
        if (p.isDead || c.carrier) return;
        if (dist2d(p.x, p.y, c.x, c.y) < GAME.PLAYER.RADIUS + GAME.CRYSTAL.RADIUS) {
          c.carrier = p.playerId;
          c.visible = false;
          p.crystals++;
          this._broadcast(GAME.EVENTS.CRYSTAL_PICKED, {
            crystalId: c.id,
            playerId:  p.playerId,
            count:     p.crystals,
          });
        }
      });
    });
  }

  // ── Bot AI (simplified server-side) ──────────────────────────────────────

  _updateBotAI(dt) {
    this._players.forEach(p => {
      if (!p.isBot || p.isDead) return;

      p._decisionTimer -= dt;
      p._shootTimer    -= dt;

      // Simple state logic
      const enemies = [...this._players.values()].filter(e => !e.isDead && e.playerId !== p.playerId);
      const freeCrystals = this._crystals.filter(c => c.visible && !c.carrier);
      const nearest = enemies.reduce((best, e) => {
        const d = dist2d(p.x, p.y, e.x, e.y);
        return (!best || d < best.d) ? { e, d } : best;
      }, null);

      if (p._decisionTimer <= 0) {
        p._decisionTimer = 600;

        // Simple logic: chase nearest crystal, attack nearby enemies
        if (nearest && nearest.d < 400) {
          p._state = 'ATTACK';
        } else if (freeCrystals.length > 0) {
          p._state = 'COLLECT';
          p._crystalTarget = freeCrystals[0];
        } else {
          p._state = 'WANDER';
        }
      }

      const speed = GAME.PLAYER.SPEED;

      if (p._state === 'ATTACK' && nearest) {
        const dx = nearest.e.x - p.x;
        const dy = nearest.e.y - p.y;
        const d  = Math.sqrt(dx * dx + dy * dy);
        if (d > 0) { p.vx = (dx / d) * speed * 0.8; p.vy = (dy / d) * speed * 0.8; }
        p.angle = Math.atan2(dy, dx);

        if (p._shootTimer <= 0 && p.ammo > 0 && nearest.d < 350) {
          this._playerShoot(p);
          p._shootTimer = 700;
        }
      } else if (p._state === 'COLLECT' && p._crystalTarget) {
        const dx = p._crystalTarget.x - p.x;
        const dy = p._crystalTarget.y - p.y;
        const d  = Math.sqrt(dx * dx + dy * dy);
        if (d > 0) { p.vx = (dx / d) * speed; p.vy = (dy / d) * speed; }
      } else {
        // Wander
        if (p._decisionTimer <= 0) {
          p._wanderAngle += (this._rng.next() - 0.5) * Math.PI;
        }
        p.vx = Math.cos(p._wanderAngle) * speed * 0.6;
        p.vy = Math.sin(p._wanderAngle) * speed * 0.6;
      }
    });
  }

  // ── Shooting / Dash ───────────────────────────────────────────────────────

  _playerShoot(p) {
    if (p.ammo <= 0) return;
    p.ammo--;
    p.reloadTimer = 0;

    const speed = GAME.BULLET.SPEED;
    this._bullets.push({
      id:      `bullet_${this._nextBulletId++}`,
      x:       p.x + Math.cos(p.angle) * 40,
      y:       p.y + Math.sin(p.angle) * 40,
      vx:      Math.cos(p.angle) * speed,
      vy:      Math.sin(p.angle) * speed,
      ownerId: p.playerId,
      damage:  GAME.BULLET.DAMAGE,
      life:    GAME.BULLET.LIFETIME,
      active:  true,
    });
  }

  _playerDash(p) {
    if (p.dashTimer > 0) return;
    const ds = GAME.PLAYER.DASH_SPEED;
    p.vx        = Math.cos(p.angle) * ds;
    p.vy        = Math.sin(p.angle) * ds;
    p.dashTimer = GAME.PLAYER.DASH_COOLDOWN;
    p.invincible = GAME.PLAYER.DASH_DURATION + 50;
  }

  // ── Damage ────────────────────────────────────────────────────────────────

  _damagePlayer(p, amount, killerId) {
    if (p.isDead || p.invincible > 0) return;
    p.hp = Math.max(0, p.hp - amount);
    if (p.hp <= 0) {
      p.isDead = true;
      this._dropCrystals(p);
      this._broadcast(GAME.EVENTS.PLAYER_DEAD, {
        playerId: p.playerId,
        killedBy: killerId,
      });

      // Credit kill
      if (killerId) {
        this._players.forEach(k => {
          if (k.playerId === killerId) k.kills++;
        });
      }
      console.log(`[Room ${this.id}] "${p.name}" eliminated`);
    }
  }

  _dropCrystals(p) {
    const dropped = p.crystals;
    p.crystals = 0;

    // Return carried crystals to map near death location
    this._crystals.forEach(c => {
      if (c.carrier === p.playerId) {
        c.carrier = null;
        c.visible = true;
        c.x = p.x + (this._rng.next() - 0.5) * 80;
        c.y = p.y + (this._rng.next() - 0.5) * 80;
      }
    });

    if (dropped > 0) {
      this._broadcast(GAME.EVENTS.CRYSTAL_DROPPED, {
        playerId: p.playerId, count: dropped, x: p.x, y: p.y,
      });
    }
  }

  // ── Win/lose ──────────────────────────────────────────────────────────────

  _checkEndCondition() {
    if (this._ended) return;

    const living = [...this._players.values()].filter(p => !p.isDead);
    const humans = living.filter(p => !p.isBot);

    if (living.length <= 1) {
      const winner = living[0] || null;
      this._endMatch('last_standing', winner);
      return;
    }

    // Crystal win condition
    living.forEach(p => {
      if (p.crystals >= GAME.CRYSTAL.TO_WIN) {
        // Start hold check (simplified: immediate win on server)
        this._endMatch('crystal_win', p);
      }
    });
  }

  _endMatch(reason, winner = null) {
    if (this._ended) return;
    this._ended = true;

    clearInterval(this._ticker);

    const standings = [...this._players.values()]
      .sort((a, b) => b.kills - a.kills || b.crystals - a.crystals)
      .map((p, i) => ({
        rank:     i + 1,
        playerId: p.playerId,
        name:     p.name,
        kills:    p.kills,
        crystals: p.crystals,
        skinId:   p.skinId,
        isBot:    p.isBot,
      }));

    this._broadcast(GAME.EVENTS.GAME_END, {
      reason,
      winnerId: winner?.playerId || null,
      standings,
    });

    console.log(`[Room ${this.id}] Match ended: ${reason}. Winner: ${winner?.name || 'none'}`);
    this.emit('ended');
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  _spawnPoint(index) {
    const spawns = GAME.SPAWN_REGIONS;
    const s = spawns[index % spawns.length];
    return {
      x: s.x * this._WW,
      y: s.y * this._WH,
    };
  }

  _broadcast(event, data) {
    this._io.to(this.id).emit(event, data);
  }

  _serializePlayers() {
    return [...this._players.values()].map(p => ({
      playerId: p.playerId,
      name:     p.name,
      skinId:   p.skinId,
      x:        p.x,
      y:        p.y,
      hp:       p.hp,
      crystals: p.crystals,
      isDead:   p.isDead,
      isBot:    p.isBot,
    }));
  }

  _buildStateSnapshot() {
    return {
      players: [...this._players.values()].map(p => ({
        id: p.playerId, x: p.x, y: p.y, hp: p.hp,
        angle: p.angle, crystals: p.crystals, isDead: p.isDead, ammo: p.ammo,
      })),
      bullets: this._bullets.map(b => ({ id: b.id, x: b.x, y: b.y })),
      crystals: this._crystals.map(c => ({ id: c.id, x: c.x, y: c.y, visible: c.visible })),
      zoneRadius: Math.round(this._zoneRadius),
      timeLeft: this._timeLeft,
    };
  }
}

// ── Math helpers ──────────────────────────────────────────────────────────────

function dist2d(ax, ay, bx, by) {
  const dx = ax - bx, dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

function lerp(a, b, t) { return a + (b - a) * t; }

function Phaser_clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

module.exports = GameRoom;
