// Typed subset of the LDtk project JSON format (targeting LDtk 1.5.x).
// Only the fields the runtime actually reads. The full format is documented
// at https://ldtk.io/json/ — anything not listed here is simply ignored.

export interface LdtkProject {
  jsonVersion: string;
  defaultLevelBgColor: string;
  defs: LdtkDefs;
  levels: LdtkLevel[];
}

export interface LdtkDefs {
  layers: LdtkLayerDef[];
  tilesets: LdtkTilesetDef[];
}

export interface LdtkLayerDef {
  identifier: string;
  uid: number;
  intGridValues: { value: number; identifier: string | null; color: string }[];
}

export interface LdtkTilesetDef {
  identifier: string;
  uid: number;
  relPath: string | null;
  pxWid: number;
  pxHei: number;
  tileGridSize: number;
  spacing: number;
  padding: number;
}

export interface LdtkLevel {
  identifier: string;
  iid: string;
  worldX: number;
  worldY: number;
  worldDepth: number;
  pxWid: number;
  pxHei: number;
  bgColor: string | null;
  __bgColor: string;
  layerInstances: LdtkLayerInstance[] | null; // null when levels are saved externally
}

export interface LdtkLayerInstance {
  __identifier: string;
  __type: 'IntGrid' | 'Entities' | 'Tiles' | 'AutoLayer';
  __cWid: number;
  __cHei: number;
  __gridSize: number;
  __opacity: number;
  __pxTotalOffsetX: number;
  __pxTotalOffsetY: number;
  __tilesetDefUid: number | null;
  layerDefUid: number;
  visible: boolean;
  intGridCsv: number[];
  autoLayerTiles: LdtkTile[];
  gridTiles: LdtkTile[];
  entityInstances: LdtkEntityInstance[];
  overrideTilesetUid: number | null;
}

export interface LdtkTile {
  px: [number, number];  // pixel position inside the level
  src: [number, number]; // pixel position inside the tileset image
  f: number;             // flip bits: 1 = x-flip, 2 = y-flip
  t: number;             // tile id
  a: number;             // alpha
}

export interface LdtkEntityInstance {
  __identifier: string;
  __worldX: number;
  __worldY: number;
  iid: string;
  px: [number, number];
  width: number;
  height: number;
  fieldInstances: LdtkFieldInstance[];
}

export interface LdtkFieldInstance {
  __identifier: string;
  __type: string;
  __value: unknown;
}

// ── Convenience helpers ───────────────────────────────────────────────────────

/** Read a named field off an entity instance, with a typed fallback. */
export function entityField<T>(e: LdtkEntityInstance, name: string, fallback: T): T {
  const f = e.fieldInstances.find((fi) => fi.__identifier === name);
  return f && f.__value != null ? (f.__value as T) : fallback;
}

/** Resolve a tileset's relPath (relative to the .ldtk file) into a fetchable URL. */
export function tilesetUrl(worldPath: string, relPath: string): string {
  const base = new URL(worldPath, window.location.origin);
  return new URL(relPath, base).pathname;
}

/** Parse an LDtk "#RRGGBB" colour string into a Phaser-style number. */
export function hexColor(hex: string | null | undefined, fallback: number): number {
  if (!hex) return fallback;
  const n = parseInt(hex.replace('#', ''), 16);
  return Number.isNaN(n) ? fallback : n;
}
