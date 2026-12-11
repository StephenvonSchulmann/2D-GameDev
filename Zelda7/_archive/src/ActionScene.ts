import * as Phaser from 'phaser';
import { PlayerController } from '../player/PlayerController';
import { Enemy } from '../enemy/Enemy';
import { CombatSystem } from '../CombatSystem';
import { completeAction, PLAYER_MAX_HP } from '../../store';
import type { ActionParams, ChunkDef } from '../../types';
import { CHUNKS } from '../../chunks/chunkData';
import { getEncounter } from '../../encounters/encounterData';
import { TILESET_KEY, TILESET_PATH } from '../TilePainter';
import { WorldTiler } from '../WorldTiler';

const SEQUENCE_LENGTH = 6;
const WORLD_TEX = 'world_tiles';

export const TEX = {
  PLAYER: 'sprite_player',
  ENEMY:  'sprite_enemy',
  EXIT:   'sprite_exit',
} as const;

export class ActionScene extends Phaser.Scene {
  private player!: PlayerController;
  private staticBodies: Phaser.GameObjects.Rectangle[] = [];
  private enemies: Enemy[] = [];
  private exitZone: Phaser.GameObjects.Rectangle | null = null;
  private hpText!: Phaser.GameObjects.Text;
  private combat = new CombatSystem();
  private finished = false;
  private hpLost = 0;
  private mode: 'dungeon' | 'encounter' = 'dungeon';
  private tiler = new WorldTiler();

  constructor() {
    super({ key: 'ActionScene' });
  }

  preload(): void {
    this.load.on('loaderror', (file: { key: string; url: string }) => {
      console.error(`[Phaser] Failed to load: key=${file.key} url=${file.url}`);
    });
    this.load.spritesheet(TILESET_KEY, TILESET_PATH, {
      frameWidth: 16, frameHeight: 16,
    });
    this.load.image(TEX.PLAYER, '/img/sprites/sprite_player.png');
    this.load.image(TEX.ENEMY,  '/img/sprites/sprite_enemy.png');
    this.load.image(TEX.EXIT,   '/img/sprites/sprite_exit.png');
  }

  create(): void {
    const params = this.registry.get('params') as ActionParams;
    this.mode = params.mode;

    if (this.textures.exists(TILESET_KEY)) {
      this.tiler.init(this);
    }

    if (params.mode === 'dungeon') {
      this.buildDungeon(params.seed ?? Date.now(), params.initialHp);
    } else {
      this.buildEncounter(params.encounterId, params.initialHp);
    }
  }

  // ── Dungeon layout ────────────────────────────────────────────────────────────

  private buildDungeon(seed: number, initialHp?: number): void {
    const rng = mulberry32(seed);
    const sequence = buildSequence(rng, SEQUENCE_LENGTH);

    type Placement = { chunk: ChunkDef; wx: number; wy: number };
    const placements: Placement[] = [];
    let cx = 0, cy = 0;

    for (let i = 0; i < sequence.length; i++) {
      const chunk = sequence[i];
      if (i > 0) {
        const prev = placements[i - 1];
        const prevRight = prev.chunk.openings.find(o => o.edge === 'right');
        const thisLeft  = chunk.openings.find(o => o.edge === 'left');
        cx = prev.wx + prev.chunk.w;
        cy = (prevRight && thisLeft)
          ? prev.wy + prevRight.pos - thisLeft.pos
          : prev.wy;
      }
      placements.push({ chunk, wx: cx, wy: cy });
    }

    const minY   = Math.min(...placements.map(p => p.wy));
    const yShift = -minY;

    const worldW = Math.max(...placements.map(p => p.wx + p.chunk.w));
    const worldH = Math.max(...placements.map(p => p.wy + p.chunk.h)) + yShift;

    // Background
    this.add.rectangle(worldW / 2, worldH / 2, worldW, worldH, 0x050508).setDepth(-1);

    // Place geometry (physics bodies only, no visuals yet)
    for (const { chunk, wx, wy } of placements)
      this.placeChunk(chunk, wx, wy + yShift);

    // Build and place the single autotiled world texture
    if (this.textures.exists(TILESET_KEY)) {
      this.tiler.buildTexture(this, WORLD_TEX);
      this.add.image(0, 0, WORLD_TEX).setOrigin(0, 0).setDepth(0);
    }

    // Player spawn
    const first = placements[0];
    const sp = first.chunk.playerSpawn;
    this.spawnPlayer(
      first.wx + (sp?.x ?? 40),
      first.wy + yShift + (sp?.y ?? first.chunk.h - 40),
      initialHp,
    );

    // Exit
    const last = placements[placements.length - 1];
    const lastWY = last.wy + yShift;
    const es = last.chunk.exitSpawn;
    const exitX = last.wx + (es?.x ?? last.chunk.w / 2);
    const exitY = lastWY   + (es?.y ?? last.chunk.h / 2);
    this.placeExit(exitX, exitY);
    this.physics.add.overlap(this.player.gameObject, this.exitZone!, () => this.finish('victory'));

    this.physics.world.setBounds(0, 0, worldW, worldH);
    this.cameras.main.setBounds(0, 0, worldW, worldH);
    this.cameras.main.startFollow(this.player.gameObject, true);

    this.buildHud('Arrows: move  |  X / Up: jump  |  Z: attack  |  Reach EXIT');
  }

  // ── Encounter layout ──────────────────────────────────────────────────────────

