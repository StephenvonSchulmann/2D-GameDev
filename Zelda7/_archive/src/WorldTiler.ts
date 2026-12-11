import * as Phaser from 'phaser';
import { TILESET_KEY } from './TilePainter';

// Fallback frame for any unassigned neighbour mask
const F_C = 9;

// Autotile map: neighbour mask → frame index
// Mask bits: N=1, S=2, W=4, E=8, NW=16, NE=32, SW=64, SE=128
const AUTOTILE_MAP: Record<number, number> = {
  0: 14,    // isolated
  1: 84,    // N
  2: 60,    // S
  3: 68,    // NS
  4: 31,    // W
  5: 18,    // NW ¬NW
  6: 20,    // SW ¬SW
  7: 10,    // NSW ¬NW ¬SW
  8: 29,    // E
  9: 16,    // NE ¬NE
  10: 19,   // SE ¬SE
  11: 8,    // NSE ¬NE ¬SE
  12: 30,   // WE
  13: 17,   // NWE ¬NW ¬NE
  14: 1,    // SWE ¬SW ¬SE
  15: 9,    // NSWE ¬NW ¬NE ¬SW ¬SE
  21: 18,   // NW
  23: 10,   // NSW ¬SW
  29: 17,   // NWE ¬NE
  31: 9,    // NSWE ¬NE ¬SW ¬SE
  41: 16,   // NE
  43: 8,    // NSE ¬SE
  45: 17,   // NWE ¬NW
  47: 7,    // NSWE ¬NW ¬SW ¬SE
  61: 17,   // NWE
  63: 7,    // NSWE ¬SW ¬SE
  70: 2,    // SW
  71: 10,   // NSW ¬NW
  78: 1,    // SWE ¬SE
  79: 9,    // NSWE ¬NW ¬NE ¬SE
  87: 10,   // NSW
  95: 9,    // NSWE ¬NE ¬SE
  111: 9,   // NSWE ¬NW ¬SE
  127: 4,   // NSWE ¬SE
  138: 0,   // SE
  139: 8,   // NSE ¬NE
  142: 1,   // SWE ¬SW
  143: 9,   // NSWE ¬NW ¬NE ¬SW
  159: 9,   // NSWE ¬NE ¬SW
  171: 8,   // NSE
  175: 9,   // NSWE ¬NW ¬SW
  191: 5,   // NSWE ¬SW
  206: 1,   // SWE
  207: 9,   // NSWE ¬NW ¬NE
  223: 19,  // NSWE ¬NE
  239: 20,  // NSWE ¬NW
  255: 9,   // NSWE
};

const TILE_SRC = 16;
const TILE     = 32;

export class WorldTiler {
  private grid: boolean[][] = [];
  private gridW = 0;
  private gridH = 0;
  private srcImg!: HTMLImageElement;
  private sheetCols = 0;

  init(scene: Phaser.Scene): void {
    const tex = scene.textures.get(TILESET_KEY);
    this.srcImg    = tex.getSourceImage() as HTMLImageElement;
    this.sheetCols = Math.floor(this.srcImg.width / TILE_SRC);
  }

  // Register a solid rect. wx/wy = world-space centre of the platform.
  addRect(wx: number, wy: number, ww: number, wh: number): void {
    const left   = Math.round((wx - ww / 2) / TILE);
    const top    = Math.round((wy - wh / 2) / TILE);
    const right  = left + Math.round(ww / TILE);
    const bottom = top  + Math.round(wh / TILE);

    this.ensure(right, bottom);
    for (let r = top; r < bottom; r++)
      for (let c = left; c < right; c++)
        this.grid[r][c] = true;
  }

  buildTexture(scene: Phaser.Scene, key: string): void {
    if (!this.gridW || !this.gridH) return;

    const canvas = document.createElement('canvas');
    canvas.width  = this.gridW * TILE;
    canvas.height = this.gridH * TILE;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    for (let r = 0; r < this.gridH; r++) {
      for (let c = 0; c < this.gridW; c++) {
        if (!this.solid(r, c)) continue;
        const frame = this.pickFrame(r, c);
        const sx = (frame % this.sheetCols) * TILE_SRC;
        const sy = Math.floor(frame / this.sheetCols) * TILE_SRC;
        ctx.drawImage(this.srcImg, sx, sy, TILE_SRC, TILE_SRC, c * TILE, r * TILE, TILE, TILE);
      }
    }

    if (scene.textures.exists(key)) scene.textures.remove(key);
    scene.textures.addCanvas(key, canvas);
  }

  private pickFrame(r: number, c: number): number {
    const N  = this.solid(r-1, c);
    const S  = this.solid(r+1, c);
    const W  = this.solid(r, c-1);
    const E  = this.solid(r, c+1);
    const NW = this.solid(r-1, c-1);
    const NE = this.solid(r-1, c+1);
    const SW = this.solid(r+1, c-1);
    const SE = this.solid(r+1, c+1);

    const mask =
      (N  ? 1   : 0) | (S  ? 2   : 0) |
      (W  ? 4   : 0) | (E  ? 8   : 0) |
      (NW ? 16  : 0) | (NE ? 32  : 0) |
      (SW ? 64  : 0) | (SE ? 128 : 0);

    return AUTOTILE_MAP[mask] ?? F_C;
  }

  private solid(r: number, c: number): boolean {
    if (r < 0 || c < 0 || r >= this.gridH || c >= this.gridW) return false;
    return this.grid[r]?.[c] ?? false;
  }

  private ensure(maxCol: number, maxRow: number): void {
    if (maxRow > this.gridH) {
      while (this.grid.length < maxRow)
        this.grid.push(new Array(this.gridW).fill(false));
      this.gridH = maxRow;
    }
    if (maxCol > this.gridW) {
      for (const row of this.grid)
        while (row.length < maxCol) row.push(false);
      this.gridW = maxCol;
    }
  }
}
