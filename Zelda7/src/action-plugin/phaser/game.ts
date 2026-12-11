import * as Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { MapScene } from './scenes/MapScene';
import type { LevelParams } from '../types';

interface ActionGameOptions {
  parent: HTMLElement;
  params: LevelParams;
}

// Creates a Phaser.Game instance inside the given parent element.
// The full ActionParams object lands in the registry under 'params' so
// scenes can read whatever fields they need without touching this file.
export function createActionGame(options: ActionGameOptions): Phaser.Game {
  const { parent, params } = options;

  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent,
    width: 640,
    height: 480,
    backgroundColor: '#000000',
    pixelArt: true,
    physics: {
      default: 'arcade',
      arcade: {
        gravity: { x: 0, y: 0 }, // per-body gravity set in scenes
        debug: false,
      },
    },
    scene: [BootScene, MapScene],
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
  };

  const game = new Phaser.Game(config);
  game.registry.set('params', params);
  return game;
}
