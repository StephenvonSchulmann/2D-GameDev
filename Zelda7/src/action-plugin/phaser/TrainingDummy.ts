import * as Phaser from 'phaser';
import { SCALE } from './constants';
import { PlayerController } from './player/PlayerController';

// An inert target for measuring weapon reach and swing timing.
//
// It has no physics body — you can stand inside it — so you can park at any
// distance and read exactly where a hit starts and stops landing. It never
// moves and never damages you. Place `Dummy` entities in LDtk to get more.
//
// On each hit it prints what it measured: which lane connected, the gap between
// your body's leading edge and the dummy at the moment of contact (in native
// px, negative when overlapping), and how far into the swing it landed.
export class TrainingDummy {
  readonly bounds: Phaser.Geom.Rectangle;
  hitThisSwing = false;

  private readonly visual: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image;
  private readonly readout: Phaser.GameObjects.Text;
  private hits = 0;
  private flashMs = 0;

  private static readonly W = 16 * SCALE;
  private static readonly H = 48 * SCALE;
  private static readonly FLASH_MS = 90;
  private static readonly COL_IDLE = 0xddaa55;
  private static readonly COL_HIT = 0xffffff;

  constructor(scene: Phaser.Scene, x: number, yCenter: number, textureKey?: string) {
    this.bounds = new Phaser.Geom.Rectangle(
      x - TrainingDummy.W / 2,
      yCenter - TrainingDummy.H / 2,
      TrainingDummy.W,
      TrainingDummy.H,
    );

    this.visual = textureKey && scene.textures.exists(textureKey)
      ? scene.add.image(x, yCenter, textureKey).setScale(SCALE)
      : scene.add.rectangle(x, yCenter, TrainingDummy.W, TrainingDummy.H, TrainingDummy.COL_IDLE);
    this.visual.setDepth(1);

    this.readout = scene.add
      .text(x, this.bounds.top - 6, 'no hits', {
        fontSize: '10px',
        color: '#ddaa55',
        fontFamily: 'monospace',
        align: 'center',
      })
      .setOrigin(0.5, 1)
      .setDepth(6);
  }

  /** Call once per frame with the live sword box; returns true on a fresh hit. */
  check(player: PlayerController, delta: number): boolean {
    if (this.flashMs > 0) {
      this.flashMs -= delta;
      if (this.flashMs <= 0 && this.visual instanceof Phaser.GameObjects.Rectangle) {
        this.visual.setFillStyle(TrainingDummy.COL_IDLE);
      }
    }

    const sword = player.attackHitboxBounds;
    if (!sword || this.hitThisSwing) return false;
    if (!Phaser.Geom.Rectangle.Overlaps(sword, this.bounds)) return false;

    this.hitThisSwing = true;
    this.hits++;
    this.flashMs = TrainingDummy.FLASH_MS;
    if (this.visual instanceof Phaser.GameObjects.Rectangle) {
      this.visual.setFillStyle(TrainingDummy.COL_HIT);
    }

    // Gap from the player's leading edge to this dummy's near edge, in the
    // native pixels the art is authored in.
    const pb = player.bodyBounds;
    const gapPx = player.facing === 'right'
      ? this.bounds.left - pb.right
      : pb.left - this.bounds.right;
    const gap = Math.round(gapPx / SCALE);
    const at = Math.round(player.attackElapsedMs ?? 0);

    this.readout.setText(
      `${player.attackHeight}  gap ${gap}  @${at}/${Math.round(player.attackLengthMs)}ms  x${this.hits}`,
    );
    return true;
  }

  destroy(): void {
    this.readout.destroy();
    this.visual.destroy();
  }
}
