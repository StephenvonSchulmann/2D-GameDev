import * as Phaser from 'phaser';
import { TEX } from '../textures';
import { SCALE } from '../constants';
import { sheetsFor } from '../../../ui/theme';

export interface PlayerConfig {
  scene: Phaser.Scene;
  x: number;
  y: number;
  maxHp: number;
  initialHp?: number; // omit to start at full health
}

export type AttackHeight = 'high' | 'mid' | 'low';

// Attack lanes, measured off each jab sheet's extension frame: the centre of
// the blade's band above the feet, in native px. Re-measure when the art
// changes. All three jabs are expected to reach the same distance — that's an
// art constraint, not something the hitbox compensates for.
const JAB_LANE: Record<AttackHeight, number> = { high: 33, mid: 28, low: 18 };

// The spear tip reaches 44 native px from the body's centre line, so the box
// runs from the body's edge (8 native) out to the tip. Kept short vertically so
// the three lanes stay genuinely distinct zones.
const SWORD_W = 36 * SCALE;
const SWORD_H = 8 * SCALE;

// Zelda II-style committed moveset:
//   Left/Right — walk (instant on ground, sluggish steering in air)
//   Down       — crouch (works airborne too) / climb down (on ladder)
//   Up         — aim high (with attack) / climb up (on ladder)
//   X          — jump: fixed arc, committed at takeoff. Crouch-jumping works.
//   Z          — attack: discrete press, aim locked at swing start,
//                halts you while grounded. Shield drops during the swing.
// The shield is passive and blocks ranged/weapon attacks only (when those
// exist) — body contact with enemies always hurts.
//
// Physics layout: `gameObject` is an INVISIBLE fixed-size anchor of 1×3 tiles
// (16×48 native → 32×96 on screen). Crouching resizes only the body inside that
// frame (bottom-anchored via offset) — resizing/repositioning the game object
// mid-motion desyncs Phaser's body↔transform mirroring and caused fall-throughs
// and position pops. A separate `visual` tracks the body's live position each
// frame, as do the sword and shield, so nothing lags behind the physics.
//
// The drawn sprite is WIDER than the hitbox (a 64-native cell against a 16-wide
// torso) so the spear and shield swing outside it, and it is anchored by the
// FEET rather than the centre, so it stays planted when the body resizes.
export class PlayerController {
  readonly gameObject: Phaser.GameObjects.Rectangle;
  private readonly visual: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Sprite;
  private readonly body: Phaser.Physics.Arcade.Body;
  private readonly cursors: Phaser.Types.Input.Keyboard.CursorKeys;
  private readonly jumpKey: Phaser.Input.Keyboard.Key;
  private readonly attackKey: Phaser.Input.Keyboard.Key;

  private readonly swordVisual: Phaser.GameObjects.Rectangle;
  private readonly shieldVisual: Phaser.GameObjects.Rectangle;
  // True when a real player texture is loaded. The placeholder sword/shield
  // gizmos only show in rectangle mode — a sprite is expected to draw its own
  // weapon and shield into the art, so the floating rects are suppressed.
  private readonly usingSprite: boolean;

  hp: number;
  readonly maxHp: number;
  isAttacking = false;
  attackHeight: AttackHeight = 'mid';
  isCrouching = false;
  isClimbing = false;
  facing: 'left' | 'right' = 'right';

  private attackSwingTimer = 0;
  private postAttackCooldown = 0;
  private stunRemaining = 0;
  private iframesRemaining = 0;
  private ladders: Phaser.Geom.Rectangle[] = [];
  private currentLadder: Phaser.Geom.Rectangle | null = null;
  private ladderCooldown = 0;

  // Exposed to scenes for AABB overlap checks against enemies.
  // Non-null only while an attack is active.
  attackHitboxBounds: Phaser.Geom.Rectangle | null = null;

