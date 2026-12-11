// Plain module singleton — no Pinia needed here.
// This state is in-flight only: it exists during an action section and
// is not saved to disk. Using Vue refs only for the 'active' flag so
// any future Vue component can watch it reactively.
import { ref } from 'vue';
import type { ActionResult } from './types';

// ─── Promise bridge ────────────────────────────────────────────────────────────

let pendingResolve: ((result: ActionResult) => void) | null = null;

export const actionActive = ref(false);

// Player HP persists across action sections for the whole session.
// Phaser writes it via completeAction; the plugin reads it when launching the next action.
export const PLAYER_MAX_HP = 10;
export const playerHp = ref<number>(PLAYER_MAX_HP);

// Called by the plugin right after creating the Phaser game.
// The returned promise resolves when Phaser calls completeAction.
export function beginAction(): Promise<ActionResult> {
  return new Promise((resolve) => {
    pendingResolve = resolve;
    actionActive.value = true;
  });
}

// Called by Phaser when the action section ends.
// Resolves the Promise that the Narrat command runner is awaiting.
export function completeAction(result: ActionResult): void {
  playerHp.value = result.remainingHp;
  actionActive.value = false;
  const resolve = pendingResolve;
  pendingResolve = null;
  if (resolve) resolve(result);
}

export function resetAction(): void {
  actionActive.value = false;
  pendingResolve = null;
  bridge.clear();
}

// ─── Event bus ────────────────────────────────────────────────────────────────
// Bidirectional mid-action communication between the Narrat plugin and Phaser.
// Use bridge.on() to subscribe, bridge.emit() to fire. on() returns an
// unsubscribe function — call it when the listener is no longer needed.
// All listeners are cleared automatically when resetAction() runs.
//
// Usage (Phaser → Narrat plugin):
//   bridge.emit('player:hp_changed', { hp: 7 });
//
// Usage (Narrat plugin → Phaser):
//   bridge.emit('narrat:use_item', { itemId: 'potion' });
//
// Listener:
//   const off = bridge.on<{ hp: number }>('player:hp_changed', ({ hp }) => { … });
//   // later: off();

type BridgeHandler<T = unknown> = (payload: T) => void;
const busListeners = new Map<string, Set<BridgeHandler>>();

export const bridge = {
  on<T = unknown>(event: string, handler: BridgeHandler<T>): () => void {
    if (!busListeners.has(event)) busListeners.set(event, new Set());
    busListeners.get(event)!.add(handler as BridgeHandler);
    return () => busListeners.get(event)?.delete(handler as BridgeHandler);
  },

  emit<T = unknown>(event: string, payload?: T): void {
    busListeners.get(event)?.forEach((h) => h(payload as unknown));
  },

  clear(): void {
    busListeners.clear();
  },
};
