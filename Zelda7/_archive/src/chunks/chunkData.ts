import type { ChunkDef } from '../types';

// ── Grid ──────────────────────────────────────────────────────────────────────
// Chunk size: 480×320 (15×10 tiles at 32px per tile)
// Wall thickness: 32px (1 tile), passage 96px (3 tiles), half = 48px
// Each chunk owns its LEFT wall only — no right walls on non-exit chunks.
// Adjacent chunk left walls cover the seam, eliminating double-tile borders.
// Exit chunks own both left and right walls (they cap the dungeon).

const W    = 32;
const PASS = 96;
const HALF = 48;

const P_TOP = 128;
const P_MID = 160;
const P_BOT = 192;

const CW = 480;
const CH = 320;

const ledge = (x: number, y: number, w: number) =>
  ({ x, y, w, h: W, color: 0x554444, semisolid: true } as const);

function above(pos: number) {
  const h = pos - HALF - W;
  return { cy: W + h / 2, h };
}

function below(pos: number) {
  const top = pos + HALF;
  const h   = CH - W - top;
  return { cy: top + h / 2, h };
}

// Left wall segments for a given passage position
function leftWall(pos: number) {
  const a = above(pos), b = below(pos);
  return [
    { x: W/2, y: a.cy, w: W, h: a.h, color: 0x445566 },
    { x: W/2, y: b.cy, w: W, h: b.h, color: 0x445566 },
  ];
}

// Right wall segments for a given passage position (exit chunks only)
function rightWall(pos: number) {
  const a = above(pos), b = below(pos);
  return [
    { x: CW-W/2, y: a.cy, w: W, h: a.h, color: 0x445566 },
    { x: CW-W/2, y: b.cy, w: W, h: b.h, color: 0x445566 },
  ];
}

const ceiling = { x: CW/2, y: W/2,    w: CW, h: W, color: 0x445566 };
const floor_  = { x: CW/2, y: CH-W/2, w: CW, h: W, color: 0x445566 };

