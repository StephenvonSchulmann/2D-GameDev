# Zelda VII — Authoring Guide

A follow-along cookbook for editing the game's content. For *how it works and why*, see [DESIGN.md](DESIGN.md); this file is just **do this, then that**.

## The mental model (read once)

Content lives in a few source-of-truth files, and the running game reads them directly — there is no build/export step for content. Edit a file, refresh the browser, see the change.

| You want to change… | Edit this | Tool |
|---|---|---|
| Maps, collision, enemy/item/NPC placement | `public/world/zelda7.ldtk` | **LDtk** |
| Sprites & UI art (the actual images) | drop files under `public/img/…` | **UI Workspace** (browser) |
| UI colors, fonts, spacing | `src/ui/theme.ts` | text editor |
| Who characters are (name, color, portrait) | `src/config/characters.yaml` | text editor |
| Story, dialogue, branching | `src/scripts/game.narrat` | text editor |

**Two windows to keep open while working** (after `npm run dev` in the `zelda7/` folder):
- The game: <http://localhost:5173>
- The UI Workspace (your live asset checklist): <http://localhost:5173/ui-workspace.html>

Everything hot-reloads. If a change doesn't show, hard-refresh (Ctrl+Shift+R).

**In-game controls:** Arrows = move / aim / climb · Down = crouch · X = jump · Z = attack · C = talk.

---

## Recipe: Edit a map

1. Open `public/world/zelda7.ldtk` in **LDtk** (installed at `%LOCALAPPDATA%\Programs\ldtk`).
2. Pick a level (or make one — see below). Each level has three layers:
   - **Collision** (IntGrid): paint `Solid` (walls/floors), `Semisolid` (jump-through platforms), or `Ladder` (climbable).
   - **Tiles**: free-hand decorative tiles from a tileset.
   - **Entities**: drag in the objects below.
3. Save the file. Refresh the browser. Done — no other step.

**Entities and their fields** (select the entity in LDtk, set fields in the right-hand panel):

| Entity | Fields to set | Effect |
|---|---|---|
| `PlayerSpawn` | — | Where the player appears. Put one in any level you'll start in. |
| `Exit` | — | Touching it wins the level. |
| `Enemy` | `hp`, `patrolSpeed` | A patrolling enemy; tune per placement. |
| `Item` | `itemId` | Collectible; the id is reported to the story (see NPC recipe). |
| `Npc` | `dialogueLabel` | Talkable with C; jumps to that label in the script. |
| `Dummy` | — | Training target for tuning combat. Takes hits, never moves, never hurts you, and has no physics body so you can stand inside it. Prints the lane, the gap in native px, and how far into the swing each hit landed. Press **V** in game to outline the hitboxes. |

**Tips**
- **Ladders:** paint a `Ladder` column straight *up through* a `Semisolid` ledge — you'll climb up and step onto it, or stand on it and press Down to descend.
- **Reachability:** the jump clears ~2.5 tiles on purpose. Use ladders for anything taller.
- **Connecting levels:** drag levels next to each other in LDtk's **world view**. The whole world loads as one connected space; `run_level "LevelName"` just picks which level's `PlayerSpawn` you start at.
- **Auto-art (optional):** set up LDtk **auto-layer rules** on the Collision layer to paint wall/floor tiles automatically as you draw collision. Until you do, collision shows as flat-colored blocks — still fully playable.
- Authoring grid is 16px; the game renders at 2× (32px).

---

## Recipe: Add or replace a sprite / UI image

1. Open the **UI Workspace**: <http://localhost:5173/ui-workspace.html>.
2. Find the element's card. Red **MISSING** = still using placeholder art; green **OK** = a file is present.
3. Click the file path on the card to copy it (e.g. `public/img/sprites/sprite_player.png`). Note the **required size** listed right below the preview.
4. Create your PNG at that exact size and save it to that exact path.
5. Refresh. The badge turns green and the art appears in-game automatically — **no code changes, ever.**

**Where to start:** `panel_frame.png` (a 48×48, 16px-slice frame) is the highest-impact file — it skins *both* the game panel and the dialogue panel at once, tying the two halves of the screen together.

**Actor art** (`sprite_player`, `sprite_enemy`, `sprite_exit`, `sprite_npc`, `item_coin`, `hp_pip_full/empty`) all follow the same drop-in rule: until a file exists, the game draws a colored shape; add the file and it's replaced. **These files don't exist yet — you create them** at the paths shown (the folder currently holds only the tilesets).

