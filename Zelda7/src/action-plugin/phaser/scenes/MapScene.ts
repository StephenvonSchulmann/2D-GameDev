import * as Phaser from 'phaser';
import { PlayerController } from '../player/PlayerController';
import { Enemy } from '../enemy/Enemy';
import { CombatSystem } from '../CombatSystem';
import { TrainingDummy } from '../TrainingDummy';
import { completeAction, PLAYER_MAX_HP } from '../../store';
import type { ActionOutcome, LevelParams } from '../../types';
import { TEX } from '../textures';
import type {
  LdtkProject,
  LdtkLevel,
  LdtkLayerInstance,
  LdtkTilesetDef,
} from '../../ldtk/ldtkTypes';
import { entityField, tilesetUrl, hexColor } from '../../ldtk/ldtkTypes';
import { COLORS, FONTS, PHASER_TEXTURES } from '../../../ui/theme';
import { SCALE } from '../constants';

// Re-exported for convenience: SCALE itself lives in ../constants so actors can
// read it without importing this scene.
export { SCALE };

const WORLD_JSON_KEY = 'ldtk_world';
const TS_KEY = (uid: number) => `ldtk_tileset_${uid}`;
const LEVEL_TEX = (iid: string) => `ldtk_level_${iid}`;

interface SpawnPoint {
  levelId: string;
  x: number;
  y: number;
}

// Renders an entire LDtk world (all levels at their world positions) as one
// playable scene. Collision comes from IntGrid layers, visuals from painted
// tiles / auto-layer rules (with a flat-colour fallback so an unpainted map
// is still playable), and actors from the Entities layer.
export class MapScene extends Phaser.Scene {
  private player!: PlayerController;
  private staticBodies: Phaser.GameObjects.Rectangle[] = [];
  private semisolidBodies: Phaser.GameObjects.Rectangle[] = [];
  private enemies: Enemy[] = [];
  private exitZones: Phaser.GameObjects.Rectangle[] = [];
  private itemsFound: string[] = [];
  private spawnPoints: SpawnPoint[] = [];
  private combat = new CombatSystem();
  private finished = false;
  private hpLost = 0;
  private hadEnemies = false;
  private clearedFired = false;
  private npcs: { x: number; y: number; targetId: string }[] = [];
  private interactKey!: Phaser.Input.Keyboard.Key;

  // Training dummies and the hitbox overlay exist purely to tune combat feel.
  private dummies: TrainingDummy[] = [];
  private wasAttacking = false;
  private debugKey!: Phaser.Input.Keyboard.Key;
  private debugGfx?: Phaser.GameObjects.Graphics;

  constructor() {
    super({ key: 'MapScene' });
  }

  preload(): void {
    const params = this.registry.get('params') as LevelParams;
    this.load.on('loaderror', (file: { key: string; url: string }) => {
      console.error(`[MapScene] Failed to load: key=${file.key} url=${file.url}`);
    });
    this.load.json(WORLD_JSON_KEY, params.worldPath);
    // Every phaser-layer element in the UI manifest is a texture; anything
    // missing on disk simply falls back to coloured shapes. Sheets load flat
    // here and get sliced in sliceSheets() once their dimensions are known.
    for (const t of PHASER_TEXTURES) this.load.image(t.key, t.url);
  }

  // Sheets are declared by frame COUNT, so cell size is read off the file
  // rather than duplicated in the manifest. Phaser wants a frame width at load
  // time, which isn't known until the image exists — so sheets arrive as plain
  // images and are re-registered here, at no extra network cost.
  private sliceSheets(): void {
    for (const t of PHASER_TEXTURES) {
      if (!t.frames || t.frames < 1 || !this.textures.exists(t.key)) continue;
      const img = this.textures.get(t.key).getSourceImage() as HTMLImageElement;
      if (img.width % t.frames !== 0) {
        console.warn(
          `[MapScene] ${t.url} is ${img.width}px wide, which doesn't divide into ` +
          `${t.frames} frames — cells will be ${Math.floor(img.width / t.frames)}px ` +
          'and the strip will be misaligned. Fix the frame count or the export.',
        );
      }
      this.textures.remove(t.key);
      this.textures.addSpriteSheet(t.key, img, {
        frameWidth: Math.floor(img.width / t.frames),
        frameHeight: img.height,
      });
    }
  }