  private buildEncounter(encounterId: string, initialHp?: number): void {
    const W = 640, H = 480;
    const def = getEncounter(encounterId);

    this.add.rectangle(W / 2, H / 2, W, H, def.bgColor ?? 0x1a0d0d);

    // Register all platforms into the tiler and create physics bodies
    for (const p of def.platforms) {
      if (this.textures.exists(TILESET_KEY)) {
        this.tiler.addRect(p.x, p.y, p.w, p.h);
      }
      this.staticBody(p.x, p.y, p.w, p.h, p.semisolid);
    }

    // Build world texture
    if (this.textures.exists(TILESET_KEY)) {
      this.tiler.buildTexture(this, WORLD_TEX);
      this.add.image(0, 0, WORLD_TEX).setOrigin(0, 0).setDepth(0);
    }

    const spawn = def.playerSpawn ?? { x: 60, y: H - 80 };
    this.spawnPlayer(spawn.x, spawn.y, initialHp);

    for (const e of def.enemies)
      this.spawnEnemy(e.x, e.y, e.hp, e.patrolSpeed);

    this.physics.world.setBounds(0, 0, W, H);
    this.cameras.main.setBounds(0, 0, W, H);

    this.buildHud('Arrows: move  |  X / Up: jump  |  Z: attack  |  Defeat all enemies');
  }

  // ── Shared helpers ────────────────────────────────────────────────────────────

  private spawnPlayer(x: number, y: number, initialHp?: number): void {
    this.player = new PlayerController({ scene: this, x, y, maxHp: PLAYER_MAX_HP, initialHp });
    this.staticBodies.forEach(s => this.physics.add.collider(this.player.gameObject, s));
  }

  private spawnEnemy(x: number, y: number, hp?: number, patrolSpeed?: number): void {
    const e = new Enemy({ scene: this, x, y, hp, patrolSpeed });
    this.staticBodies.forEach(s => this.physics.add.collider(e.gameObject, s));
    this.enemies.push(e);
  }

  private placeChunk(chunk: ChunkDef, wx: number, wy: number): void {
    for (const p of chunk.platforms) {
      if (this.textures.exists(TILESET_KEY)) {
        this.tiler.addRect(p.x + wx, p.y + wy, p.w, p.h);
      }
      this.staticBody(p.x + wx, p.y + wy, p.w, p.h, p.semisolid);
    }
    for (const en of chunk.enemies)
      this.spawnEnemy(wx + en.x, wy + en.y, en.hp, en.patrolSpeed);
  }

  // Creates an invisible static physics body (visual is handled by world texture)
  private staticBody(x: number, y: number, w: number, h: number, semisolid?: boolean): void {
    const sw = Math.max(32, Math.round(w / 32) * 32);
    const sh = Math.max(32, Math.round(h / 32) * 32);
    const r = this.add.rectangle(x, y, sw, sh, 0x000000, 0);
    this.physics.add.existing(r, true);
    if (semisolid) (r.body as Phaser.Physics.Arcade.StaticBody).checkCollision.down = false;
    this.staticBodies.push(r);
  }

  private placeExit(x: number, y: number): void {
    this.exitZone = this.add.rectangle(x, y, 32, 64, 0x00cc55);
    this.physics.add.existing(this.exitZone, true);
    if (this.textures.exists(TEX.EXIT)) {
      this.add.image(x, y, TEX.EXIT).setDisplaySize(32, 64).setDepth(2);
      this.exitZone.setAlpha(0);
    } else {
      this.add.text(x - 16, y - 40, 'EXIT', { fontSize: '14px', color: '#00cc55' });
    }
  }

  private buildHud(hint: string): void {
    this.hpText = this.add.text(16, 14, this.hpString(), {
      fontSize: '18px', color: '#ffffff', fontFamily: 'monospace',
    }).setScrollFactor(0).setDepth(100);
    this.add.text(16, 40, hint, {
      fontSize: '12px', color: '#888899', fontFamily: 'monospace',
    }).setScrollFactor(0).setDepth(100);
  }

  private hpString(): string {
    const hp = Math.max(0, this.player.hp);
    return `HP ${'█'.repeat(hp)}${'░'.repeat(this.player.maxHp - hp)}`;
  }

  private finish(outcome: 'victory' | 'defeat'): void {
    if (this.finished) return;
    this.finished = true;
    completeAction({ outcome, hpLost: this.hpLost, remainingHp: this.player.hp, itemsFound: [] });
  }

  // ── Game loop ─────────────────────────────────────────────────────────────────

  update(_time: number, delta: number): void {
    if (this.finished) return;
    this.player.update(delta);
    this.hpText.setText(this.hpString());

    const { hpDealt, playerDied } = this.combat.update(this.player, this.enemies, delta);
    this.enemies = this.enemies.filter(e => !e.isDead);
    this.hpLost += hpDealt;

    if (playerDied) {
      this.finish('defeat');
    } else if (this.mode === 'encounter' && this.enemies.length === 0) {
      this.finish('victory');
    }
  }
}

// ── Sequence builder ──────────────────────────────────────────────────────────

function buildSequence(rng: () => number, length: number): ChunkDef[] {
  const seq: ChunkDef[] = [];

  const startPool = CHUNKS.filter(c => c.playerSpawn && c.openings.some(o => o.edge === 'right'));
  seq.push(pick(startPool.length ? startPool : CHUNKS, rng));

  const connectors = CHUNKS.filter(c =>
    !c.playerSpawn &&
    !c.exitSpawn &&
    c.openings.some(o => o.edge === 'left') &&
    c.openings.some(o => o.edge === 'right'),
  );
  const exitChunks = CHUNKS.filter(c => c.exitSpawn && c.openings.some(o => o.edge === 'left'));

  while (seq.length < length - 1) {
    if (connectors.length === 0) break;
    seq.push(pick(connectors, rng));
  }

  if (exitChunks.length > 0) seq.push(pick(exitChunks, rng));

  return seq;
}

function pick<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

function mulberry32(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0xffffffff;
  };
}