> **Resolution:** one screen is 20×15 tiles of 16×16, rendered at 2× (internal 320×240 → 640×480 canvas). The player stands **3 tiles tall** with a **1 tile wide** hitbox — 48×16 native, 96×32 on screen — which is Super Castlevania IV's proportions. Author art at native 16px scale; the game draws it at 2×.

### Animating a sprite (strips work now; Aseprite tags are the destination)

**Sprite sheets are live for the player.** A manifest entry with a `frameSize` is sliced into frames instead of loaded flat, its `anims` list becomes Phaser animations, and `actor` groups several sheets into one character — so each motion can be its own file. All of it lives in `src/ui/theme.ts`:

```ts
  {
    id: 'sprite_player_climb',
    actor: 'player',
    assetPath: '/img/sprites/Climb-Sheet.png',
    frames: 4,
    anims: [
      { key: 'climb',      from: 0, to: 1, fps: 6 },
      { key: 'climb_exit', from: 2, to: 3, fps: 10, repeat: 0 },
    ],
  },
```

`frames` is a **count**, not a size — the cell width is worked out by dividing the image, so you can resize or re-scale a sheet freely without touching code, as long as the count still divides its width evenly. (If it doesn't, the console says so rather than silently dropping a frame.) Strips are a single row; cell height is the image height.

To add a motion: export a horizontal strip of equal cells, add an entry with the same `actor`, and list its frame ranges. `repeat: 0` plays once; leave it off to loop. Tune `fps` here — it's the one number worth fiddling with by eye. Animation keys the code looks for: `idle`, `run`, `crouch`, `attack`, `jump_rise`, `jump_apex`, `jump_fall`, `jump_land`, `climb`, `climb_exit`. Anything missing falls back to `idle`, so partial art still plays.

**Cells can be wider than 64** when a weapon needs the room — the jab sheet is 100×48. The one rule is that the **body stays on the cell's centre line**, because that's the point the sprite is anchored to and mirrored about. Pad both sides equally; extra empty pixels cost nothing.

**Jump poses are chosen by physics, not by a timer** — rising, apex, falling and landing are picked from the body's vertical speed, so the pose always matches what's actually happening. The landing frame holds for 140ms after touchdown.

**Cell conventions the code assumes:** figure standing on the cell's **bottom edge**, torso centred horizontally, drawn **facing right** (the game mirrors for left). The cell can be much wider than the character — the hitbox is separate, so weapons swing outside it freely.

**Aseprite remains the destination.** Phaser loads its exports natively (`load.aseprite` + `anims.createFromAseprite`), which replaces the hand-written `anims` list with the file's own tags — frame timing and pose names come straight from the timeline. Wire that up once a tagged PNG + JSON export exists.

**Authoring conventions (the loader will assume these):**
- One `.aseprite` file per character. Canvas wide enough for your biggest attack swing, **body centered horizontally, feet on the bottom edge**, drawn **facing right** (the code mirrors for left).
- One **tag per pose**, named exactly: `idle`, `walk`, `jump`, `fall`, `crouch`, `attack_high`, `attack_mid`, `attack_low`, `climb`.
- Weapon art may extend past the actual hitbox — hitboxes are code-driven lanes, independent of the art.
- Export: **File → Export Sprite Sheet** → PNG + **JSON (Array)**, with **tags** and **trim** enabled (trim makes the wide canvas cost nothing at runtime). Save both files at the manifest path: `sprite_player.png` + `sprite_player.json`.

Suggested frame counts to start: idle 1–2 · walk 4–6 · jump/fall 1–2 · crouch 1 · attacks 2–3 each · climb 2.

When the first export exists, hand it over and the loader + PlayerController wiring get built to match (all the driving state — facing, attackHeight, crouch, climb, airborne — already exists). Enemies and NPCs will use the same pipeline later.

---

## Note: AI-assisted art

Art generation happens **outside this repo**, in your own tools (Illustrious XL, Nano Banana, whatever you like) — you prompt, curate, and sanitize; the game just consumes finished files. Everything downstream is already defined:

- **Sprites** land at the manifest paths per the sprite recipe above (Workspace shows the paths and required sizes), refined in Aseprite per the Animating conventions.
- **Dialogue portraits** are where painterly output shines — ~256px at `public/img/characters/`, wired via the character recipe. No pixelization involved.
- Useful prompt keywords for sprite-able output, kept for reference: *strict side view facing right, flat colors, plain white background, no text*. AI "pixel art" is fake-res — downscale to true resolution in Aseprite (Sprite → Sprite Size, Nearest Neighbor).

---

## Recipe: Change UI colors, fonts, or spacing

1. Edit `src/ui/theme.ts`:
   - `COLORS` — every color, used by **both** layers. Change `gold` and both the dialogue accents and the HP pips shift together.
   - `FONTS` — `display` (headers, speaker names) and `body` (dialogue, HUD).
   - `LAYOUT.panelInset` — the breathing room between the game panel's frame and the canvas.
2. Save. Both layers update live. Use the Workspace's swatch/specimen rows to preview.

**Adding a new font family:** register it in `src/config/fonts.yaml` (copy an existing `fontSets` block, point it at a file in `public/fonts/`), then reference its `fontFamily` string in `FONTS` in theme.ts.

> Don't edit colors in `src/css/main.css` — it only reads the `--z7-*` variables that theme.ts injects. theme.ts is the single source of truth.

---

## Recipe: Add or edit a character

1. Edit `src/config/characters.yaml`. Add an entry under `characters:`:
   ```yaml
   smith:
     name: The Smith          # shown as the speaker label
     style:
       color: '#c9a24a'       # speaker-name color
   ```
2. That's enough to have them speak (text-only). To give them a **dialogue portrait**:
   ```yaml
   smith:
     name: The Smith
     style:
       color: '#c9a24a'
     sprites:
       idle: smith.png        # file goes at public/img/characters/smith.png
   ```
   The pose key (`idle`) must match the pose you use in the `talk` command (see below). No portrait = no image shown, which is fine.

---

## Recipe: Write story / dialogue

Edit `src/scripts/game.narrat`. The essentials:

```narrat
# A narrator line — just a quoted string:
  "The dark closes over you."

# A character speaking — the `talk` COMMAND (speaker, pose, text):
  talk smith idle "You'll want a sharper edge before the deep rooms."

# Persistent save data (survives save/load) — set to write, $data.x to read:
  set data.metSmith true
  if (== $data.metSmith false):
    jump first_meeting
```

**Hard rules (these will bite you otherwise):**
- Character speech is `talk <id> <pose> "text"` — a bare `smith "text"` errors with "smith is not a valid command."
- `set data.x` persists across saves; `var x` is temporary and vanishes when the label ends. Use `set data.x` for anything that must be remembered.
- **Every label must end with an explicit `jump`** — execution does not fall through to the next label.
- A `choice:` block needs a plain prompt line before the first option.
- Don't do arithmetic or `%{$var}` interpolation in Narrat — it's unreliable. Branch with `if` on returned values instead.

---

## Recipe: Add a talking NPC (end to end)

This touches all three subsystems — the common case. To add a smith who comments once:

1. **LDtk** — place an `Npc` entity where you want them, set its `dialogueLabel` field to `smith`. Save.
2. **characters.yaml** — add a `smith:` character (name + color, per the character recipe).
3. **game.narrat** — in the `level_loop` dispatch, route the target to a label, and write the label:
   ```narrat
   level_loop:
     var r (run_level "Entry")
     if (== $r.action_outcome "interact"):
       if (== $r.action_target "elder"): jump talk_elder
       if (== $r.action_target "smith"): jump talk_smith   # ← add this
       jump level_loop
     # …existing cleared / item / victory branches…

   talk_smith:
     talk smith idle "Mind the low ceilings. And the dead."
     jump level_loop            # ← always jump back to resume the world
   ```
4. Refresh, walk up to the NPC, press **C**. The world freezes, they speak, and dismissing the dialogue drops you back exactly where you stood.

> **Why the loop:** the Phaser world pauses and hands control to Narrat on `interact`; jumping back to `level_loop` calls `run_level` again, which *resumes the same paused world* with all its state. `cleared` (room cleared) and `item` (pickup) arrive the same way — branch on them in the loop to add ancestor-voice or item dialogue.

> **Dialogue waits for a clean moment.** Interrupts queue rather than firing instantly: the world only freezes once the player is on the ground or a ladder, not mid-jump or mid-swing, so the pause doesn't snap them rigid in mid-air. The event itself still lands immediately — a coin vanishes the moment you touch it — and if the player somehow never settles, the dialogue runs anyway after two seconds. Several interrupts in quick succession play in order.

---

## When something breaks

- **Dialogue error panel** ("X is not a valid command"): you used `speaker "text"` instead of `talk speaker pose "text"`, or misspelled a command.
- **NPC won't talk:** its `dialogueLabel` in LDtk doesn't match a branch in `level_loop`, or you're not close enough / not pressing C.
- **Art not showing:** check the Workspace — is the badge green? Wrong path or filename is the usual cause. Hard-refresh.
- **Map change not applying:** did you *save* in LDtk? Then refresh the browser.
- **Player falls through / can't reach a platform:** collision painting gap, or a platform out of jump range that needs a ladder.