  private static readonly SPEED = 140;
  private static readonly AIR_ACCEL = 600;   // px/s² of steering while airborne
  private static readonly JUMP_VELOCITY = -560;
  private static readonly GRAVITY = 1800;    // heavy: fast rise, faster fall
  private static readonly CLIMB_SPEED = 100;
  private static readonly LADDER_REGRAB_MS = 250;
  // Used only when there's no jab animation to measure; otherwise the swing's
  // length comes from the art (see attackDurationMs below).
  private static readonly ATTACK_FALLBACK_FRAME_MS = 125;
  private static readonly ATTACK_COOLDOWN_MS = 500;

  // Swing timing is derived from the jab animation so the two cannot drift:
  // the swing lasts exactly as long as the animation, and the blade is out for
  // every frame after the first (the wind-up).
  private readonly attackDurationMs: number;
  private readonly attackWindupMs: number;
  private static readonly KNOCKBACK_VX = 220;
  private static readonly KNOCKBACK_VY = -180;
  private static readonly STUN_DURATION_MS = 550;
  private static readonly IFRAMES_DURATION_MS = 900;

  // Hitbox (fixed frame) and body height per stance, in native px × SCALE.
  // 1 tile wide × 3 tall standing, 2 tall crouched — the art may overhang it.
  private static readonly W = 16 * SCALE;
  /** Standing body height. Scenes read it to place spawns by the feet line. */
  static readonly H = 48 * SCALE;
  private static readonly CROUCH_H = 32 * SCALE;


  // Animation keys are namespaced so they can't collide with other actors'.
  private static readonly ANIM = (key: string) => `player_${key}`;
  // Below this vertical speed the leap counts as hanging at its apex.
  private static readonly APEX_VY = 120;
  // How long the landing pose holds after touching down.
  private static readonly LAND_POSE_MS = 140;

  private readonly animated: boolean;
  // Unprefixed keys of every animation that actually got registered, so poses
  // can fall back cleanly when a motion has no art yet.
  private readonly animKeys = new Set<string>();
  private currentAnim: string | null = null;
  private animLock = false;      // a one-shot pose is playing; don't override it
  private wasOnGround = true;
  private landingMs = 0;

