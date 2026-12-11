import type { EncounterDef } from '../types';

// Encounter canvas: 640×480 (20×15 tiles at 32px)
// All x/y are centre coords, w/h are multiples of 32.
// Outer walls: 32px thick on all sides.

export const ENCOUNTERS: Record<string, EncounterDef> = {

  'default': {
    id: 'default',
    bgColor: 0x0d0d1a,
    platforms: [
      { x: 320, y: 16,  w: 640, h: 32, color: 0x445566 }, // ceiling
      { x: 320, y: 464, w: 640, h: 32, color: 0x445566 }, // floor
      { x: 16,  y: 240, w: 32, h: 480, color: 0x445566 }, // left wall
      { x: 624, y: 240, w: 32, h: 480, color: 0x445566 }, // right wall
      { x: 192, y: 352, w: 192, h: 32, color: 0x554444 },
      { x: 480, y: 288, w: 192, h: 32, color: 0x554444 },
    ],
    enemies: [
      { x: 320, y: 416, hp: 3, patrolSpeed: 55 },
    ],
    playerSpawn: { x: 80, y: 416 },
  },

  'Fort': {
    id: 'Fort',
    bgColor: 0x0d0d1a,
    platforms: [
      { x: 320, y: 16,  w: 640, h: 32, color: 0x445566 },
      { x: 320, y: 464, w: 640, h: 32, color: 0x445566 },
      { x: 16,  y: 240, w: 32, h: 480, color: 0x445566 },
      { x: 624, y: 240, w: 32, h: 480, color: 0x445566 },
      { x: 160, y: 416, w: 160, h: 32, color: 0x554444 },
      { x: 320, y: 352, w: 160, h: 32, color: 0x554444 },
      { x: 480, y: 288, w: 160, h: 32, color: 0x554444 },
      { x: 560, y: 224, w: 128, h: 32, color: 0x554444 },
    ],
    enemies: [
      { x: 560, y: 176, hp: 5, patrolSpeed: 60 },
      { x: 320, y: 304, hp: 2, patrolSpeed: 40 },
    ],
    playerSpawn: { x: 80, y: 416 },
  },

  'Fire': {
    id: 'Fire',
    bgColor: 0x1a0808,
    platforms: [
      { x: 320, y: 16,  w: 640, h: 32, color: 0x445566 },
      { x: 16,  y: 240, w: 32, h: 480, color: 0x445566 },
      { x: 624, y: 240, w: 32, h: 480, color: 0x445566 },
      // Broken floor — gap in the middle
      { x: 128, y: 464, w: 192, h: 32, color: 0x445566 },
      { x: 512, y: 464, w: 192, h: 32, color: 0x445566 },
      // Floating platforms over pit
      { x: 224, y: 384, w: 128, h: 32, color: 0x554444 },
      { x: 352, y: 320, w: 128, h: 32, color: 0x554444 },
      { x: 480, y: 384, w: 128, h: 32, color: 0x554444 },
    ],
    enemies: [
      { x: 352, y: 272, hp: 3, patrolSpeed: 50 },
      { x: 512, y: 416, hp: 2, patrolSpeed: 60 },
    ],
    playerSpawn: { x: 80, y: 416 },
  },

  'Colloseum': {
    id: 'Colloseum',
    bgColor: 0x0d0d1a,
    platforms: [
      { x: 320, y: 16,  w: 640, h: 32, color: 0x445566 },
      { x: 320, y: 464, w: 640, h: 32, color: 0x445566 },
      { x: 16,  y: 240, w: 32, h: 480, color: 0x445566 },
      { x: 624, y: 240, w: 32, h: 480, color: 0x445566 },
      // Tiered ring of ledges
      { x: 112,  y: 384, w: 128, h: 32, color: 0x554444 },
      { x: 528,  y: 384, w: 128, h: 32, color: 0x554444 },
      { x: 192,  y: 304, w: 128, h: 32, color: 0x554444 },
      { x: 448,  y: 304, w: 128, h: 32, color: 0x554444 },
      { x: 272,  y: 224, w: 128, h: 32, color: 0x554444 },
      { x: 368,  y: 224, w: 128, h: 32, color: 0x554444 },
    ],
    enemies: [
      { x: 112,  y: 336, hp: 1, patrolSpeed: 50 },
      { x: 528,  y: 336, hp: 1, patrolSpeed: 50 },
      { x: 192,  y: 256, hp: 2, patrolSpeed: 40 },
      { x: 448,  y: 256, hp: 2, patrolSpeed: 40 },
      { x: 320,  y: 176, hp: 6, patrolSpeed: 70 },
    ],
    playerSpawn: { x: 80, y: 416 },
  },
};

export function getEncounter(id: string): EncounterDef {
  if (id === 'random' || !ENCOUNTERS[id]) {
    const all = Object.values(ENCOUNTERS);
    return all[Math.floor(Math.random() * all.length)];
  }
  return ENCOUNTERS[id];
}
