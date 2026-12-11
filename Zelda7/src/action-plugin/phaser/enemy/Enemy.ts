import * as Phaser from 'phaser';
import { TEX } from '../textures';

export interface EnemyConfig {
  scene: Phaser.Scene;
  x: number;
  y: number;
  hp?: number;
  patrolSpeed?: number;
}

const KNOCKBACK_VX = 220;
const KNOCKBACK_VY = -180;
const KNOCKBACK_DUR_MS = 250;

// Colour states
const COL_NORMAL   = 0xcc3333;
const COL_HIT      = 0xffffff;
const COL_RECOVER  = 0xff8888;

export class Enemy {
  readonly gameObject: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Sprite;
  readonly body: Phaser.Physics.Arcade.Body;

  hp: number;
  readonly maxHp: number;
  private patrolDir: 1 | -1 = 1;
  private readonly patrolSpeed: number;

  private knockbackMs = 0;
  private flashMs = 0;

  // Set true when this enemy is struck during a swing.
  // Cleared by the scene when the player's attack animation ends.
  // Prevents one swing from dealing multiple frames of damage.
  hitThisSwing = false;

  constructor({ scene, x, y, hp = 3, patrolSpeed = 60 }: EnemyConfig) {
    this.maxHp = hp;
    this.hp = hp;
    this.patrolSpeed = patrolSpeed;

    this.gameObject = scene.textures.exists(TEX.ENEMY)
      ? scene.add.sprite(x, y, TEX.ENEMY).setDisplaySize(32, 64)
      : scene.add.rectangle(x, y, 32, 64, COL_NORMAL);
    scene.physics.add.existing(this.gameObject);
    this.body = this.gameObject.body as Phaser.Physics.Arcade.Body;
    this.body.setCollideWorldBounds(true);
    this.body.setGravityY(600);
    this.body.setVelocityX(this.patrolSpeed);
  }

  // Called by the scene when the player's sword hitbox overlaps this enemy.
  // knockbackDir: the direction the enemy should fly ('right' = positive X).
  takeHit(knockbackDir: 'left' | 'right'): void {
    if (this.hitThisSwing) return;
    this.hitThisSwing = true;

    this.hp--;
    this.flashMs = 80;

    if (!this.isDead) {
      const vx = knockbackDir === 'right' ? KNOCKBACK_VX : -KNOCKBACK_VX;
      this.body.setVelocity(vx, KNOCKBACK_VY);
      this.knockbackMs = KNOCKBACK_DUR_MS;
    }
  }

  // Bounced off the player's shield: pushed back, no damage taken.
  deflect(dir: 'left' | 'right'): void {
    if (this.knockbackMs > 0) return;
    const vx = dir === 'right' ? 160 : -160;
    this.body.setVelocity(vx, -80);
    this.knockbackMs = 180;
  }

  get isDead(): boolean {
    return this.hp <= 0;
  }

  update(delta: number): void {
    // Flash on hit
    if (this.flashMs > 0) {
      this.flashMs -= delta;
      if (this.gameObject instanceof Phaser.GameObjects.Rectangle)
        this.gameObject.setFillStyle(this.flashMs > 0 ? COL_HIT : COL_RECOVER);
    }

    // During knockback, don't apply patrol velocity
    if (this.knockbackMs > 0) {
      this.knockbackMs -= delta;
      if (this.knockbackMs <= 0) {
        // Resume patrol in same direction
        this.body.setVelocityX(this.patrolSpeed * this.patrolDir);
        if (this.gameObject instanceof Phaser.GameObjects.Rectangle) this.gameObject.setFillStyle(COL_NORMAL);
      }
      return;
    }

    // Patrol — reverse at world bounds or solid walls
    if (this.body.blocked.left) {
      this.patrolDir = 1;
      this.body.setVelocityX(this.patrolSpeed);
    } else if (this.body.blocked.right) {
      this.patrolDir = -1;
      this.body.setVelocityX(-this.patrolSpeed);
    }
  }

  // Remove from scene. Call once isDead is confirmed.
  destroy(): void {
    this.gameObject.destroy();
  }
}