  create(): void {
    this.sliceSheets();
    const params = this.registry.get('params') as LevelParams;
    const project = this.cache.json.get(WORLD_JSON_KEY) as LdtkProject | undefined;

    if (!project || !project.levels) {
      console.error(`[MapScene] Could not read LDtk world at ${params.worldPath}`);
      completeAction({ outcome: 'fled', hpLost: 0, remainingHp: PLAYER_MAX_HP, itemsFound: [] });
      return;
    }

    // Second load phase: tileset images referenced by the world file.
    let queued = 0;
    for (const uid of this.usedTilesetUids(project)) {
      const def = project.defs.tilesets.find((t) => t.uid === uid);
      if (def?.relPath && !this.textures.exists(TS_KEY(uid))) {
        this.load.image(TS_KEY(uid), tilesetUrl(params.worldPath, def.relPath));
        queued++;
      }
    }
    if (queued > 0) {
      this.load.once(Phaser.Loader.Events.COMPLETE, () => this.build(project, params));
      this.load.start();
    } else {
      this.build(project, params);
    }
  }

  private usedTilesetUids(project: LdtkProject): Set<number> {
    const uids = new Set<number>();
    for (const level of project.levels) {
      for (const inst of level.layerInstances ?? []) {
        if (inst.autoLayerTiles.length || inst.gridTiles.length) {
          const uid = inst.overrideTilesetUid ?? inst.__tilesetDefUid;
          if (uid != null) uids.add(uid);
        }
      }
    }
    return uids;
  }

  // ── World construction ────────────────────────────────────────────────────

