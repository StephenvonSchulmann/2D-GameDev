// ─── UI Theme Manifest ────────────────────────────────────────────────────────
// The single source of truth for the game's look across BOTH layers.
//
//   - Narrat UI reads these values as CSS variables (--z7-*), injected at
//     startup by applyThemeCssVariables() and consumed in src/css/main.css.
//   - Phaser (MapScene HUD, actor fallbacks) imports COLORS/FONTS directly.
//   - UI_ELEMENTS is the asset checklist: every skinnable element, the file
//     path the game expects it at, and its required dimensions. Drop a file
//     at the listed path and the element upgrades automatically — every
//     element has a styled programmer-art fallback until then.
//
// See it all live at http://localhost:5173/ui-workspace.html while the dev
// server runs.

export const COLORS = {
  bg: '#0d0b18',            // deep night background
  panelBg: 'rgba(18, 14, 28, 0.92)', // panel fill over the world
  text: '#e8dfc0',          // parchment body text
  textDim: '#888899',       // hints, secondary text
  gold: '#c47a20',          // torchlight gold (accents, glows)
  goldBright: '#f0c84a',    // highlighted text, full HP
  border: '#5a4a2a',        // stone border
  borderDark: '#2e2018',    // outer border shadow line
  sage: '#7ec8a0',          // secondary accent
  danger: '#cc3333',        // enemies, damage
  hpEmpty: '#3a2e1a',       // drained HP pip
} as const;

export const FONTS = {
  display: '"Baskervville SC", serif', // headers, speaker names
  body: '"Montserrat", sans-serif',    // dialogue, HUD, buttons
} as const;

export const LAYOUT = {
  // Breathing room between the game panel's frame and the Phaser canvas —
  // the margin shows the panel background, and frame art can overlap into it.
  panelInset: '18px',
} as const;

// ─── Skinnable elements (the asset checklist) ────────────────────────────────

export interface UiElementSpec {
  id: string;              // stable id; Phaser-layer ids double as texture keys
  label: string;
  layer: 'phaser' | 'narrat' | 'both';
  assetPath: string;       // URL the game loads it from (file lives in public/)
  size: string;            // required dimensions, human readable
  nineSlice?: number;      // border slice width in px, if it's a 9-slice frame
  description: string;

  // ── Animated sprite sheets (Phaser layer) ──
  // How many cells the file is divided into, left to right. Presence of this
  // is what makes the loader slice the file instead of loading it flat; the
  // cell size is derived from the image, so resizing a sheet needs no code
  // change as long as the count still divides its width evenly. Strips are one
  // row only — the cell height is the image height.
  frames?: number;
  // Frame ranges on that sheet, inclusive. Interim format: when Aseprite JSON
  // exports arrive these are replaced by the file's own tags.
  anims?: { key: string; from: number; to: number; fps: number; repeat?: number }[];
  // Groups several sheets into one character, so an actor can be drawn from a
  // separate file per motion (one .aseprite per motion is how they're authored).
  // Animation keys must be unique across an actor's sheets.
  actor?: string;
}