export const CHUNKS: ChunkDef[] = [

  // ── START CHUNKS (left wall + right wall with passage) ────────────────────────

  {
    id: 'Entry Hall',
    w: CW, h: CH,
    bgColor: 0x0d0d1a,
    openings: [{ edge: 'right', pos: P_MID, size: PASS }],
    platforms: [
      ceiling, floor_,
      { x: W/2, y: CH/2, w: W, h: CH, color: 0x445566 }, // solid left wall
      ...rightWall(P_MID),
      ledge(192, 256, 128),
      ledge(320, 192, 96),
    ],
    enemies: [],
    playerSpawn: { x: 64, y: 256 },
  },

  {
    id: 'Entry Ambush',
    w: CW, h: CH,
    bgColor: 0x0d0d1a,
    openings: [{ edge: 'right', pos: P_MID, size: PASS }],
    platforms: [
      ceiling, floor_,
      { x: W/2, y: CH/2, w: W, h: CH, color: 0x445566 },
      ...rightWall(P_MID),
      ledge(240, 224, 160),
    ],
    enemies: [{ x: 240, y: 192, hp: 2, patrolSpeed: 55 }],
    playerSpawn: { x: 64, y: 256 },
  },

  // ── CONNECTORS (left wall with passage, no right wall) ────────────────────────

  {
    id: 'Flat Corridor',
    w: CW, h: CH,
    bgColor: 0x0d0d1a,
    openings: [
      { edge: 'left',  pos: P_MID, size: PASS },
      { edge: 'right', pos: P_MID, size: PASS },
    ],
    platforms: [
      ceiling, floor_,
      ...leftWall(P_MID),
    ],
    enemies: [],
  },

  {
    id: 'Patrol Room',
    w: CW, h: CH,
    bgColor: 0x0d0d1a,
    openings: [
      { edge: 'left',  pos: P_MID, size: PASS },
      { edge: 'right', pos: P_MID, size: PASS },
    ],
    platforms: [
      ceiling, floor_,
      ...leftWall(P_MID),
      ledge(160, 256, 128),
      ledge(320, 224, 128),
    ],
    enemies: [{ x: 240, y: 288, hp: 2, patrolSpeed: 60 }],
  },

  {
    id: 'Twin Guard',
    w: CW, h: CH,
    bgColor: 0x0d0d1a,
    openings: [
      { edge: 'left',  pos: P_MID, size: PASS },
      { edge: 'right', pos: P_MID, size: PASS },
    ],
    platforms: [
      ceiling, floor_,
      ...leftWall(P_MID),
      { x: 240, y: 240, w: W, h: 128, color: 0x554444 },
      ledge(128, 256, 128),
      ledge(352, 256, 128),
    ],
    enemies: [
      { x: 128, y: 224, hp: 3, patrolSpeed: 50 },
      { x: 352, y: 224, hp: 3, patrolSpeed: 50 },
    ],
  },

  {
    id: 'Step Down',
    w: CW, h: CH,
    bgColor: 0x0d0d1a,
    openings: [
      { edge: 'left',  pos: P_TOP, size: PASS },
      { edge: 'right', pos: P_BOT, size: PASS },
    ],
    platforms: [
      ceiling, floor_,
      ...leftWall(P_TOP),
      ledge(128, 160, 128),
      ledge(256, 224, 128),
      ledge(384, 256, 128),
    ],
    enemies: [],
  },

  {
    id: 'Step Up',
    w: CW, h: CH,
    bgColor: 0x0d0d1a,
    openings: [
      { edge: 'left',  pos: P_BOT, size: PASS },
      { edge: 'right', pos: P_TOP, size: PASS },
    ],
    platforms: [
      ceiling, floor_,
      ...leftWall(P_BOT),
      ledge(128, 256, 128),
      ledge(256, 224, 128),
      ledge(384, 160, 128),
    ],
    enemies: [{ x: 256, y: 192, hp: 2, patrolSpeed: 45 }],
  },

  {
    id: 'Arena',
    w: CW, h: CH,
    bgColor: 0x0d0d1a,
    openings: [
      { edge: 'left',  pos: P_MID, size: PASS },
      { edge: 'right', pos: P_MID, size: PASS },
    ],
    platforms: [
      ceiling, floor_,
      ...leftWall(P_MID),
      ledge(240, 160, 320),
      { x: 128, y: 240, w: W, h: 128, color: 0x554444 },
      { x: 352, y: 240, w: W, h: 128, color: 0x554444 },
    ],
    enemies: [
      { x: 240, y: 128, hp: 3, patrolSpeed: 65 },
      { x: 160, y: 288, hp: 2, patrolSpeed: 40 },
      { x: 320, y: 288, hp: 2, patrolSpeed: 40 },
    ],
  },

  {
    id: 'Pit Fight',
    w: CW, h: CH,
    bgColor: 0x0d0d1a,
    openings: [
      { edge: 'left',  pos: P_TOP, size: PASS },
      { edge: 'right', pos: P_TOP, size: PASS },
    ],
    platforms: [
      ceiling, floor_,
      ...leftWall(P_TOP),
      ledge(240, 224, 96),
    ],
    enemies: [{ x: 240, y: 192, hp: 3, patrolSpeed: 70 }],
  },

  // ── EXIT CHUNKS (left wall with passage + solid right wall) ───────────────────

  {
    id: 'Exit Vault',
    w: CW, h: CH,
    bgColor: 0x0d0d1a,
    openings: [{ edge: 'left', pos: P_MID, size: PASS }],
    platforms: [
      ceiling, floor_,
      ...leftWall(P_MID),
      { x: CW-W/2, y: CH/2, w: W, h: CH, color: 0x445566 },
      ledge(352, 256, 128),
    ],
    enemies: [],
    exitSpawn: { x: 464, y: 160 },
  },

  {
    id: 'Exit Gauntlet',
    w: CW, h: CH,
    bgColor: 0x0d0d1a,
    openings: [{ edge: 'left', pos: P_MID, size: PASS }],
    platforms: [
      ceiling, floor_,
      ...leftWall(P_MID),
      { x: CW-W/2, y: CH/2, w: W, h: CH, color: 0x445566 },
      ledge(224, 256, 128),
      ledge(352, 224, 128),
    ],
    enemies: [{ x: 288, y: 192, hp: 3, patrolSpeed: 55 }],
    exitSpawn: { x: 464, y: 160 },
  },

  {
    id: 'Exit High Road',
    w: CW, h: CH,
    bgColor: 0x0d0d1a,
    openings: [{ edge: 'left', pos: P_BOT, size: PASS }],
    platforms: [
      ceiling, floor_,
      ...leftWall(P_BOT),
      { x: CW-W/2, y: CH/2, w: W, h: CH, color: 0x445566 },
      ledge(128, 256, 96),
      ledge(256, 192, 96),
      ledge(384, 128, 96),
    ],
    enemies: [{ x: 256, y: 160, hp: 2, patrolSpeed: 45 }],
    exitSpawn: { x: 464, y: 80 },
  },
];