  private build(project: LdtkProject, params: LevelParams): void {
    const levels = project.levels.filter((l) => l.layerInstances && l.worldDepth === 0);
    if (levels.length === 0) {
      console.error('[MapScene] World has no loadable levels (external level files are not supported).');
      completeAction({ outcome: 'fled', hpLost: 0, remainingHp: PLAYER_MAX_HP, itemsFound: [] });
      return;
    }

    // Shift world coordinates so the top-left-most level sits at (0,0).
    const offX = -Math.min(...levels.map((l) => l.worldX));
    const offY = -Math.min(...levels.map((l) => l.worldY));
    const worldW = Math.max(...levels.map((l) => l.worldX + offX + l.pxWid)) * SCALE;
    const worldH = Math.max(...levels.map((l) => l.worldY + offY + l.pxHei)) * SCALE;

    this.add
      .rectangle(worldW / 2, worldH / 2, worldW, worldH, 0x050508)
      .setDepth(-3);

    for (const level of levels) {
      this.buildLevel(project, level, (level.worldX + offX) * SCALE, (level.worldY + offY) * SCALE);
    }

    // Player spawn: the requested level's PlayerSpawn, else the first one found.
    const spawn =
      this.spawnPoints.find((s) => s.levelId === params.startLevel) ??
      this.spawnPoints[0];
    if (!spawn) {
      console.warn('[MapScene] No PlayerSpawn entity in world; spawning at first level centre.');
    }
    const sx = spawn?.x ?? levels[0].pxWid * SCALE / 2;
    // spawn.y is the feet line; lift the body's centre half a body above it.
    const sy = spawn ? spawn.y - PlayerController.H / 2 : levels[0].pxHei * SCALE / 2;

    this.player = new PlayerController({
      scene: this,
      x: sx,
      y: sy,
      maxHp: PLAYER_MAX_HP,
      initialHp: params.initialHp,
    });
    this.player.setLadders(this.ladderRects);
    // Solids collide normally. Semisolid platforms (including ladder caps) are
    // one-way, and additionally pass-through while the player is climbing, so a
    // ladder can top out onto / descend through the platform it threads.
    this.staticBodies.forEach((s) => this.physics.add.collider(this.player.gameObject, s));
    this.semisolidBodies.forEach((s) =>
      this.physics.add.collider(this.player.gameObject, s, undefined, () => !this.player.isClimbing),
    );
    for (const e of this.enemies) {
      this.staticBodies.forEach((s) => this.physics.add.collider(e.gameObject, s));
      this.semisolidBodies.forEach((s) => this.physics.add.collider(e.gameObject, s));
    }
    for (const z of this.exitZones) {
      this.physics.add.overlap(this.player.gameObject, z, () => this.finish('victory'));
    }

    this.hadEnemies = this.enemies.length > 0;
    if (this.exitZones.length === 0 && !this.hadEnemies) {
      console.warn('[MapScene] World has no Exit and no enemies — there is no way to win it.');
    }

    this.physics.world.setBounds(0, 0, worldW, worldH);
    this.cameras.main.setBounds(0, 0, worldW, worldH);
    this.cameras.main.startFollow(this.player.gameObject, true);

    this.interactKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.C);
    this.debugKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.V);

    const goal = this.exitZones.length > 0 ? 'Reach EXIT' : 'Defeat all enemies';
    const dbg = this.dummies.length > 0 ? '  |  V: hitboxes' : '';
    this.buildHud(`Arrows: move/aim/climb  |  X: jump  |  Z: attack  |  C: talk${dbg}  |  ${goal}`);
  }

  private buildLevel(project: LdtkProject, level: LdtkLevel, ox: number, oy: number): void {
    const insts = level.layerInstances!;

    // Background colour
    const bg = hexColor(level.bgColor ?? level.__bgColor ?? project.defaultLevelBgColor, 0x0d0d1a);
    this.add
      .rectangle(ox + (level.pxWid * SCALE) / 2, oy + (level.pxHei * SCALE) / 2, level.pxWid * SCALE, level.pxHei * SCALE, bg)
      .setDepth(-2);

    this.renderLevelTiles(project, level, ox, oy);

    for (const inst of insts) {
      if (inst.__type === 'IntGrid') this.buildCollision(project, inst, ox, oy);
      if (inst.__type === 'Entities') this.buildEntities(inst, level, ox, oy);
    }
  }

  // Draw every visual layer of a level into one canvas texture.
  // LDtk lists layers top-first, so iterate in reverse (bottom → top).
  private renderLevelTiles(project: LdtkProject, level: LdtkLevel, ox: number, oy: number): void {
    const canvas = document.createElement('canvas');
    canvas.width = level.pxWid * SCALE;
    canvas.height = level.pxHei * SCALE;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    let drewAnything = false;
    const insts = [...level.layerInstances!].reverse();

    for (const inst of insts) {
      if (!inst.visible) continue;

      const tiles = inst.gridTiles.length ? inst.gridTiles : inst.autoLayerTiles;
      if (tiles.length > 0) {
        const uid = inst.overrideTilesetUid ?? inst.__tilesetDefUid;
        const def = project.defs.tilesets.find((t) => t.uid === uid);
        const img = uid != null && this.textures.exists(TS_KEY(uid))
          ? (this.textures.get(TS_KEY(uid)).getSourceImage() as HTMLImageElement)
          : null;
        if (!def || !img) continue;

        const gs = def.tileGridSize;
        for (const t of tiles) {
          ctx.save();
          ctx.globalAlpha = (t.a ?? 1) * inst.__opacity;
          const dx = (t.px[0] + inst.__pxTotalOffsetX) * SCALE;
          const dy = (t.px[1] + inst.__pxTotalOffsetY) * SCALE;
          const flipX = (t.f & 1) !== 0;
          const flipY = (t.f & 2) !== 0;
          ctx.translate(dx + (gs * SCALE) / 2, dy + (gs * SCALE) / 2);
          ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
          ctx.drawImage(img, t.src[0], t.src[1], gs, gs, -(gs * SCALE) / 2, -(gs * SCALE) / 2, gs * SCALE, gs * SCALE);
          ctx.restore();
        }
        drewAnything = true;
      } else if (inst.__type === 'IntGrid' && inst.intGridCsv.some((v) => v > 0)) {
        // Fallback: no auto-layer rules painted yet — draw flat colour cells so
        // the map is still visible and playable.
        const layerDef = project.defs.layers.find((l) => l.uid === inst.layerDefUid);
        const gs = inst.__gridSize * SCALE;
        for (let i = 0; i < inst.intGridCsv.length; i++) {
          const v = inst.intGridCsv[i];
          if (v <= 0) continue;
          const colorHex = layerDef?.intGridValues.find((g) => g.value === v)?.color;
          ctx.fillStyle = colorHex ?? '#445566';
          const cx = (i % inst.__cWid) * gs;
          const cy = Math.floor(i / inst.__cWid) * gs;
          ctx.fillRect(cx, cy, gs, gs);
        }
        drewAnything = true;
      }
    }

    if (drewAnything) {
      const key = LEVEL_TEX(level.iid);
      if (this.textures.exists(key)) this.textures.remove(key);
      this.textures.addCanvas(key, canvas);
      this.add.image(ox, oy, key).setOrigin(0, 0).setDepth(0);
    }
  }

  // Turn IntGrid cells into static physics bodies, merging horizontal runs.
  // Cell value semantics come from the value identifier in the layer def:
  // "Semisolid" = jump-through platform, "Ladder" = climbable (no body),
  // anything else = solid.
  private buildCollision(project: LdtkProject, inst: LdtkLayerInstance, ox: number, oy: number): void {
    const layerDef = project.defs.layers.find((l) => l.uid === inst.layerDefUid);
    const valuesNamed = (name: string) =>
      new Set(
        (layerDef?.intGridValues ?? [])
          .filter((v) => (v.identifier ?? '').toLowerCase() === name)
          .map((v) => v.value),
      );
    const semisolidValues = valuesNamed('semisolid');
    const ladderValues = valuesNamed('ladder');

    const gs = inst.__gridSize * SCALE;
    for (let row = 0; row < inst.__cHei; row++) {
      let col = 0;
      while (col < inst.__cWid) {
        const v = inst.intGridCsv[row * inst.__cWid + col];
        if (v <= 0 || ladderValues.has(v)) {
          col++;
          continue;
        }
        // Extend the run while the value class (solid vs semisolid) matches
        const semi = semisolidValues.has(v);
        let end = col + 1;
        while (end < inst.__cWid) {
          const nv = inst.intGridCsv[row * inst.__cWid + end];
          if (nv <= 0 || ladderValues.has(nv) || semisolidValues.has(nv) !== semi) break;
          end++;
        }
        const w = (end - col) * gs;
        const x = ox + col * gs + w / 2;
        const y = oy + row * gs + gs / 2;
        this.staticBody(x, y, w, gs, semi);
        col = end;
      }
    }

    // Ladders: merge vertical runs per column into climbable regions.
    for (let col = 0; col < inst.__cWid; col++) {
      let row = 0;
      while (row < inst.__cHei) {
        const v = inst.intGridCsv[row * inst.__cWid + col];
        if (!ladderValues.has(v)) {
          row++;
          continue;
        }
        let end = row + 1;
        while (end < inst.__cHei && ladderValues.has(inst.intGridCsv[end * inst.__cWid + col])) end++;
        const topY = oy + row * gs;
        this.ladderRects.push(new Phaser.Geom.Rectangle(ox + col * gs, topY, gs, (end - row) * gs));
        // A one-way "cap" gives the ladder column a floor at its top so you can
        // stand where you top out — the ladder cell itself carries no body, and
        // when painted through a platform it would otherwise leave a hole.
        this.staticBody(ox + col * gs + gs / 2, topY + gs / 2, gs, gs, true);
        row = end;
      }
    }
  }

  private ladderRects: Phaser.Geom.Rectangle[] = [];

  private buildEntities(inst: LdtkLayerInstance, level: LdtkLevel, ox: number, oy: number): void {
    for (const e of inst.entityInstances) {
      // px is the entity's pivot point (our defs use bottom-centre pivots),
      // so the sprite centre sits half the entity height above it.
      const x = ox + e.px[0] * SCALE;
      const yBottom = oy + e.px[1] * SCALE;
      const yCenter = yBottom - (e.height * SCALE) / 2;

      switch (e.__identifier) {
        case 'PlayerSpawn':
          // Recorded as the FEET position: the player's body height decides
          // where its centre goes, so the spawn stays correct if that changes.
          this.spawnPoints.push({ levelId: level.identifier, x, y: yBottom });
          break;

        case 'Enemy': {
          const enemy = new Enemy({
            scene: this,
            x,
            y: yCenter,
            hp: entityField(e, 'hp', 2),
            patrolSpeed: entityField(e, 'patrolSpeed', 55),
          });
          this.enemies.push(enemy);
          break;
        }

        case 'Exit':
          this.placeExit(x, yCenter);
          break;

        case 'Item': {
          const itemId = entityField(e, 'itemId', '');
          const obj = this.textures.exists(TEX.ITEM)
            ? this.add.image(x, yCenter, TEX.ITEM).setDisplaySize(20, 20).setDepth(2)
            : this.add.rectangle(x, yCenter, 20, 20, 0xf0c040).setDepth(2);
          this.itemZones.push({ rect: obj, itemId });
          break;
        }

        case 'Dummy':
          this.dummies.push(new TrainingDummy(this, x, yCenter, TEX.DUMMY));
          break;

        case 'Npc': {
          // Talkable: pressing the interact key nearby pauses the world and
          // hands the Npc's dialogueLabel to Narrat.
          const targetId = entityField(e, 'dialogueLabel', '');
          if (this.textures.exists(TEX.NPC)) {
            this.add.image(x, yCenter, TEX.NPC).setDisplaySize(28, 56).setDepth(1);
          } else {
            this.add.rectangle(x, yCenter, 28, 56, 0x55cc44).setDepth(1);
          }
          if (targetId) {
            this.npcs.push({ x, y: yCenter, targetId });
          } else {
            console.warn('[MapScene] Npc entity without a dialogueLabel — not talkable.');
          }
          break;
        }

        default:
          console.warn(`[MapScene] Unknown entity type "${e.__identifier}" — ignored.`);
      }
    }
  }

  private itemZones: { rect: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image; itemId: string }[] = [];

  // ── Shared helpers (same behaviour as the old ActionScene) ────────────────

  private staticBody(x: number, y: number, w: number, h: number, semisolid?: boolean): void {
    const r = this.add.rectangle(x, y, w, h, 0x000000, 0);
    this.physics.add.existing(r, true);
    if (semisolid) {
      (r.body as Phaser.Physics.Arcade.StaticBody).checkCollision.down = false;
      this.semisolidBodies.push(r);
    } else {
      this.staticBodies.push(r);
    }
  }

  private placeExit(x: number, y: number): void {
    const zone = this.add.rectangle(x, y, 32, 64, 0x00cc55);
    this.physics.add.existing(zone, true);
    if (this.textures.exists(TEX.EXIT)) {
      this.add.image(x, y, TEX.EXIT).setDisplaySize(32, 64).setDepth(2);
      zone.setAlpha(0);
    }
    this.exitZones.push(zone);
  }

  // HP as a row of pips (sprite-skinned when hp_pip assets exist, coloured
  // squares otherwise) plus a themed hint line.
  private hpPips: (Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle)[] = [];
  private pipSprites = false;

  private buildHud(hint: string): void {
    this.pipSprites = this.textures.exists(TEX.PIP_FULL) && this.textures.exists(TEX.PIP_EMPTY);
    for (let i = 0; i < PLAYER_MAX_HP; i++) {
      const x = 22 + i * 20;
      const pip = this.pipSprites
        ? this.add.image(x, 22, TEX.PIP_FULL).setDisplaySize(16, 16)
        : this.add.rectangle(x, 22, 14, 14, 0xf0c84a);
      pip.setScrollFactor(0).setDepth(100);
      this.hpPips.push(pip);
    }
    this.refreshHud();

    this.add.text(16, 38, hint, {
      fontSize: '12px',
      color: COLORS.textDim,
      fontFamily: FONTS.body,
    }).setScrollFactor(0).setDepth(100);
  }

  private refreshHud(): void {
    const hp = Math.max(0, this.player.hp);
    this.hpPips.forEach((pip, i) => {
      const full = i < hp;
      if (pip instanceof Phaser.GameObjects.Image) {
        pip.setTexture(full ? TEX.PIP_FULL : TEX.PIP_EMPTY).setDisplaySize(16, 16);
      } else {
        pip.setFillStyle(full ? 0xf0c84a : 0x3a2e1a);
      }
    });
  }

  // ── Combat tuning aids ────────────────────────────────────────────────────

  private updateDummies(delta: number): void {
    if (this.dummies.length === 0) return;
    // One hit per swing, cleared when the swing ends — same rule as enemies.
    const attacking = this.player.isAttacking;
    if (this.wasAttacking && !attacking) {
      this.dummies.forEach((d) => { d.hitThisSwing = false; });
    }
    this.wasAttacking = attacking;
    this.dummies.forEach((d) => d.check(this.player, delta));
  }

  // V toggles outlines of the player's body and its live sword box, so the
  // frames where the hitbox actually exists are visible.
  private updateDebugOverlay(): void {
    if (Phaser.Input.Keyboard.JustDown(this.debugKey)) {
      if (this.debugGfx) {
        this.debugGfx.destroy();
        this.debugGfx = undefined;
      } else {
        this.debugGfx = this.add.graphics().setDepth(200);
      }
    }
    if (!this.debugGfx) return;

    const g = this.debugGfx;
    g.clear();

    const pb = this.player.bodyBounds;
    g.lineStyle(1, 0x44aaff, 0.9).strokeRect(pb.x, pb.y, pb.width, pb.height);

    for (const d of this.dummies) {
      g.lineStyle(1, 0xddaa55, 0.6)
        .strokeRect(d.bounds.x, d.bounds.y, d.bounds.width, d.bounds.height);
    }

    const sword = this.player.attackHitboxBounds;
    if (sword) {
      g.lineStyle(1, 0xff4444, 1).strokeRect(sword.x, sword.y, sword.width, sword.height);
      g.fillStyle(0xff4444, 0.25).fillRect(sword.x, sword.y, sword.width, sword.height);
    }
  }

  private finish(outcome: 'victory' | 'defeat'): void {
    if (this.finished) return;
    this.finished = true;
    completeAction({
      outcome,
      hpLost: this.hpLost,
      remainingHp: this.player.hp,
      itemsFound: this.itemsFound,
    });
  }

  // ── Deferred interrupts ───────────────────────────────────────────────────
  //
  // Dialogue freezes the world, so it waits for a beat where freezing reads
  // naturally rather than snapping the player rigid mid-leap or mid-wind-up.
  // The triggering event still lands the instant it happens — a coin vanishes
  // when you touch it — only the hand-off to Narrat is held back.

  private pendingInterrupts: { outcome: ActionOutcome; target?: string }[] = [];
  private pendingWaitMs = 0;
  // Nothing is worth stranding a story beat over: past this the interrupt runs
  // regardless of what the player is doing.
  private static readonly INTERRUPT_MAX_WAIT_MS = 2000;

  // Feet down or holding a ladder, with no swing in flight, not reeling from a
  // hit, and past the landing squat. Walking and climbing are fine — a freeze
  // mid-stride or mid-rung reads far better than one mid-leap or mid-crouch.
  private get playerSettled(): boolean {
    return (this.player.onGround || this.player.isClimbing)
      && !this.player.isAttacking
      && !this.player.isStunned
      && !this.player.isLanding;
  }

  private queueInterrupt(outcome: ActionOutcome, target?: string): void {
    if (this.finished) return;
    // Mashing the talk key shouldn't stack up repeats of the same conversation.
    if (this.pendingInterrupts.some((p) => p.outcome === outcome && p.target === target)) return;
    this.pendingInterrupts.push({ outcome, target });
  }

  private flushInterrupts(delta: number): void {
    if (this.finished || this.pendingInterrupts.length === 0) return;

    this.pendingWaitMs += delta;
    if (!this.playerSettled && this.pendingWaitMs < MapScene.INTERRUPT_MAX_WAIT_MS) return;

    this.pendingWaitMs = 0;
    const next = this.pendingInterrupts.shift()!;
    this.interrupt(next.outcome, next.target);
  }

  // Pause the live world and hand control to Narrat. The scene keeps all its
  // state (positions, dead enemies, taken items) and resumes via
  // resumeFromNarrat() when the Narrat script calls run_level again.
  private interrupt(outcome: ActionOutcome, target?: string): void {
    if (this.finished) return;
    completeAction({
      outcome,
      target,
      hpLost: this.hpLost,
      remainingHp: this.player.hp,
      itemsFound: this.itemsFound,
    });
    this.scene.pause();
  }

  // Called by the plugin when Narrat re-enters run_level with this instance
  // still alive. Clears stale key states so presses made during dialogue
  // don't fire actions on the first resumed frame.
  resumeFromNarrat(): void {
    this.input.keyboard?.resetKeys();
    this.scene.resume();
  }

  // ── Game loop ─────────────────────────────────────────────────────────────

  update(_time: number, delta: number): void {
    if (this.finished || !this.player) return;
    this.player.update(delta);
    this.refreshHud();
    this.updateDummies(delta);
    this.updateDebugOverlay();

    // Interact — talk to a nearby Npc (pauses the world, hands its label to Narrat)
    if (Phaser.Input.Keyboard.JustDown(this.interactKey)) {
      const pb = this.player.bodyBounds;
      const npc = this.npcs.find(
        (n) => Math.abs(n.x - pb.centerX) <= 56 && Math.abs(n.y - pb.centerY) <= 64,
      );
      if (npc) this.queueInterrupt('interact', npc.targetId);
    }

    // Item pickup — each pickup pauses and reports to Narrat, which decides
    // whether anything story-worthy happens before resuming.
    if (this.itemZones.length > 0) {
      const pb = this.player.bodyBounds;
      const hit = this.itemZones.find((z) => Phaser.Geom.Rectangle.Overlaps(pb, z.rect.getBounds()));
      if (hit) {
        // The pickup itself lands immediately — only the dialogue waits.
        this.itemZones = this.itemZones.filter((z) => z !== hit);
        if (hit.itemId) this.itemsFound.push(hit.itemId);
        hit.rect.destroy();
        this.queueInterrupt('item', hit.itemId);
      }
    }

    const { hpDealt, playerDied } = this.combat.update(this.player, this.enemies, delta);
    this.enemies = this.enemies.filter((e) => !e.isDead);
    this.hpLost += hpDealt;

    if (playerDied) {
      this.finish('defeat');
    } else if (this.hadEnemies && this.enemies.length === 0) {
      if (this.exitZones.length === 0) {
        // Exit-less worlds are encounter rooms: clearing them IS the victory.
        this.finish('victory');
      } else if (!this.clearedFired) {
        this.clearedFired = true;
        this.queueInterrupt('cleared');
      }
    }

    // Last, so it judges the state this frame actually ended in. Terminal
    // outcomes above are immediate — only dialogue waits for a clean moment.
    this.flushInterrupts(delta);
  }
}