export const UI_ELEMENTS: UiElementSpec[] = [
  // ── Shared chrome ──
  {
    id: 'panel_frame',
    label: 'Panel frame (9-slice)',
    layer: 'both',
    assetPath: '/img/ui/skin/panel_frame.png',
    size: '48×48 (16px slices)',
    nineSlice: 16,
    description:
      'Border frame around the game panel AND the dialogue panel — the piece that makes the two layers read as one screen. Fallback: stone CSS border.',
  },
  {
    id: 'dialog_bg',
    label: 'Panel background texture',
    layer: 'narrat',
    assetPath: '/img/ui/skin/dialog_bg.png',
    size: '~256×256, tileable',
    description:
      'Tiled texture behind dialogue and the game panel. Fallback: flat dark fill.',
  },
  {
    id: 'button_bg',
    label: 'Button (9-slice)',
    layer: 'narrat',
    assetPath: '/img/ui/skin/button.png',
    size: '96×32 (8px slices)',
    nineSlice: 8,
    description: 'Choice and menu buttons. Fallback: stone-slab gradient.',
  },
  {
    id: 'button_bg_hover',
    label: 'Button hover (9-slice)',
    layer: 'narrat',
    assetPath: '/img/ui/skin/button_hover.png',
    size: '96×32 (8px slices)',
    nineSlice: 8,
    description: 'Hover/focus state of the button skin. Fallback: gold-edge gradient.',
  },

  // ── Phaser HUD ──
  {
    id: 'hp_pip_full',
    label: 'HP pip — full',
    layer: 'phaser',
    assetPath: '/img/ui/skin/hp_pip_full.png',
    size: '16×16',
    description: 'One unit of remaining health in the action HUD. Fallback: gold square.',
  },
  {
    id: 'hp_pip_empty',
    label: 'HP pip — empty',
    layer: 'phaser',
    assetPath: '/img/ui/skin/hp_pip_empty.png',
    size: '16×16',
    description: 'One unit of lost health. Fallback: dark square.',
  },

  // ── Phaser actors ──
  // Player motions, one sheet each. All share 64×48 cells: figure 48px tall on
  // the cell's bottom edge, 16px torso centred, facing right. `sprite_player`
  // is the base texture — without it the player falls back to a blue rectangle.
  {
    id: 'sprite_player',
    label: 'Player — idle',
    layer: 'phaser',
    actor: 'player',
    assetPath: '/img/sprites/Idle.PNG',
    size: '1 frame, 48px tall',
    frames: 1,
    anims: [{ key: 'idle', from: 0, to: 0, fps: 1 }],
    description: 'Resting pose, and the fallback for any state without art yet (crouch, attack).',
  },
  {
    id: 'sprite_player_run',
    label: 'Player — run',
    layer: 'phaser',
    actor: 'player',
    assetPath: '/img/sprites/smallrun-Sheet.PNG',
    size: '6 frames, 48px tall',
    frames: 6,
    anims: [{ key: 'run', from: 0, to: 5, fps: 12 }],
    description: 'Ground run loop. Plays whenever moving on the ground.',
  },
  {
    id: 'sprite_player_jump',
    label: 'Player — jump',
    layer: 'phaser',
    actor: 'player',
    assetPath: '/img/sprites/Jump-Sheet.PNG',
    size: '4 frames, 48px tall',
    frames: 4,
    // Four stages of the leap, picked by vertical velocity rather than by time,
    // so the pose always matches what the body is actually doing.
    anims: [
      { key: 'jump_rise', from: 0, to: 0, fps: 1 },
      { key: 'jump_apex', from: 1, to: 1, fps: 1 },
      { key: 'jump_fall', from: 2, to: 2, fps: 1 },
      { key: 'jump_land', from: 3, to: 3, fps: 1 },
    ],
    description: 'Rising → apex → falling → landing. Landing holds briefly on touchdown.',
  },
  {
    id: 'sprite_player_crouch',
    label: 'Player — crouch',
    layer: 'phaser',
    actor: 'player',
    assetPath: '/img/sprites/Crouch.PNG',
    size: '1 frame, 48px tall',
    frames: 1,
    anims: [{ key: 'crouch', from: 0, to: 0, fps: 1 }],
    description: 'Held while Down is down. The art may overhang the shortened hitbox.',
  },
  {
    id: 'sprite_player_jab',
    label: 'Player — jab',
    layer: 'phaser',
    actor: 'player',
    assetPath: '/img/sprites/Jab-Sheet.PNG',
    size: '2 frames, 48px tall',
    // Wider cells than the other sheets so the weapon's full extension fits;
    // the sprite is scaled rather than stretched to a box, so that's fine as
    // long as the body stays on each cell's centre line.
    frames: 2,
    // The swing's length and its wind-up window are both read off this anim,
    // so `fps` here is the one knob for attack speed. Frame 0 is the wind-up.
    anims: [{ key: 'attack_mid', from: 0, to: 1, fps: 8, repeat: 0 }],
    description: 'Chest-height thrust — the default attack, and the fallback for any height without its own art.',
  },
  {
    id: 'sprite_player_jab_high',
    label: 'Player — jab (high)',
    layer: 'phaser',
    actor: 'player',
    assetPath: '/img/sprites/Highjab-Sheet.png',
    size: '2 frames, 48px tall',
    frames: 2,
    anims: [{ key: 'attack_high', from: 0, to: 1, fps: 8, repeat: 0 }],
    description: 'Overhead thrust, aimed at the head. Played when attacking with Up held.',
  },
  {
    id: 'sprite_player_jab_low',
    label: 'Player — jab (low)',
    layer: 'phaser',
    actor: 'player',
    assetPath: '/img/sprites/Jablow-Sheet.png',
    size: '2 frames, 48px tall',
    frames: 2,
    anims: [{ key: 'attack_low', from: 0, to: 1, fps: 8, repeat: 0 }],
    description: 'Crouching thrust, aimed at the legs. Played when attacking while Down is held.',
  },
  {
    id: 'sprite_player_climb',
    label: 'Player — climb',
    layer: 'phaser',
    actor: 'player',
    assetPath: '/img/sprites/Climb-Sheet.png',
    size: '4 frames, 48px tall',
    frames: 4,
    // Cells 0–1 loop while climbing (frozen when you stop); 2–3 play once as
    // you step off the top of a ladder.
    anims: [
      { key: 'climb', from: 0, to: 1, fps: 6 },
      { key: 'climb_exit', from: 2, to: 3, fps: 10, repeat: 0 },
    ],
    description: 'Two-frame ladder loop plus a two-frame dismount at the top.',
  },
  {
    id: 'sprite_enemy',
    label: 'Enemy sprite',
    layer: 'phaser',
    assetPath: '/img/sprites/sprite_enemy.png',
    size: '32×64',
    description: 'Patrolling enemy. Fallback: red rectangle.',
  },
  {
    id: 'sprite_exit',
    label: 'Exit door sprite',
    layer: 'phaser',
    assetPath: '/img/sprites/sprite_exit.png',
    size: '32×64',
    description: 'Level exit. Fallback: green rectangle.',
  },
  {
    id: 'sprite_npc',
    label: 'NPC sprite',
    layer: 'phaser',
    assetPath: '/img/sprites/sprite_npc.png',
    size: '28×56',
    description: 'Talkable NPCs placed in LDtk. Fallback: green rectangle.',
  },
  {
    id: 'sprite_dummy',
    label: 'Training dummy',
    layer: 'phaser',
    assetPath: '/img/sprites/sprite_dummy.png',
    size: '16×48 native (drawn at 2×)',
    description:
      'Inert target for measuring weapon reach and swing timing. Place Dummy entities in LDtk. Fallback: tan rectangle.',
  },
  {
    id: 'item_coin',
    label: 'Item — coin',
    layer: 'phaser',
    assetPath: '/img/sprites/item_coin.png',
    size: '20×20',
    description: 'Collectible Item entities. Fallback: gold square.',
  },

  // ── Narrat portraits (wire into characters.yaml `sprites` once made) ──
  {
    id: 'portrait_elder',
    label: 'Portrait — Elder',
    layer: 'narrat',
    assetPath: '/img/characters/elder.png',
    size: '~256×256',
    description: 'Dialogue portrait for the Elder. No fallback needed — Narrat shows none when absent.',
  },
  {
    id: 'portrait_warrior',
    label: 'Portrait — THE WARRIOR',
    layer: 'narrat',
    assetPath: '/img/characters/voice_warrior.png',
    size: '~256×256',
    description: 'Ancestor voice portrait. Optional; text-only works.',
  },
  {
    id: 'portrait_sage',
    label: 'Portrait — THE SAGE',
    layer: 'narrat',
    assetPath: '/img/characters/voice_sage.png',
    size: '~256×256',
    description: 'Ancestor voice portrait. Optional; text-only works.',
  },

  // ── Backgrounds (already present) ──
  {
    id: 'title_bg',
    label: 'Title screen background',
    layer: 'narrat',
    assetPath: '/img/backgrounds/title.svg',
    size: '1920×1080 or SVG',
    description: 'Title screen art.',
  },
  {
    id: 'default_bg',
    label: 'Default screen background',
    layer: 'narrat',
    assetPath: '/img/backgrounds/curtain.webp',
    size: '1920×1080',
    description: 'Backdrop behind the in-game screen (visible around the panels).',
  },
];

