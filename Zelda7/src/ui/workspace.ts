// UI Workspace — a live, in-theme view of everything in the UI manifest.
// Served by the dev server at /ui-workspace.html. For each skinnable element
// it shows: a live preview (the real asset if present, the styled fallback if
// not), an OK / MISSING badge, the exact file path to drop art at, and the
// required dimensions. Refresh after adding a file to see it go green.

import { COLORS, FONTS, UI_ELEMENTS, applyThemeCssVariables } from './theme';
import type { UiElementSpec } from './theme';

applyThemeCssVariables();

// ── Page styles (self-contained, uses the same theme vars as the game) ──────

const style = document.createElement('style');
style.textContent = `
  @font-face {
    font-family: 'Baskervville SC';
    src: url('/fonts/Baskervville_SC/BaskervvilleSC-Regular.ttf');
  }
  @font-face {
    font-family: 'Montserrat';
    src: url('/fonts/Montserrat/Montserrat-VariableFont_wght.ttf');
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    background: ${COLORS.bg};
    color: ${COLORS.text};
    font-family: ${FONTS.body};
    padding: 32px;
    line-height: 1.5;
  }
  h1, h2 {
    font-family: ${FONTS.display};
    color: ${COLORS.goldBright};
    margin: 32px 0 12px;
    letter-spacing: 0.04em;
  }
  h1 { margin-top: 0; font-size: 28px; }
  h2 { font-size: 20px; border-bottom: 1px solid ${COLORS.border}; padding-bottom: 6px; }
  .sub { color: ${COLORS.textDim}; font-size: 13px; margin-bottom: 8px; }

  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; }
  .card {
    background: ${COLORS.panelBg};
    border: 1px solid ${COLORS.border};
    border-radius: 4px;
    padding: 12px;
  }
  .card .head { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; }
  .card .label { font-weight: 600; font-size: 14px; }
  .badge { font-size: 11px; padding: 2px 8px; border-radius: 10px; font-weight: 700; letter-spacing: 0.05em; }
  .badge.ok { background: #1e3a24; color: #7ee08a; border: 1px solid #2e5a36; }
  .badge.missing { background: #3a1e1e; color: #e07a7a; border: 1px solid #5a2e2e; }
  .layer-chip { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: ${COLORS.sage}; }
  .preview {
    height: 96px; display: flex; align-items: center; justify-content: center;
    margin: 8px 0; border-radius: 3px;
    background:
      repeating-conic-gradient(#1a1626 0% 25%, #14101f 0% 50%) 0 / 16px 16px;
    border: 1px dashed ${COLORS.border};
    overflow: hidden;
  }
  .preview img { max-width: 90%; max-height: 88px; image-rendering: pixelated; }
  .preview .placeholder { color: ${COLORS.textDim}; font-size: 12px; text-align: center; }
  .path {
    font-family: monospace; font-size: 11px; color: ${COLORS.goldBright};
    background: #14101f; padding: 4px 6px; border-radius: 3px;
    word-break: break-all; cursor: pointer; display: block;
  }
  .path:hover { color: #fff; }
  .meta { font-size: 12px; color: ${COLORS.textDim}; margin-top: 6px; }
  .desc { font-size: 12px; margin-top: 6px; }

  .swatches { display: flex; flex-wrap: wrap; gap: 10px; }
  .swatch { width: 130px; }
  .swatch .chip { height: 44px; border-radius: 4px; border: 1px solid ${COLORS.border}; }
  .swatch .name { font-size: 12px; margin-top: 4px; }
  .swatch .val { font-size: 11px; color: ${COLORS.textDim}; font-family: monospace; }

  .specimen { margin: 6px 0; }
  .specimen .which { font-size: 11px; color: ${COLORS.textDim}; }

  .layout-mock { display: flex; gap: 16px; align-items: stretch; height: 220px; margin-top: 8px; }
  .mock-panel {
    border: 2px solid ${COLORS.border};
    border-radius: 4px;
    background: ${COLORS.panelBg};
    box-shadow: 0 0 0 1px ${COLORS.borderDark}, 0 0 18px 4px rgba(196,122,32,0.18);
    display: flex; align-items: center; justify-content: center;
    color: ${COLORS.textDim}; font-size: 13px; position: relative;
  }
  .mock-game { flex: 1.4; }
  .mock-dialog { flex: 1; }
  .mock-panel::before, .mock-panel::after {
    content: '✦'; position: absolute; top: 4px; color: ${COLORS.gold}; font-size: 12px; opacity: 0.7;
  }
  .mock-panel::before { left: 8px; } .mock-panel::after { right: 8px; }

  .copied { color: ${COLORS.sage} !important; }
`;
document.head.appendChild(style);

// ── Rendering helpers ───────────────────────────────────────────────────────

const root = document.getElementById('workspace')!;

function el(tag: string, cls: string, html?: string): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

function section(title: string, sub: string): HTMLElement {
  root.appendChild(el('h2', '', title));
  if (sub) root.appendChild(el('div', 'sub', sub));
  const body = el('div', '');
  root.appendChild(body);
  return body;
}

