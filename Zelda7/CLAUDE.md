# Zelda VII — project instructions

Narrat (story/dialogue) + Phaser (side-scrolling action) fan remake, Disco Elysium-flavored.

- **[DESIGN.md](DESIGN.md)** — architecture, how the layers talk, solved problems. Read before structural work.
- **[AUTHORING.md](AUTHORING.md)** — content cookbook (maps, sprites, UI, characters, script).

## Workflow

- Content is authored in **LDtk** (`public/world/zelda7.ldtk`) and read at runtime — no export/build step. Extend that pipeline rather than adding content-as-code.
- **Verify with `npx tsc --noEmit`, then hand over.** The user playtests; don't drive the browser.
- Commit only when asked. The user reviews between steps.

## Art — do not build tooling for this

The user generates art in their own tools (Illustrious XL locally, etc.) and curates/sanitizes assets themselves. Two attempts at art pipelines were rejected and deleted. The game side is already fully defined: drop files at the manifest paths in `src/ui/theme.ts` (live checklist at `/ui-workspace.html`), Aseprite conventions in AUTHORING.md. Nothing more is wanted here.

## Narrat syntax — verified, do not guess

- Character speech is a command: `talk <speaker> <pose> "text"`. A bare `speaker "text"` errors with "<speaker> is not a valid command". Pose is required but ignored when the character has no `sprites` block.
- `set data.x value` = **persistent** save data (read as `$data.x`). `var x value` = scope-local, temporary, vanishes when the label exits. Use `set data.x` for anything remembered.
- Every label must end with an explicit `jump` — no fall-through.
- `choice:` needs a plain prompt line before the first option.
- No arithmetic, no `%{$var}` interpolation — branch with `if` on returned values instead.
- Reading command results requires the `$` sigil: `$result.action_outcome`.

## Phaser layer

- `import * as Phaser from 'phaser'` (Phaser 4 has no default export).
- One screen = 20×15 tiles of 16px, rendered at SCALE=2 → 640×480 canvas.
- Narrat↔Phaser bridge is a plain module singleton (`store.ts`), never Pinia — Pinia breaks in async command runners.
- HP and other persistent numbers live in `store.ts`, never in Narrat variables.
