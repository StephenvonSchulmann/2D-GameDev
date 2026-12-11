import * as Phaser from 'phaser';

// Kept as an indirection point for future global preloading (fonts, atlases).
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  create(): void {
    this.scene.start('MapScene');
  }
}