function publicPath(assetPath: string): string {
  return `public${assetPath}`;
}

// ── Header ──────────────────────────────────────────────────────────────────

root.appendChild(el('h1', '', 'Zelda VII — UI Workspace'));
root.appendChild(el('div', 'sub',
  'Everything skinnable, in one place. Green = asset present. Red = still using the programmer-art fallback — ' +
  'drop a file at the shown path (click a path to copy it) and refresh. ' +
  'Values come from <code>src/ui/theme.ts</code>; layout/chrome CSS from <code>src/css/main.css</code>.'));

// ── Layout ──────────────────────────────────────────────────────────────────

const layout = section('Screen layout', 'How the two layers share the screen: Phaser game panel (left) beside the Narrat dialogue panel (right), both wearing the same panel chrome.');
const mock = el('div', 'layout-mock');
const g = el('div', 'mock-panel mock-game', 'Phaser — action panel (4:3)');
const d = el('div', 'mock-panel mock-dialog', 'Narrat — dialogue panel');
mock.appendChild(g); mock.appendChild(d);
layout.appendChild(mock);

// ── Colors ──────────────────────────────────────────────────────────────────

const colorsBody = section('Colors', 'Edit in src/ui/theme.ts → COLORS. Both layers update.');
const swatches = el('div', 'swatches');
for (const [name, value] of Object.entries(COLORS)) {
  const s = el('div', 'swatch');
  const chip = el('div', 'chip');
  chip.style.background = value;
  s.appendChild(chip);
  s.appendChild(el('div', 'name', name));
  s.appendChild(el('div', 'val', value));
  swatches.appendChild(s);
}
colorsBody.appendChild(swatches);

// ── Fonts ───────────────────────────────────────────────────────────────────

const fontsBody = section('Fonts', 'Configured in src/config/fonts.yaml; referenced by both layers via theme.ts → FONTS.');
for (const [which, family] of Object.entries(FONTS)) {
  const spec = el('div', 'specimen');
  spec.appendChild(el('div', 'which', `${which} — ${family}`));
  const line = el('div', '', 'The dark closes over you. Sphinx of black quartz, judge my vow. 0123456789');
  line.style.fontFamily = family;
  line.style.fontSize = which === 'display' ? '22px' : '15px';
  spec.appendChild(line);
  fontsBody.appendChild(spec);
}

// ── Element cards ───────────────────────────────────────────────────────────

function elementCard(specEl: UiElementSpec): HTMLElement {
  const card = el('div', 'card');

  const head = el('div', 'head');
  const left = el('div', '');
  left.appendChild(el('div', 'label', specEl.label));
  left.appendChild(el('div', 'layer-chip', specEl.layer));
  head.appendChild(left);
  const badge = el('span', 'badge missing', 'CHECKING…');
  head.appendChild(badge);
  card.appendChild(head);

  const preview = el('div', 'preview');
  card.appendChild(preview);

  const img = new Image();
  img.onload = () => {
    badge.textContent = 'OK';
    badge.className = 'badge ok';
    preview.innerHTML = '';
    if (specEl.nineSlice) {
      // Show the 9-slice actually stretched, the way the UI uses it
      const demo = el('div', '', 'nine-slice');
      demo.style.cssText = `width:80%;height:70px;display:flex;align-items:center;justify-content:center;` +
        `color:${COLORS.textDim};font-size:11px;` +
        `border:${specEl.nineSlice}px solid transparent;` +
        `border-image:url('${specEl.assetPath}') ${specEl.nineSlice} round;`;
      preview.appendChild(demo);
    } else {
      preview.appendChild(img);
    }
  };
  img.onerror = () => {
    badge.textContent = 'MISSING';
    badge.className = 'badge missing';
    preview.innerHTML = '';
    preview.appendChild(el('div', 'placeholder', `no file yet<br>${specEl.size}`));
  };
  img.src = specEl.assetPath;

  const path = el('code', 'path', publicPath(specEl.assetPath));
  path.title = 'Click to copy';
  path.addEventListener('click', () => {
    navigator.clipboard.writeText(publicPath(specEl.assetPath));
    path.classList.add('copied');
    setTimeout(() => path.classList.remove('copied'), 600);
  });
  card.appendChild(path);

  card.appendChild(el('div', 'meta', `Required size: ${specEl.size}`));
  card.appendChild(el('div', 'desc', specEl.description));
  return card;
}

function cardsFor(layer: string, title: string, sub: string): void {
  const body = section(title, sub);
  const grid = el('div', 'grid');
  for (const e of UI_ELEMENTS.filter((x) => (layer === 'both' ? x.layer === 'both' : x.layer === layer))) {
    grid.appendChild(elementCard(e));
  }
  body.appendChild(grid);
}

cardsFor('both', 'Shared chrome', 'Skins both layers at once — highest impact per asset.');
cardsFor('phaser', 'Phaser layer (action)', 'HUD and actor art. Missing = coloured-shape fallbacks in game.');
cardsFor('narrat', 'Narrat layer (dialogue & menus)', 'Panels, buttons, portraits, backgrounds.');
