import * as Phaser from 'phaser';

const F = {
  TL: 0,  T1: 1,  T2: 3,  TR: 2,
  L:  8,  C:  9,  R:  10,
  BL: 16, B:  17, BR: 18,
} as const;

const TILE_SRC  = 16;  // source pixel size in the spritesheet
const TILE      = 32;  // rendered size in the game world

export const TILESET_KEY  = 'tileset_cave';
export const TILESET_PATH = '/img/sprites/Lava_tileset.png';

export function getPlatformTexture(scene: Phaser.Scene, w: number, h: number): string {
  w = Math.max(TILE, Math.round(w / TILE) * TILE);
  h = Math.max(TILE, Math.round(h / TILE) * TILE);
  const key = `plat_${w}x${h}`;
  if (scene.textures.exists(key)) return key;

  // Get the source image from the loaded spritesheet
  const sheetTex = scene.textures.get(TILESET_KEY);
  const srcImg = sheetTex.getSourceImage() as HTMLImageElement;
  const sheetCols = Math.floor(srcImg.width / TILE_SRC);

  // Build synchronously on a canvas — available immediately, no command buffer
  const canvas = document.createElement('canvas');
  canvas.width  = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const cols = w / TILE;
  const rows = h / TILE;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const frame = pickFrame(col, row, cols, rows);
      const sx = (frame % sheetCols) * TILE_SRC;
      const sy = Math.floor(frame / sheetCols) * TILE_SRC;
      ctx.drawImage(srcImg, sx, sy, TILE_SRC, TILE_SRC, col * TILE, row * TILE, TILE, TILE);
    }
  }

  scene.textures.addCanvas(key, canvas);
  return key;
}

function pickFrame(col: number, row: number, cols: number, rows: number): number {
  const top    = row === 0;
  const bottom = row === rows - 1;
  const left   = col === 0;
  const right  = col === cols - 1;

  // Single-tile platforms just use fill
  if (cols === 1 && rows === 1) return F.C;

  if (top    && left)  return F.TL;
  if (top    && right) return F.TR;
  if (bottom && left)  return F.BL;
  if (bottom && right) return F.BR;
  if (top)             return (col % 2 === 0) ? F.T1 : F.T2;
  if (bottom)          return F.B;
  if (left)            return F.L;
  if (right)           return F.R;
  return F.C;
}
