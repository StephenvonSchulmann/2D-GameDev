# Zelda VII — Design & Technical Reference

This document is a shared reference for the game's vision and the technical decisions made so far. Written to be readable by anyone who worked on it, including future-us.

> **Making content?** See [AUTHORING.md](AUTHORING.md) — a step-by-step cookbook for editing maps, sprites, UI, characters, and script. This document covers *how it works and why*; that one covers *what to do*.

---

## Common Commands

| What | Command | Run from |
|---|---|---|
| Start dev server | `npm run dev` | `zelda7/` folder |
| Build + zip for itch.io | `npm run build-web` | `zelda7/` folder |
| Edit the game world | Open `public/world/zelda7.ldtk` in **LDtk** | — |

If the terminal opens in `Narrat gamedev/` instead of `zelda7/`, run `cd zelda7` first.

---

## What This Game Is

A Zelda VII fan remake built around the mechanics of **Disco Elysium**: an ancestor voice system, branching aspect paths, and choices that reflect who you are rather than gating progression. The world is Zelda VII's (a Hyrule of implied myth and quiet wrongness), the feel is DE.

The core gameplay loop is:
- **Narrat** handles all story, dialogue, menus, and branching — the words.
- **Phaser** handles all real-time action sections — the fights.
- Results from Phaser (win/loss, damage taken, items found) feed back into the Narrat story.

---

## The Content Pipeline (the important part)

