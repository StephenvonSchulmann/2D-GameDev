export type RoomType = 'start' | 'boss' | 'path' | 'branch' | 'empty';

export interface DungeonRoom {
  x: number;  // grid col
  y: number;  // grid row
  type: RoomType;
  doors: { top: boolean; right: boolean; bottom: boolean; left: boolean };
}

export interface DungeonLayout {
  rooms: DungeonRoom[][];  // [row][col]
  gridW: number;
  gridH: number;
  start: { x: number; y: number };
  boss: { x: number; y: number };
  criticalPath: Array<{ x: number; y: number }>;
}

type Dir = 'top' | 'right' | 'bottom' | 'left';
const DIRS: Array<{ dx: number; dy: number; door: Dir }> = [
  { dx: -1, dy:  0, door: 'left'   },
  { dx:  1, dy:  0, door: 'right'  },
  { dx:  0, dy: -1, door: 'top'    },
  { dx:  0, dy:  1, door: 'bottom' },
];
const OPP: Record<Dir, Dir> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };

export function generateDungeon(gridW: number, gridH: number, seed: number): DungeonLayout {
  const rng = mulberry32(seed);

  const rooms: DungeonRoom[][] = Array.from({ length: gridH }, (_, y) =>
    Array.from({ length: gridW }, (_, x) => ({
      x, y,
      type: 'empty' as RoomType,
      doors: { top: false, right: false, bottom: false, left: false },
    }))
  );

  const connect = (ax: number, ay: number, bx: number, by: number) => {
    if (bx > ax) { rooms[ay][ax].doors.right = true; rooms[by][bx].doors.left  = true; }
    else if (bx < ax) { rooms[ay][ax].doors.left = true; rooms[by][bx].doors.right = true; }
    else if (by > ay) { rooms[ay][ax].doors.bottom = true; rooms[by][bx].doors.top   = true; }
    else if (by < ay) { rooms[ay][ax].doors.top    = true; rooms[by][bx].doors.bottom = true; }
  };

  // --- Critical path (Spelunky-style random walk, must reach bottom row) ---
  const criticalPath: Array<{ x: number; y: number }> = [];
  const onPath = new Set<string>();
  const pathKey = (x: number, y: number) => `${x},${y}`;

  const addPath = (x: number, y: number) => {
    if (onPath.has(pathKey(x, y))) return;
    onPath.add(pathKey(x, y));
    criticalPath.push({ x, y });
    rooms[y][x].type = 'path';
  };

  let cx = Math.floor(rng() * gridW);
  let cy = 0;
  addPath(cx, cy);

  while (cy < gridH - 1) {
    const roll = rng();
    // 40% left, 40% right, 20% down — Zelda II horizontal bias
    if (roll < 0.4 && cx > 0) {
      connect(cx, cy, cx - 1, cy);
      cx--;
      addPath(cx, cy);
    } else if (roll < 0.8 && cx < gridW - 1) {
      connect(cx, cy, cx + 1, cy);
      cx++;
      addPath(cx, cy);
    } else {
      connect(cx, cy, cx, cy + 1);
      cy++;
      addPath(cx, cy);
    }
  }

  const startPos = criticalPath[0];
  const bossPos  = { x: cx, y: cy };
  rooms[startPos.y][startPos.x].type = 'start';
  rooms[bossPos.y][bossPos.x].type   = 'boss';

  // --- Branch paths from path rooms, then one level deeper ---
  const tryBranch = (x: number, y: number, prob: number) => {
    for (const { dx, dy, door } of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || nx >= gridW || ny < 0 || ny >= gridH) continue;
      if (rooms[ny][nx].type !== 'empty') continue;
      if (rooms[y][x].doors[door]) continue;
      if (rng() < prob) {
        connect(x, y, nx, ny);
        rooms[ny][nx].type = 'branch';
      }
    }
  };

  for (const p of criticalPath) tryBranch(p.x, p.y, 0.45);
  const branches = rooms.flat().filter(r => r.type === 'branch');
  for (const r of branches) tryBranch(r.x, r.y, 0.25);

  return { rooms, gridW, gridH, start: startPos, boss: bossPos, criticalPath };
}

// Mulberry32 seeded PRNG
function mulberry32(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0xffffffff;
  };
}