export function assetUrl(id: string): string {
  const el = UI_ELEMENTS.find((e) => e.id === id);
  if (!el) throw new Error(`Unknown UI element id: ${id}`);
  return el.assetPath;
}

/**
 * Every phaser-layer element is a loadable texture whose key is its id.
 * Entries carrying frameSize load as sprite sheets rather than flat images.
 */
export const PHASER_TEXTURES: {
  key: string;
  url: string;
  frames?: number;
}[] = UI_ELEMENTS
  .filter((e) => e.layer === 'phaser')
  .map((e) => ({ key: e.id, url: e.assetPath, frames: e.frames }));

/** Every sheet belonging to one character, in manifest order. */
export function sheetsFor(actor: string): UiElementSpec[] {
  return UI_ELEMENTS.filter((e) => e.actor === actor && e.frames);
}

// ─── CSS variable injection ──────────────────────────────────────────────────

export function applyThemeCssVariables(root: HTMLElement = document.documentElement): void {
  const vars: Record<string, string> = {
    '--z7-bg': COLORS.bg,
    '--z7-panel-bg': COLORS.panelBg,
    '--z7-text': COLORS.text,
    '--z7-text-dim': COLORS.textDim,
    '--z7-gold': COLORS.gold,
    '--z7-gold-bright': COLORS.goldBright,
    '--z7-border': COLORS.border,
    '--z7-border-dark': COLORS.borderDark,
    '--z7-sage': COLORS.sage,
    '--z7-danger': COLORS.danger,
    '--z7-hp-empty': COLORS.hpEmpty,
    '--z7-font-display': FONTS.display,
    '--z7-font-body': FONTS.body,
    '--z7-panel-inset': LAYOUT.panelInset,
    '--z7-panel-frame-src': `url('${assetUrl('panel_frame')}')`,
    '--z7-dialog-bg-src': `url('${assetUrl('dialog_bg')}')`,
    '--z7-button-src': `url('${assetUrl('button_bg')}')`,
    '--z7-button-hover-src': `url('${assetUrl('button_bg_hover')}')`,
  };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
}
