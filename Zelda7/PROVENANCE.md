# Where the parts of Zelda7 came from

Copied from `Narrat gamedev\zelda7` at local commit `7a8c068` (2026-08-04). The local git history (18 commits, 2026-07-20 to 2026-08-04) was not carried over. Left out: `node_modules/`, `dist/`, `zelda7-web.zip` (a web build), and the local `.claude/` folder. No secrets were in the tracked files.

The project went through three phases. The game still runs on Narrat in the final phase: Narrat drives the story and menus, and a Phaser plugin runs the action levels inside it.

## Phase 1: Narrat template (April 2026)

Scaffolded from the Narrat template on 2026-04-13. These files are template code or template config, mostly unchanged:

- `README.md` (still the stock template readme), `LICENSE`, `index.html`, `package.json`, `vite.config.ts`, `tsconfig.json`, `.nvmrc`, prettier files, `.vscode/`
- Electron and Steam packaging: `electron-main.js`, `electron-preload.js`, `forge.config.js`, `steam_appid.txt`, `scripts/`, `src/steam-plugin.ts`
- `src/config/*.yaml` (audio, buttons, items, quests, skills, skillchecks, tooltips and so on), `src/strings/`, `src/constants.ts`, `src/env.d.ts`, `types/`
- Fonts, UI button prompts, `public/img/backgrounds/curtain.webp` and `map.webp`, `public/social-media-banner.png`, `icon.png`

## Phase 2: Narrat plus a hand-built Phaser action layer (April to June 2026)

The first attempt at real-time action: hand-coded map chunks and encounters, a procedural dungeon generator, a hand-written autotiler, and three HTML editors. All of it was replaced in phase 3 and is kept only as reference in `_archive/` (not built or loaded):

- `_archive/src/` (ActionScene, chunkData, encounterData, DungeonGenerator, TilePainter, TileViewerScene, WorldTiler)
- `_archive/tools/` (chunk, encounter and tile-viewer editors)
- Tilesets and backgrounds from this time that are still used: `DeepForestTileset.png`, `Dusty_tileset.png`, `Lava_tileset.png`, `dungeon.svg`, `title.svg`

## Phase 3: Narrat plus Phaser 4 with LDtk levels (July to August 2026)

Everything authored after the switch to LDtk on 2026-07-20:

- `src/action-plugin/`: the Phaser side (player controller with the Zelda II-style moveset, map loader reading the LDtk file at runtime, enemies, training dummy, combat) and the Narrat command bridge (`run_level`, `get_player_hp`, `restore_player_hp`, store singleton)
- `public/world/zelda7.ldtk`: the level data
- `src/ui/theme.ts`, `src/ui/workspace.ts`, `ui-workspace.html`, `src/css/main.css`: the UI theme system and asset checklist
- Changed from the template in this phase: `src/index.ts` (registers the action plugin and theme), `src/scripts/game.narrat` (the actual game script), `src/config/characters.yaml`, `src/config/screens.yaml`
- Player sprites and Aseprite files in `public/img/sprites/` (Idle, run, jump, climb, jab sheets), from 2026-07-22 to 2026-08-04
- Concept art at the root: `Bombey.png`, `Chaoti.png`, `Illias.png`, `Lien.png` / `Lien.pdn`, `Munkey.png`, `Sails.png`, `Spear.png`
- Docs: `DESIGN.md`, `AUTHORING.md`, `CLAUDE.md`, `.gitattributes`

## After Zelda7

On 2026-11-12 the idea was restarted as a new game in the same world on the Shallot engine (sprites in 3D levels, Blender glTF levels, Ink dialogue, no Narrat). That work lives in `Narrat gamedev\shallot-spike\` and is not part of this folder.