  constructor({ scene, x, y, maxHp, initialHp }: PlayerConfig) {
    this.maxHp = maxHp;
    this.hp = initialHp ?? maxHp;

    // Invisible physics anchor (no fill, never resized)
    this.gameObject = scene.add.rectangle(x, y, PlayerController.W, PlayerController.H);
    scene.physics.add.existing(this.gameObject);
    this.body = this.gameObject.body as Phaser.Physics.Arcade.Body;
    this.body.setGravityY(PlayerController.GRAVITY);
    this.body.setCollideWorldBounds(true);
    this.body.setMaxVelocityY(900);

    // The thing you actually see. Sprites are feet-anchored (origin y = 1) and
    // drawn at full cell size; the rectangle placeholder matches the hitbox.
    // setScale rather than setDisplaySize: cells are drawn 1:1 at native
    // resolution × SCALE, so sheets with different cell sizes stay consistent.
    this.visual = scene.textures.exists(TEX.PLAYER)
      ? scene.add.sprite(x, y, TEX.PLAYER).setOrigin(0.5, 1).setScale(SCALE)
      : scene.add.rectangle(x, y, PlayerController.W, PlayerController.H, 0x4499ee);
    this.visual.setDepth(4);
    this.usingSprite = this.visual instanceof Phaser.GameObjects.Sprite;

    // Register every animation across the player's sheets. Each motion is its
    // own file, and playing an animation switches the sprite's texture with it.
    // Any sheet that failed to load is skipped, so partial art never breaks a
    // run — those poses just fall through to whatever else is available.
    let anyAnim = false;
    for (const sheet of sheetsFor('player')) {
      if (!scene.textures.exists(sheet.id)) continue;
      for (const a of sheet.anims ?? []) {
        anyAnim = true;
        this.animKeys.add(a.key);
        const key = PlayerController.ANIM(a.key);
        if (scene.anims.exists(key)) continue;
        scene.anims.create({
          key,
          frames: scene.anims.generateFrameNumbers(sheet.id, { start: a.from, end: a.to }),
          frameRate: a.fps,
          repeat: a.repeat ?? -1,
        });
      }
    }
    this.animated = this.usingSprite && anyAnim;

    // Tuning `fps` on the jab in the manifest now moves the hitbox with the art.
    const jab = sheetsFor('player')
      .flatMap((s) => s.anims ?? [])
      .find((a) => a.key === 'attack_mid');
    const frameMs = jab ? 1000 / jab.fps : PlayerController.ATTACK_FALLBACK_FRAME_MS;
    this.attackWindupMs = frameMs;
    this.attackDurationMs = frameMs * (jab ? jab.to - jab.from + 1 : 2);

    // Sword visual — hidden until a swing
    this.swordVisual = scene.add.rectangle(0, 0, SWORD_W, SWORD_H, 0xffffff);
    this.swordVisual.setVisible(false);
    this.swordVisual.setDepth(5);

    // Shield visual — a slab held in front whenever the shield is up
    this.shieldVisual = scene.add.rectangle(0, 0, 8, 26, 0xbbccdd);
    this.shieldVisual.setDepth(5);

    const kb = scene.input.keyboard!;
    this.cursors = kb.createCursorKeys();
    this.jumpKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.X);
    this.attackKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.Z);
  }

  // The scene registers climbable regions (world-space rects) after map build.
  setLadders(ladders: Phaser.Geom.Rectangle[]): void {
    this.ladders = ladders;
  }

  // Live physics-body bounds — use this for hit checks instead of
  // gameObject.getBounds(), which is both a frame stale and full-frame-sized
  // even while crouched.
  get bodyBounds(): Phaser.Geom.Rectangle {
    return new Phaser.Geom.Rectangle(this.body.x, this.body.y, this.body.width, this.body.height);
  }

  // Named reads of the live body. These must come from the BODY, not the game
  // object: the physics step runs before Scene.update and the transform is only
  // written back afterwards, so gameObject.x/y lag a frame here and drawing
  // from them makes the sprite shimmer against the camera while moving.
  //
  // The body stays bottom-anchored inside its frame, so feetY holds in either
  // stance — EXCEPT in the remainder of a frame where the body was resized.
  // setSize recomputes the centre from the body's existing position, and
  // Arcade only re-derives that position from the transform on its next step,
  // so these read a stance's worth too high until then. Anything running right
  // after setCrouching must capture what it needs beforehand.
  private get feetY(): number {
    return this.body.bottom;
  }

  private get centreX(): number {
    return this.body.center.x;
  }

  private get bodyHeight(): number {
    return this.body.height;
  }

  // The shield guards the front whenever the player isn't mid-swing, stunned,
  // or on a ladder. It blocks blockable attacks (projectiles / weapon swings)
  // — not body contact. Attacking is what opens you up.
  get shieldActive(): boolean {
    return !this.isAttacking && !this.isClimbing && this.stunRemaining <= 0 && !this.isDead;
  }

  // hitDir: the direction the hit came FROM, so knockback goes the opposite way.
  // Returns true if damage landed (false when blocked by iframes).
  takeDamage(amount: number, hitDir: 'left' | 'right'): boolean {
    if (this.iframesRemaining > 0) return false;
    this.hp = Math.max(0, this.hp - amount);

    if (this.isClimbing) this.stopClimbing();

    const vx = hitDir === 'left'
      ? PlayerController.KNOCKBACK_VX
      : -PlayerController.KNOCKBACK_VX;
    this.body.setVelocityX(vx);
    this.body.setVelocityY(PlayerController.KNOCKBACK_VY);
    this.stunRemaining = PlayerController.STUN_DURATION_MS;

    if (this.isAttacking) this.endSwing();

    this.iframesRemaining = PlayerController.IFRAMES_DURATION_MS;
    return true;
  }

  // Gentle push when the shield eats a blockable hit — separation, not punishment.
  shieldPush(hitDir: 'left' | 'right'): void {
    this.body.setVelocityX(hitDir === 'left' ? 70 : -70);
  }

  get isDead(): boolean {
    return this.hp <= 0;
  }

  get onGround(): boolean {
    return this.body.blocked.down;
  }

  get isStunned(): boolean {
    return this.stunRemaining > 0;
  }

  /** True through the landing squat — a transition, not a resting state. */
  get isLanding(): boolean {
    return this.landingMs > 0;
  }

  /** Milliseconds into the current swing, or null when not swinging. */
  get attackElapsedMs(): number | null {
    return this.isAttacking ? this.attackDurationMs - this.attackSwingTimer : null;
  }

  /** Total length of a swing, for read-outs. */
  get attackLengthMs(): number {
    return this.attackDurationMs;
  }

  update(delta: number): void {
    // Tick timers
    if (this.stunRemaining > 0) this.stunRemaining -= delta;
    if (this.postAttackCooldown > 0) this.postAttackCooldown -= delta;
    if (this.ladderCooldown > 0) this.ladderCooldown -= delta;

    // Landing window opens on the frame the feet touch down from the air. It
    // is tracked here rather than alongside the pose because it's a state in
    // its own right — the scene treats it as "still in motion".
    if (this.onGround && !this.wasOnGround) this.landingMs = PlayerController.LAND_POSE_MS;
    else if (this.landingMs > 0) this.landingMs -= delta;
    this.wasOnGround = this.onGround;
    if (this.iframesRemaining > 0) {
      this.iframesRemaining -= delta;
      // Flicker to signal invincibility
      this.visual.setAlpha(Math.floor(this.iframesRemaining / 80) % 2 === 0 ? 0.3 : 1);
    } else {
      this.visual.setAlpha(1);
    }

    // Keep the visual glued to the live body position — even while stunned,
    // knockback still moves the body.
    this.syncVisual();

    if (this.stunRemaining > 0) {
      // Input stays locked through the stun; knockback still moves the body.
      this.swordVisual.setVisible(false);
      this.shieldVisual.setVisible(false);
    } else {
      if (this.isClimbing) {
        this.updateClimbing();
      } else {
        this.updateNormal(delta);
      }

      if (this.isAttacking) this.updateSwing(delta);
      this.updateShieldVisual();
    }

    // Pose last, so it reflects the state this frame just produced. Choosing it
    // first meant a swing's art trailed its hitbox by a frame.
    this.updateAnimation();
  }

  private syncVisual(): void {
    if (this.visual instanceof Phaser.GameObjects.Sprite) {
      // Feet-anchored, so the sprite stays planted when the body resizes for a
      // crouch. Art is drawn facing right; flipX mirrors it about the cell
      // centre, where the torso sits. (The sprite's scale is unaffected.)
      this.visual.setPosition(this.centreX, this.feetY);
      this.visual.setFlipX(this.facing === 'left');
    } else {
      this.visual.setPosition(this.centreX, this.feetY - this.bodyHeight / 2);
    }
  }

  // Which pose the body's current state calls for. A swing outranks everything
  // but a ladder, and reads the same in the air as on the ground.
  private poseKey(): string {
    // A swing outranks the ladder: attacks are allowed from it, and the pose
    // has to show what the hitbox is doing.
    if (this.isAttacking) return `attack_${this.attackHeight}`;
    if (this.isClimbing) return 'climb';
    if (!this.onGround) {
      const vy = this.body.velocity.y;
      if (vy < -PlayerController.APEX_VY) return 'jump_rise';
      if (vy > PlayerController.APEX_VY) return 'jump_fall';
      return 'jump_apex';
    }
    if (this.landingMs > 0) return 'jump_land';
    if (this.isCrouching) return 'crouch';
    if (Math.abs(this.body.velocity.x) > 5 && !this.isStunned) return 'run';
    return 'idle';
  }

  // The pose a state asks for may have no art yet. An unmade attack height
  // borrows the mid jab; anything else rests on idle.
  private resolvePose(): string {
    const want = this.poseKey();
    if (this.animKeys.has(want)) return want;
    if (want.startsWith('attack_') && this.animKeys.has('attack_mid')) return 'attack_mid';
    return 'idle';
  }

  private updateAnimation(): void {
    if (!this.animated) return;
    const sprite = this.visual as Phaser.GameObjects.Sprite;

    if (this.animLock) return;

    const key = PlayerController.ANIM(this.resolvePose());
    if (key !== this.currentAnim) {
      this.currentAnim = key;
      sprite.anims.resume();
      sprite.play(key, true);
    }

    // The ladder loop only advances while you're actually moving on it — but
    // not while swinging, or the jab would freeze on its first frame.
    if (this.isClimbing && !this.isAttacking) {
      if (this.body.velocity.y === 0) sprite.anims.pause();
      else sprite.anims.resume();
    }
  }

  // Play a pose through to its last frame before state-driven poses resume.
  private playOneShot(key: string): void {
    if (!this.animated || !this.animKeys.has(key)) return;
    const sprite = this.visual as Phaser.GameObjects.Sprite;
    this.animLock = true;
    this.currentAnim = PlayerController.ANIM(key);
    sprite.anims.resume();
    sprite.play(this.currentAnim, true);
    sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      this.animLock = false;
    });
  }

  // ── Grounded / airborne movement ──────────────────────────────────────────

  private updateNormal(delta: number): void {
    // Crouch state — simply "Down held" (airborne included); locked while a
    // swing is active so aim can't shift mid-attack.
    if (!this.isAttacking) {
      const wantCrouch = this.cursors.down.isDown;
      if (wantCrouch !== this.isCrouching) this.setCrouching(wantCrouch);
    }

    // Horizontal movement.
    // Grounded: instant, but a grounded swing or a crouch roots you.
    // Airborne: only gentle steering — the jump arc is committed at takeoff.
    const dir = this.cursors.left.isDown ? -1 : this.cursors.right.isDown ? 1 : 0;
    if (dir !== 0 && !this.isAttacking) this.facing = dir === -1 ? 'left' : 'right';

    if (this.onGround) {
      if (this.isCrouching || this.isAttacking) {
        this.body.setVelocityX(0);
      } else {
        this.body.setVelocityX(dir * PlayerController.SPEED);
      }
    } else {
      const vx = this.body.velocity.x + dir * PlayerController.AIR_ACCEL * (delta / 1000);
      this.body.setVelocityX(Phaser.Math.Clamp(vx, -PlayerController.SPEED, PlayerController.SPEED));
    }

    // Ladder entry (with a cooldown after any exit so hops/top-outs stick):
    //  - Up grabs only when there is ladder below your feet to climb
    //  - Down grabs from standing on the ladder's top lip, or in the air
    if (!this.isAttacking && this.ladderCooldown <= 0) {
      const ladder = this.findLadder();
      if (ladder) {
        const ladderBelowFeet = this.feetY > ladder.y + 4;
        if (this.cursors.up.isDown && ladderBelowFeet) {
          this.startClimbing(ladder);
          return;
        }
        if (this.cursors.down.isDown &&
            (this.standingAboveLadder(ladder) || (!this.onGround && ladderBelowFeet))) {
          this.startClimbing(ladder);
          return;
        }
      }
    }

    // Jump — X only, grounded, not mid-swing. Fixed arc; crouch-jumping works.
    if (this.jumpKey.isDown && this.onGround && !this.isAttacking) {
      this.body.setVelocityY(PlayerController.JUMP_VELOCITY);
    }

    // Aim: crouched = legs, Up held = head, otherwise chest.
    this.tryStartAttack(this.isCrouching ? 'low' : this.cursors.up.isDown ? 'high' : 'mid');
  }

  // ── Attacking ─────────────────────────────────────────────────────────────

  // A discrete, committed press; aim locks at swing start. Shared by grounded
  // and ladder states, which only differ in how they read the lane.
  private tryStartAttack(height: AttackHeight): void {
    if (this.isAttacking || this.postAttackCooldown > 0) return;
    if (!Phaser.Input.Keyboard.JustDown(this.attackKey)) return;

    this.isAttacking = true;
    this.attackSwingTimer = this.attackDurationMs;
    this.attackHeight = height;
    if (this.visual instanceof Phaser.GameObjects.Rectangle) this.visual.setFillStyle(0xffffff);
  }

  private updateSwing(delta: number): void {
    this.attackSwingTimer -= delta;

    // Nothing is out in front during the wind-up, so nothing can be hit with it.
    // The hitbox appears with the thrust and vanishes with the swing.
    const extended = this.attackSwingTimer <= this.attackDurationMs - this.attackWindupMs;

    if (extended) {
      const halfW = PlayerController.W / 2;
      const swordX = this.facing === 'right'
        ? this.centreX + halfW + SWORD_W / 2
        : this.centreX - halfW - SWORD_W / 2;
      const swordY = this.laneY(this.attackHeight);

      this.swordVisual.setPosition(swordX, swordY);
      this.attackHitboxBounds = new Phaser.Geom.Rectangle(
        swordX - SWORD_W / 2, swordY - SWORD_H / 2, SWORD_W, SWORD_H,
      );
      if (!this.usingSprite) this.swordVisual.setVisible(true);
    } else {
      this.attackHitboxBounds = null;
      this.swordVisual.setVisible(false);
    }

    if (this.attackSwingTimer <= 0) {
      this.endSwing();
      this.postAttackCooldown = PlayerController.ATTACK_COOLDOWN_MS;
    }
  }

  // World-space Y of an attack lane, anchored to the feet so it is
  // consistent whether standing or crouched.
  private laneY(height: AttackHeight): number {
    return this.feetY - JAB_LANE[height] * SCALE;
  }

  private endSwing(): void {
    this.isAttacking = false;
    this.attackHitboxBounds = null;
    this.swordVisual.setVisible(false);
    if (this.visual instanceof Phaser.GameObjects.Rectangle) this.visual.setFillStyle(0x4499ee);
  }

  // ── Crouching ─────────────────────────────────────────────────────────────

  // Resize only the BODY, bottom-anchored inside the fixed frame. The game
  // object is untouched, so velocity, contact flags, and transform sync all
  // carry through cleanly.
  private setCrouching(crouch: boolean): void {
    if (crouch === this.isCrouching) return;
    // The feet don't move across a stance change — that's the whole point of
    // the bottom-anchored offset. Capture them BEFORE the resize, because
    // body.bottom/center are unreliable straight afterwards (see feetY).
    const footY = this.body.bottom;

    this.isCrouching = crouch;
    const h = crouch ? PlayerController.CROUCH_H : PlayerController.H;
    this.body.setSize(PlayerController.W, h, false);
    this.body.setOffset(0, PlayerController.H - h);

    // Placed from the captured feet rather than via syncVisual, which would
    // read the body mid-resize and pop the sprite for a frame. The placeholder
    // rectangle shrinks with the body; real art keeps its full cell, since
    // squashing the sprite would just distort it. A crouch pose replaces this.
    if (this.visual instanceof Phaser.GameObjects.Rectangle) {
      this.visual.setDisplaySize(PlayerController.W, h);
      this.visual.setPosition(this.centreX, footY - h / 2);
    } else {
      this.visual.setPosition(this.centreX, footY);
    }
  }

  // ── Ladders ───────────────────────────────────────────────────────────────

  private findLadder(): Phaser.Geom.Rectangle | null {
    const cx = this.centreX;
    const cy = this.feetY - this.bodyHeight / 2;
    for (const l of this.ladders) {
      // Grab range: horizontally near the ladder's centre line, vertically
      // overlapping it (or standing just above its top for climb-down).
      if (Math.abs(cx - (l.x + l.width / 2)) <= 24 &&
          cy >= l.y - PlayerController.H && cy <= l.y + l.height) {
        return l;
      }
    }
    return null;
  }

  private standingAboveLadder(l: Phaser.Geom.Rectangle): boolean {
    return this.onGround && Math.abs(this.feetY - l.y) <= 6;
  }

  private startClimbing(ladder: Phaser.Geom.Rectangle): void {
    // Captured before the uncrouch below, which leaves body.bottom/center stale
    // for the rest of the frame. Reading them afterwards reported the feet a
    // tile low, and reset()ing there dropped the player through the floor.
    const footY = this.body.bottom;
    if (this.isCrouching) this.setCrouching(false);
    this.isClimbing = true;
    this.currentLadder = ladder;
    // Snap onto the ladder's centre line without moving the feet. reset() syncs
    // body+transform+prev and zeroes velocity in one go — unlike writing to
    // body.position, which corrupts the delta postUpdate applies to the
    // transform and teleports the player.
    this.body.reset(ladder.x + ladder.width / 2, footY - PlayerController.H / 2);
    this.body.setAllowGravity(false);
  }

  private stopClimbing(hopVelocity = 0): void {
    this.isClimbing = false;
    this.currentLadder = null;
    this.ladderCooldown = PlayerController.LADDER_REGRAB_MS;
    this.body.setAllowGravity(true);
    if (hopVelocity !== 0) this.body.setVelocityY(hopVelocity);
  }

  private updateClimbing(): void {
    const l = this.currentLadder!;

    // Left/Right don't move you on a ladder, but they still pick a side to
    // face — otherwise a ladder attack could only ever go one way.
    if (!this.isAttacking) {
      if (this.cursors.left.isDown) this.facing = 'left';
      else if (this.cursors.right.isDown) this.facing = 'right';
    }

    // A swing halts the climb while it plays, the same way it roots you on the
    // ground.
    if (this.isAttacking) {
      this.body.setVelocityY(0);
    } else if (this.cursors.up.isDown) {
      this.body.setVelocityY(-PlayerController.CLIMB_SPEED);
    } else if (this.cursors.down.isDown) {
      this.body.setVelocityY(PlayerController.CLIMB_SPEED);
    } else {
      this.body.setVelocityY(0);
    }
    this.body.setVelocityX(0);

    // One sideways stab off the ladder — no lanes. Up/Down stay dedicated to
    // climbing, so there's nothing to aim with and nothing worth aiming at.
    this.tryStartAttack('mid');

    // Hop off — not mid-swing, matching the grounded jump.
    if (Phaser.Input.Keyboard.JustDown(this.jumpKey) && !this.isAttacking) {
      this.stopClimbing(-250);
      return;
    }
    // Topped out: feet at the ladder's top — snap them exactly onto the lip
    // and exit. No hop: a hop re-entered the ladder and ratcheted upward.
    if (this.cursors.up.isDown && !this.isAttacking && this.feetY <= l.y) {
      this.stopClimbing();
      this.body.reset(l.x + l.width / 2, l.y - PlayerController.H / 2);
      this.syncVisual();
      this.playOneShot('climb_exit');
      return;
    }
    // Reached solid ground below
    if (this.body.blocked.down && this.cursors.down.isDown) {
      this.stopClimbing();
      return;
    }
    // Left the ladder region entirely (fell past the bottom, etc.)
    if (this.body.top > l.y + l.height + 4 || this.feetY > l.y + l.height + 8) {
      this.stopClimbing();
    }
  }

  // ── Shield ────────────────────────────────────────────────────────────────

  private updateShieldVisual(): void {
    // With real art the shield lives in the sprite; skip the placeholder slab.
    if (this.usingSprite || !this.shieldActive) {
      this.shieldVisual.setVisible(false);
      return;
    }
    const halfW = PlayerController.W / 2;
    const sx = this.facing === 'right'
      ? this.centreX + halfW + 5
      : this.centreX - halfW - 5;
    // Held at chest height standing, guarding low when crouched
    const sy = this.feetY - (this.isCrouching ? 12 : 25) * SCALE;
    this.shieldVisual.setPosition(sx, sy);
    this.shieldVisual.setVisible(true);
  }

  destroy(): void {
    this.swordVisual.destroy();
    this.shieldVisual.destroy();
    this.visual.destroy();
    this.gameObject.destroy();
  }
}
