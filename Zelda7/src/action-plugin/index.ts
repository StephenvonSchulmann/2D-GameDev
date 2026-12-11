import { NarratPlugin, CommandPlugin } from 'narrat';
import type Phaser from 'phaser';
import { createActionGame } from './phaser/game';
import { MapScene } from './phaser/scenes/MapScene';
import { beginAction, playerHp, PLAYER_MAX_HP } from './store';
import { INTERRUPT_OUTCOMES } from './types';
import type { LevelParams } from './types';

// The one LDtk project the game runs from. Edit it in LDtk; the runtime
// reads it directly — no export or build step needed.
export const WORLD_PATH = '/world/zelda7.ldtk';

// ─── Narrat command argument shapes ──────────────────────────────────────────

interface StartLevelArgs {
  levelId: string;
}

// ─── ActionPlugin ─────────────────────────────────────────────────────────────

export class ActionPlugin extends NarratPlugin {
  pluginId = 'action-game';

  private container: HTMLElement | null = null;
  private mount: HTMLElement | null = null;
  private phaserGame: Phaser.Game | null = null;
  private modalObserver: MutationObserver | null = null;

  // Narrat picks these up automatically when the plugin is registered.
  // Typed as any[] because each command has different option shapes.
  customCommands: CommandPlugin<any>[] = [
    // run_level <levelId>
    // Starts the LDtk world — or, if a paused instance is alive (because the
    // last result was an interrupt: interact / cleared / item), resumes that
    // same world with all its state intact. Returns when the action next
    // pauses or ends. Terminal outcomes destroy the instance; interrupts
    // leave it paused and visible behind the Narrat dialogue.
    CommandPlugin.FromOptions<StartLevelArgs>({
      keyword: 'run_level',
      argTypes: [
        { name: 'levelId', type: 'string' },
      ],
      runner: async (cmd) => {
        const { levelId } = cmd.options;

        if (this.phaserGame) {
          // Live paused instance — resume it in place.
          (this.phaserGame.scene.getScene('MapScene') as MapScene).resumeFromNarrat();
        } else {
          const params: LevelParams = {
            worldPath: WORLD_PATH,
            startLevel: levelId,
            initialHp: playerHp.value,
          };
          this.showContainer();
          this.phaserGame = createActionGame({ parent: this.mount!, params });
        }

        const result = await beginAction();

        if (!INTERRUPT_OUTCOMES.has(result.outcome)) {
          this.destroyGame();
          this.hideContainer();
        }

        return {
          action_outcome: result.outcome,
          action_target: result.target ?? '',
          action_hp_lost: result.hpLost,
          action_items: result.itemsFound,
        };
      },
    }),

    // get_player_hp
    // Returns the player's current HP so Narrat script can branch on it.
    CommandPlugin.FromOptions<{}>({
      keyword: 'get_player_hp',
      argTypes: [],
      runner: async () => playerHp.value,
    }),

    // restore_player_hp
    // Resets player HP to full. Called from Narrat when the player rests.
    CommandPlugin.FromOptions<{}>({
      keyword: 'restore_player_hp',
      argTypes: [],
      runner: async () => { playerHp.value = PLAYER_MAX_HP; },
    }),
  ];

  // ─── Lifecycle ─────────────────────────────────────────────────────────────

  onAppMounted(): void {
    // Create the framed container plus an inner mount for the Phaser canvas.
    // Phaser's FIT scaler measures its parent, so the canvas goes in the
    // inset mount — the gap between frame and canvas is themeable breathing
    // room (--z7-panel-inset). All styling lives in main.css. Hidden until needed.
    this.container = document.createElement('div');
    this.container.id = 'action-game-container';
    this.container.style.display = 'none';
    this.mount = document.createElement('div');
    this.mount.className = 'action-game-mount';
    this.container.appendChild(this.mount);
    document.body.appendChild(this.container);
  }

  // ─── Private helpers ───────────────────────────────────────────────────────

  private showContainer(): void {
    if (this.container) this.container.style.display = 'block';
    this.startModalObserver();
  }

  private hideContainer(): void {
    if (this.container) this.container.style.display = 'none';
    this.stopModalObserver();
  }

  private destroyGame(): void {
    if (this.phaserGame) {
      this.phaserGame.destroy(true);
      this.phaserGame = null;
    }
  }

  private startModalObserver(): void {
    this.modalObserver = new MutationObserver(() => {
      const modalOpen = !!document.querySelector('.system-menu, .game-menu, .menu-modal, .modal-mask');
      if (this.container) {
        this.container.style.visibility = modalOpen ? 'hidden' : 'visible';
      }
    });
    this.modalObserver.observe(document.body, { childList: true, subtree: true });
  }

  private stopModalObserver(): void {
    this.modalObserver?.disconnect();
    this.modalObserver = null;
  }
}
