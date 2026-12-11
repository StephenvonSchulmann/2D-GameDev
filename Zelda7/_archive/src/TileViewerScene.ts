import * as Phaser from 'phaser';

// Launched via the `view_tiles` Narrat command.
// Shows every frame in a spritesheet in a scrollable grid with index labels.
// Arrow keys nudge the margin/spacing offset so you can fix misalignment.
// Offset values are printed on screen — copy them into ActionScene once correct.
// ESC closes the viewer.

const SHEET_KEY  = 'debug_sheet';
const CELL       = 48;   // display size per tile (upscaled from 16px)
const COLS       = 8;    // frames per row (matches 128px / 16px sheet width)
const LABEL_H    = 10;   // px reserved below each tile for the index label
const PAD        = 6;    // gap between cells
const STEP       = 1;    // pixels per nudge

interface ViewerParams {
  mode: 'tile-viewer';
  sheetPath: string;   // e.g. 'img/sprites/tileset_cave.png'
  frameW: number;
  frameH: number;
  sheetW: number;
  sheetH: number;
}

export class TileViewerScene extends Phaser.Scene {
  private marginX  = 0;
  private marginY  = 0;
  private spacingX = 0;
  private spacingY = 0;
  private infoText!: Phaser.GameObjects.Text;
  private grid!: Phaser.GameObjects.Container;
  private keys!: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    shiftUp: Phaser.Input.Keyboard.Key;
    shiftDown: Phaser.Input.Keyboard.Key;
    shiftLeft: Phaser.Input.Keyboard.Key;
    shiftRight: Phaser.Input.Keyboard.Key;
    esc: Phaser.Input.Keyboard.Key;
  };
  private params!: ViewerParams;

  constructor() {
    super({ key: 'TileViewerScene' });
  }

  preload(): void {
    this.params = this.registry.get('params') as ViewerParams;
    this.load.image(SHEET_KEY + '_raw', this.params.sheetPath);
  }

  create(): void {
    const { frameW, frameH, sheetW, sheetH } = this.params;

    this.cameras.main.setBackgroundColor('#111118');

    // Info panel at the top
    this.infoText = this.add.text(8, 8, '', {
      fontSize: '11px', color: '#e8dfc0', fontFamily: 'monospace',
      backgroundColor: '#00000088', padding: { x: 6, y: 4 },
    }).setScrollFactor(0).setDepth(20);

    // Hotkey legend
    this.add.text(8, this.scale.height - 20,
      'Arrows: nudge margin  |  Shift+Arrows: nudge spacing  |  ESC: close',
      { fontSize: '10px', color: '#888899', fontFamily: 'monospace' }
    ).setScrollFactor(0).setDepth(20);

    this.grid = this.add.container(0, 40);
    this.rebuildGrid();
    this.updateInfo();

    const kb = this.input.keyboard!;
    this.keys = {
      up:    kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      down:  kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      left:  kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      shiftUp:    kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      shiftDown:  kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      shiftLeft:  kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      shiftRight: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      esc: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC),
    };

    // Scroll grid with mouse wheel
    this.input.on('wheel', (_p: unknown, _go: unknown, _dx: unknown, dy: number) => {
      this.grid.y = Phaser.Math.Clamp(this.grid.y - dy, -2000, 40);
    });
  }

  update(): void {
    let dirty = false;

    if (Phaser.Input.Keyboard.JustDown(this.keys.up))    { this.marginY  -= STEP; dirty = true; }
    if (Phaser.Input.Keyboard.JustDown(this.keys.down))  { this.marginY  += STEP; dirty = true; }
    if (Phaser.Input.Keyboard.JustDown(this.keys.left))  { this.marginX  -= STEP; dirty = true; }
    if (Phaser.Input.Keyboard.JustDown(this.keys.right)) { this.marginX  += STEP; dirty = true; }
    if (Phaser.Input.Keyboard.JustDown(this.keys.shiftUp))    { this.spacingY -= STEP; dirty = true; }
    if (Phaser.Input.Keyboard.JustDown(this.keys.shiftDown))  { this.spacingY += STEP; dirty = true; }
    if (Phaser.Input.Keyboard.JustDown(this.keys.shiftLeft))  { this.spacingX -= STEP; dirty = true; }
    if (Phaser.Input.Keyboard.JustDown(this.keys.shiftRight)) { this.spacingX += STEP; dirty = true; }

    if (dirty) {
      this.rebuildGrid();
      this.updateInfo();
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.esc)) {
      // Signal back to the plugin that the viewer is done
      import('../../store').then(({ completeAction }) => {
        completeAction({ outcome: 'fled', hpLost: 0, remainingHp: 10, itemsFound: [] });
      });
    }
  }

  private rebuildGrid(): void {
    this.grid.removeAll(true);

    const { frameW, frameH, sheetW, sheetH } = this.params;
    const scale = CELL / frameW;

    // Reparse the raw image into a spritesheet with current offset values
    const rawTex = this.textures.get(SHEET_KEY + '_raw');
    const img = rawTex.getSourceImage() as HTMLImageElement;

    // Destroy previous parsed texture if it exists
    if (this.textures.exists(SHEET_KEY)) this.textures.remove(SHEET_KEY);

    this.textures.addSpriteSheet(SHEET_KEY, img as HTMLImageElement, {
      frameWidth:  frameW,
      frameHeight: frameH,
      margin:  Math.max(0, this.marginY),   // top/bottom margin
      spacing: Math.max(0, this.spacingY),  // gap between rows
      startFrame: 0,
    });

    const totalFrames = this.textures.get(SHEET_KEY).frameTotal - 1; // -1 for __BASE
    let col = 0, row = 0;

    for (let i = 0; i < totalFrames; i++) {
      const x = PAD + col * (CELL + PAD);
      const y = PAD + row * (CELL + PAD + LABEL_H);

      // Tile background
      const bg = this.add.rectangle(x + CELL / 2, y + CELL / 2, CELL, CELL, 0x222233);
      this.grid.add(bg);

      // Tile image
      const img = this.add.image(x + CELL / 2, y + CELL / 2, SHEET_KEY, i)
        .setScale(scale)
        .setOrigin(0.5);
      this.grid.add(img);

      // Index label
      const label = this.add.text(x + CELL / 2, y + CELL + 1, String(i), {
        fontSize: '9px', color: '#aaaacc', fontFamily: 'monospace',
      }).setOrigin(0.5, 0);
      this.grid.add(label);

      col++;
      if (col >= COLS) { col = 0; row++; }
    }
  }

  private updateInfo(): void {
    this.infoText.setText(
      `marginX: ${this.marginX}  marginY: ${this.marginY}  ` +
      `spacingX: ${this.spacingX}  spacingY: ${this.spacingY}  ` +
      `(copy these into addSpriteSheet options when correct)`,
    );
  }
}
