// Shared texture keys for Phaser-layer art. Keys equal the ids in the UI
// theme manifest (src/ui/theme.ts), which also carries each asset's path and
// required size. If a texture fails to load, everything falls back to
// coloured shapes, so missing art never breaks a run.
export const TEX = {
  PLAYER: 'sprite_player',
  ENEMY: 'sprite_enemy',
  EXIT: 'sprite_exit',
  NPC: 'sprite_npc',
  DUMMY: 'sprite_dummy',
  ITEM: 'item_coin',
  PIP_FULL: 'hp_pip_full',
  PIP_EMPTY: 'hp_pip_empty',
} as const;