**All action-game content is authored in [LDtk](https://ldtk.io) — no code involved.** The game reads `public/world/zelda7.ldtk` directly at runtime. The workflow is:

1. Open `public/world/zelda7.ldtk` in LDtk (installed at `%LOCALAPPDATA%\Programs\ldtk`).
2. Paint maps, place entities, drag levels around the world view.
3. Save. Refresh the browser. That's it — no export step, no build step, no code.

### What the runtime understands

**Layers** (defined in the project; don't rename them without updating `MapScene.ts`):

| Layer | Type | Meaning in-game |
|---|---|---|
| `Collision` | IntGrid | `Solid` = walls/floors. `Semisolid` = jump-through platforms (land on top, jump up through). `Ladder` = climbable column (paint it through Semisolid ledges to top out onto them). |
| `Tiles` | Tiles | Free-hand visual decoration painted from a tileset. |
| `Entities` | Entities | Actor and object placement (below). |

**Entities:**

| Entity | Fields | Meaning in-game |
|---|---|---|
| `PlayerSpawn` | — | Where the player starts. One per level that can be a starting point. |
| `Exit` | — | Touching it wins the action section. |
| `Enemy` | `hp`, `patrolSpeed` | A patrolling enemy. Tweak difficulty per-placement in the editor. |
| `Item` | `itemId` | Collectible. Collected ids come back to Narrat in `action_items`. |
| `Npc` | `dialogueLabel` | Talkable (C key nearby). Pauses the world and hands `dialogueLabel` to Narrat as `action_target`. |

**Win condition:** if the world contains any `Exit`, reaching one is the only win. If there is no `Exit` but there are enemies, killing all of them wins (encounter-style). Player death is always a defeat.

**Interrupts (dialogue alongside gameplay):** the Phaser world can *pause* mid-run and hand control to Narrat, then resume the same live instance with all state intact (positions, dead enemies, taken items). Three interrupt outcomes exist: `interact` (C pressed near an Npc), `cleared` (last enemy died in a world that has an Exit), and `item` (an Item was picked up). The Narrat script runs a dispatch loop: call `run_level`, branch on `action_outcome`/`action_target`, play dialogue, and jump back to the loop — `run_level` resumes the paused world. Phaser reports events; **Narrat decides what they mean**, using its own (saved) variables — e.g. first-coin-ever dialogue lives entirely in script. The frozen game stays visible beside the dialogue panel.

**Visuals:** tiles you paint (by hand on `Tiles`, or via auto-layer rules on `Collision`) are what renders. If a Collision area has no tiles yet, the game falls back to flat-coloured cells using the IntGrid value colours — an unpainted map is always still playable. **Set up auto-layer rules in LDtk on the Collision layer** to get automatic wall/floor art as you paint collision; that entirely replaces the old hand-coded autotile table.

**Scale convention:** LDtk is authored at 16px grid; the game renders everything at 2× (32px tiles). `SCALE` lives in `MapScene.ts`.

**Actor sprites:** the loader looks for the phaser-layer files in the UI manifest (`sprite_player.png`, `sprite_enemy.png`, `sprite_exit.png`, `sprite_npc.png`, `item_coin.png`, HP pips). None exist yet — actors render as coloured shapes until the files are dropped in (harmless console load errors meanwhile). Loading is `load.image` (single static frame); **there is no sprite-sheet animation system yet** — see the PLANNED animation format in [AUTHORING.md](AUTHORING.md). PlayerController already tracks all the state (facing, attackHeight, crouch, climb, airborne) an animation layer would need.

### Tech stack

| Tool | Version | Why |
|---|---|---|
| **LDtk** | 1.5.3 | WYSIWYG map/world/entity editor. The whole content pipeline. |
| **Narrat** | 4.x | Narrative engine with a Vue/TypeScript plugin API. |
| **Phaser** | 4.0.0 | HTML5 game framework. Arcade physics. Import as `import * as Phaser from 'phaser'` (no default export). |
| **Vite** | 6.x | Bundler. Stay on 6 until Node ≥ 22.12.0 (Vite 7 minimum). |
| **Electron** | — | Desktop builds, wired by the Narrat template. |

---

## UI System

**Single source of truth: `src/ui/theme.ts`** — colors, fonts, and the full skinnable-element manifest for BOTH layers. Narrat consumes the values as CSS variables (`--z7-*`, injected at startup, used in `src/css/main.css`); the Phaser HUD imports them directly. Change a color in theme.ts and both layers update.

**The WYSIWYG workspace: `http://localhost:5173/ui-workspace.html`** (dev server). Live view of the whole manifest — layout mockup, color swatches, font specimens, and one card per skinnable element with an **OK / MISSING** badge, a live preview (real asset or the fallback), the exact file path to drop art at (click to copy), and required dimensions. This page IS the asset checklist.

**Auto-upgrade rule:** every element has a styled programmer-art fallback (coloured shapes in Phaser, CSS borders/gradients in Narrat). Drop a correctly-named file at the manifest path → refresh → the element is skinned. No code changes, ever: Phaser checks `textures.exists()`, and the CSS `border-image`/`background-image` hooks silently activate when their file appears. The highest-impact asset is `panel_frame.png` (one 9-slice frames both the game panel and the dialogue panel — the "snug" piece).

**Panel layout:** the Phaser container (`#action-game-container`) is styled entirely from main.css with the same chrome as `.dialog-panel` — same border, glow, ornament — so the action panel and dialogue panel read as one screen.

---

## Architecture: How Narrat and Phaser Talk

Unchanged from the original design and battle-tested: **Narrat and Phaser never import from each other.** They communicate through a plain module singleton (`src/action-plugin/store.ts` — not Pinia; Pinia's `getActivePinia()` fails in async Narrat command runners).

```
Narrat VM
  └─ runs `start_level "Entry"` command
       └─ ActionPlugin (index.ts)
            ├─ shows the game container div
            ├─ createActionGame() → Phaser.Game (BootScene → MapScene)
            └─ awaits beginAction()'s Promise (Narrat VM pauses here)

MapScene
  ├─ loads public/world/zelda7.ldtk + tileset images
  ├─ builds ALL levels at their world positions (one connected world)
  ├─ collision bodies from IntGrid, visuals from tiles, actors from entities
  └─ on Exit touched / all enemies dead / player death:
       └─ completeAction({ outcome, hpLost, remainingHp, itemsFound })
            └─ resolves the Promise → plugin destroys the Phaser game
                 └─ returns { action_outcome, action_hp_lost, action_items } to Narrat
```

Player HP lives in `store.ts` (`playerHp` ref) and persists across action sections. Narrat never does arithmetic on it — it reads it via `get_player_hp` and resets it via `restore_player_hp`.

### Narrat custom commands

| Command | Args | Returns |
|---|---|---|
| `run_level` | level identifier (spawn point) | `{ action_outcome, action_target, action_hp_lost, action_items }` — starts the world, or resumes the paused instance if the last outcome was an interrupt |
| `get_player_hp` | — | current HP number |
| `restore_player_hp` | — | — (sets HP to max) |

Reading results in narrat script requires the `$` sigil: `if (== $result.action_outcome "victory"):`

---

## File Map

```
public/
└── world/
    └── zelda7.ldtk                   — THE GAME WORLD. Edit in LDtk.
src/
├── index.ts                          — App entry. Registers ActionPlugin before startApp().
├── scripts/
│   └── game.narrat                   — Story script (test loop for now).
└── action-plugin/
    ├── types.ts                      — Narrat↔Phaser contract (LevelParams, ActionResult).
    ├── store.ts                      — Promise bridge + playerHp + event bus.
    ├── index.ts                      — ActionPlugin: start_level / get_player_hp / restore_player_hp.
    ├── ldtk/
    │   └── ldtkTypes.ts              — Typed subset of the LDtk JSON format + helpers.
    └── phaser/
        ├── game.ts                   — createActionGame() factory.
        ├── textures.ts               — Shared actor texture keys (rect fallback if missing).
        ├── CombatSystem.ts           — Sword hitbox vs enemies, contact damage.
        ├── scenes/
        │   ├── BootScene.ts          — Indirection for future preloading.
        │   └── MapScene.ts           — LDtk world → playable scene. The whole runtime loader.
        ├── player/PlayerController.ts — Zelda II moveset (walk/jump/attack, i-frames).
        └── enemy/Enemy.ts            — HP, knockback, patrol.

_archive/                             — Pre-LDtk work (hand-coded chunks, HTML editors,
                                        hand-mapped autotiler). Kept for reference only.
```

---

## Moveset & Combat Details

The player moveset is deliberately **committed**, Zelda II style:

| Input | Action |
|---|---|
| Left / Right | Walk. In the air only gentle steering — the jump arc is committed at takeoff. |
| Down | Crouch (anywhere, airborne included; roots you on the ground, body shrinks to lower half) / climb down a ladder. |
| Up | Aim high (held with attack) / climb up a ladder. Up does **not** jump. |
| X | Jump — fixed heavy arc (high gravity). Crouch-jumping works. No jump mid-swing. Also hops off ladders. |
| Z | Attack — discrete press, no hold-to-repeat. A grounded swing halts you. |

**Attack lanes (Head/Chest/Legs)** — aim locks at swing start: Up held = `high`, crouched = `low`, otherwise `mid`. The sword hitbox is a narrow 16px band at the lane height (anchored to the feet), so lanes are genuinely distinct zones — future enemies can be vulnerable only at specific heights.

**Shield (passive)** — up whenever the player is *not* attacking, stunned, or climbing, guarding chest-height standing and low when crouched. It blocks **ranged/weapon attacks only** (projectiles, sword swings — future systems; `Enemy.deflect()` and `shieldPush()` are the ready-made hooks). Body contact with enemies always deals damage — walking into things hurts, shield or no shield.

**Ladders** — vertical traversal tool; jumps are for horizontal platforming and dodging, and deliberately can't reach 3-tile-high platforms. Climbing snaps to the ladder's centre line, disables gravity, exits by topping out (small pop onto the lip), reaching ground, or hopping off with X. Taking damage knocks you off. "Stairs" are the same mechanic with different art, when art exists.

**Sword hitbox** — checked manually against enemy bounds each frame with `Phaser.Geom.Rectangle.Overlaps` (~240ms swing, ~500ms cooldown).

**Per-swing hit flag** (`hitThisSwing` on Enemy) — one swing deals damage once; cleared on the falling edge of `player.isAttacking`.

**Player i-frames** — ~900ms immunity after contact damage. **Enemy knockback** — 250ms, then patrol resumes.

---

## Problems We've Already Solved

| Problem | Solution |
|---|---|
| Vite 7 requires Node ≥ 22.12.0 | Locked Vite to `^6.3.5` |
| Phaser 4 has no default export | `import * as Phaser from 'phaser'` everywhere |
| Pinia crashes in async command runner | Plain module singleton (`store.ts`) |
| Narrat arithmetic/interpolation unreliable | Keep numbers in TypeScript; Narrat only branches on returned values |
| `%{$varName}` renders literally in dialogue | Don't interpolate; show values via Phaser HUD or branch with `if` |
| `choice:` first item consumed as prompt | Always put a plain prompt line before the first option |
| Label falls off end silently | Always end labels with an explicit `jump` |
| `result.action_outcome` comparison always false | `$` prefix required: `$result.action_outcome` |
| Content-as-code (paste-from-editor loop) | Replaced entirely by LDtk + runtime loader (2026-07) |
| Hand-mapped autotile tables per tileset | Replaced by LDtk auto-layer rules (define visually, per tileset) |

---

## Next Steps (rough tiers, nothing committed)

**Tier 1 — Make the world real**
- Set up auto-layer rules on the Collision layer in LDtk (wall/floor art from Dusty_tileset)
- Author real levels; grow the starter two-room world
- Actor sprites: `sprite_player.png`, `sprite_enemy.png`, `sprite_exit.png`

**Tier 2 — NPCs and items**
- `Npc` entity → talk prompt → `dialogueLabel` jumps into a Narrat label mid-action (the bridge event bus exists for this)
- Items registered in Narrat's `items.yaml` so `action_items` land in the real inventory

**Tier 3 — More entity types**
- Doors/keys, hazards (spikes, lava), multiple enemy archetypes (new Enemy fields or new entities)
- Level custom fields (music, gravity, darkness…)

**Tier 4 — Narrat depth**
- Ancestor voice system, aspect path branching, save/load integration
