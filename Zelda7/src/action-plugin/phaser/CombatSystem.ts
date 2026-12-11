import * as Phaser from 'phaser';
import { PlayerController } from './player/PlayerController';
import { Enemy } from './enemy/Enemy';

export interface CombatResult {
  hpDealt: number;
  playerDied: boolean;
}

export class CombatSystem {
  private wasAttacking = false;

  update(player: PlayerController, enemies: Enemy[], delta: number): CombatResult {
    let hpDealt = 0;
    let playerDied = false;

    // Reset per-swing hit flags on the falling edge of the attack window
    const attacking = player.isAttacking;
    if (this.wasAttacking && !attacking) {
      enemies.forEach((e) => { e.hitThisSwing = false; });
    }
    this.wasAttacking = attacking;

    const sword = player.attackHitboxBounds;
    const dead: Enemy[] = [];

    for (const e of enemies) {
      e.update(delta);

      if (sword) {
        const eb = e.gameObject.getBounds();
        if (Phaser.Geom.Rectangle.Overlaps(sword, eb)) {
          e.takeHit(player.facing);
          if (e.isDead) dead.push(e);
        }
      }

      // Derive hit direction from enemy position relative to player.
      // bodyBounds is the live physics body — current-frame position and
      // crouch-aware height, unlike gameObject.getBounds().
      const pb = player.bodyBounds;
      const hitDir: 'left' | 'right' = e.gameObject.x < pb.centerX ? 'left' : 'right';
      const eb = e.gameObject.getBounds();
      // Body contact always hurts — the shield only stops blockable attacks
      // (projectiles / weapon swings), which don't exist yet.
      if (Phaser.Geom.Rectangle.Overlaps(pb, eb)) {
        const landed = player.takeDamage(1, hitDir);
        if (landed) {
          hpDealt++;
          if (player.isDead) playerDied = true;
        }
      }
    }

    dead.forEach((e) => e.destroy());

    return { hpDealt, playerDied };
  }
}
