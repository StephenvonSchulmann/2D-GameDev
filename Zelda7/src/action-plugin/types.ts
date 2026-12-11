// The contract between Narrat and the Phaser action layer.
// Nothing outside this plugin should need to import from anywhere deeper.

// Terminal outcomes end the level (the Phaser instance is destroyed):
//   victory / defeat / fled
// Interrupt outcomes pause the live instance and hand control to Narrat,
// which is expected to jump back into run_level to resume the same world:
//   interact — player pressed the interact key on an Npc (target = its dialogueLabel)
//   cleared  — the last enemy died in a world that has an Exit
//   item     — an Item entity was picked up (target = its itemId)
export type ActionOutcome = 'victory' | 'defeat' | 'fled' | 'interact' | 'cleared' | 'item';

export const INTERRUPT_OUTCOMES: ReadonlySet<ActionOutcome> = new Set(['interact', 'cleared', 'item']);

// Parameters for launching an LDtk world. The whole world is loaded as one
// connected playable space; startLevel only picks which PlayerSpawn to use.
export interface LevelParams {
  worldPath: string;   // URL of the .ldtk project file (served from public/)
  startLevel?: string; // LDtk level identifier to spawn in; default = first PlayerSpawn found
  initialHp?: number;
}

export interface ActionResult {
  outcome: ActionOutcome;
  target?: string; // interact: the Npc's dialogueLabel; item: the itemId
  hpLost: number;
  remainingHp: number;
  itemsFound: string[]; // itemId fields of collected Item entities
}
