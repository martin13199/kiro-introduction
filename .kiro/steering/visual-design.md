---
inclusion: auto
---

# Visual Design — Flappy Kiro

Fifth steering file in the set. Companion to `coding-standards.md`,
`canvas-and-collision.md`, `game-architecture.md`, and `game-mechanics.md`.

Covers the visual topics not addressed elsewhere: the sketchy retro aesthetic,
background texture algorithm, colour palette rules, pipe visual style, UI overlay
composition, and the timing of screen-space feedback effects (screen shake,
difficulty flash, score popup). Do not repeat patterns already in other files.

---

## 1. Colour Palette

All colours used in the game come from this palette. Do not introduce colours
outside it. Values are defined here as the canonical reference — not in
`game-config.json` (colours are not tunable game parameters).

| Token                 | Hex       | Usage                                          |
|-----------------------|-----------|------------------------------------------------|
| `SKY`                 | `#A8C8E8` | Canvas background base fill                    |
| `SKY_STROKE`          | `#8AACCF` | Sketchy background stroke lines                |
| `PANEL_DARK`          | `#1A1A2E` | Title and button panel fills                   |
| `PANEL_GAME_OVER`     | `#0D0D1A` | Game-over overlay fill                         |
| `SCORE_BAR`           | `#1A1A1A` | Score bar fill                                 |
| `PIPE_BODY`           | `#2E8B2E` | Pipe segment fill                              |
| `PIPE_CAP`            | `#1E6B1E` | Pipe cap fill (darker than body)               |
| `PIPE_OUTLINE`        | `#1A5A1A` | Pipe stroke outline                            |
| `TEXT_PRIMARY`        | `#F0F0F0` | Main labels, score values                      |
| `TEXT_MUTED`          | `#AAAAAA` | Secondary labels ("Score:", "Best:")           |
| `TEXT_GOLD`           | `#FFD700` | Score popup, high-score value, new-best badge  |
| `TEXT_RED`            | `#FF6666` | "GAME OVER" heading                            |
| `BUTTON_GREEN`        | `#2E6B1E` | Play / restart button fill                     |
| `BUTTON_GREEN_HOVER`  | `#3A8A28` | Play / restart button hover fill               |
| `BUTTON_GREEN_ACTIVE` | `#1E4A14` | Play / restart button active (pressed) fill    |
| `BUTTON_BLUE`         | `#2E4A6B` | High Scores button fill                        |
| `BUTTON_TEXT_GREEN`   | `#AAFFAA` | Green button label text                        |
| `BUTTON_TEXT_BLUE`    | `#AADDFF` | Blue button label text                         |
| `PANEL_BORDER`        | `#444466` | Game-over overlay border                       |
| `CLOUD_FILL`          | `#FFFFFF` | Cloud blob fill (used with per-cloud alpha)    |
| `DIFF_FLASH`          | `#FFFF00` | Difficulty increase flash overlay colour       |

### Usage Rules

- Always reference colours by token name in comments, not by hex, so the
  palette can be changed in one place.
- Define the palette as a `const` object at the top of `renderer.js`:

```js
// renderer.js — single source of truth for all colour values
const PALETTE = {
  SKY:                '#A8C8E8',
  SKY_STROKE:         '#8AACCF',
  PANEL_DARK:         '#1A1A2E',
  PANEL_GAME_OVER:    '#0D0D1A',
  SCORE_BAR:          '#1A1A1A',
  PIPE_BODY:          '#2E8B2E',
  PIPE_CAP:           '#1E6B1E',
  PIPE_OUTLINE:       '#1A5A1A',
  TEXT_PRIMARY:       '#F0F0F0',
  TEXT_MUTED:         '#AAAAAA',
  TEXT_GOLD:          '#FFD700',
  TEXT_RED:           '#FF6666',
  BUTTON_GREEN:       '#2E6B1E',
  BUTTON_GREEN_HOVER: '#3A8A28',
  BUTTON_GREEN_ACTIVE:'#1E4A14',
  BUTTON_BLUE:        '#2E4A6B',
  BUTTON_TEXT_GREEN:  '#AAFFAA',
  BUTTON_TEXT_BLUE:   '#AADDFF',
  PANEL_BORDER:       '#444466',
  CLOUD_FILL:         '#FFFFFF',
  DIFF_FLASH:         '#FFFF00',
};
```

---

## 2. Sketchy Background Texture

The background is not a flat fill — it has a hand-drawn sketch texture made of
short, slightly irregular strokes drawn over the sky base colour.

### Algorithm

```js
function drawBackground(ctx, seed) {
  // 1. Base sky fill
  ctx.fillStyle = PALETTE.SKY;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT - SCORE_BAR_HEIGHT);

  // 2. Sketch texture — short diagonal strokes using a seeded PRNG
  //    so the pattern is stable across frames (does not flicker)
  ctx.strokeStyle = PALETTE.SKY_STROKE;
  ctx.lineWidth   = 1;
  ctx.globalAlpha = 0.35;

  const rng = seededRng(seed);   // seed is constant per session (e.g. 42)
  const strokeCount = 120;

  for (let i = 0; i < strokeCount; i++) {
    const x  = rng() * LOGICAL_WIDTH;
    const y  = rng() * (LOGICAL_HEIGHT - SCORE_BAR_HEIGHT);
    const len = 8 + rng() * 18;                    // 8–26px stroke length
    const angle = -0.6 + rng() * 0.4;              // −0.6 to −0.2 rad (diagonal)

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  ctx.globalAlpha = 1.0;
}
```

### Seeded PRNG

The sketch strokes must be **identical every frame** — regenerating random positions
per frame causes visible flickering. Use a simple deterministic PRNG seeded once:

```js
// Mulberry32 — fast, good distribution, 32-bit seed
function seededRng(seed) {
  let s = seed;
  return function () {
    s |= 0;
    s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = t + Math.imul(t ^ (t >>> 7), 61 | t) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

Seed value: use `42` (or any fixed integer). The seed never changes during a session.

**Rule:** Never call `Math.random()` for background texture generation. The PRNG
above is the only acceptable source of randomness for stable visual elements.
`Math.random()` is fine for dynamic elements (cloud shapes, particle velocities)
that are expected to vary.

---

## 3. Pipe Visual Style

Pipes use three rectangles per segment plus a stroke outline for the sketchy feel.

```js
function drawPipeSegment(ctx, x, top, bottom, facingDown) {
  // Body
  ctx.fillStyle = PALETTE.PIPE_BODY;
  ctx.fillRect(x, top, PIPE_WIDTH, bottom - top);

  // Cap (wider, at the gap-facing end)
  const capX   = x - (PIPE_CAP_WIDTH - PIPE_WIDTH) / 2;
  const capY   = facingDown ? top : bottom - PIPE_CAP_HEIGHT;
  ctx.fillStyle = PALETTE.PIPE_CAP;
  ctx.fillRect(capX, capY, PIPE_CAP_WIDTH, PIPE_CAP_HEIGHT);

  // Sketchy outline — stroke only the body rect, cap picks up same stroke
  ctx.strokeStyle = PALETTE.PIPE_OUTLINE;
  ctx.lineWidth   = 2;
  ctx.strokeRect(x, top, PIPE_WIDTH, bottom - top);
  ctx.strokeRect(capX, capY, PIPE_CAP_WIDTH, PIPE_CAP_HEIGHT);

  // Interior highlight line (1px lighter stripe on left edge — retro depth cue)
  ctx.strokeStyle = '#4AAF4A';
  ctx.lineWidth   = 1;
  ctx.beginPath();
  ctx.moveTo(x + 4, top + 2);
  ctx.lineTo(x + 4, bottom - 2);
  ctx.stroke();
}
```

Call once for each pipe segment per `PipePair`:

```js
function drawPipe(ctx, pipe) {
  const groundY    = LOGICAL_HEIGHT - SCORE_BAR_HEIGHT;
  const topBottom  = pipe.gapY - pipe.gapSize / 2;
  const botTop     = pipe.gapY + pipe.gapSize / 2;

  drawPipeSegment(ctx, pipe.x, 0,      topBottom, true);   // top pipe, cap faces down
  drawPipeSegment(ctx, pipe.x, botTop, groundY,   false);  // bottom pipe, cap faces up
}
```

---

## 4. UI Overlay Composition

All UI panels are drawn directly on the canvas — no HTML elements.

### Rounded Rectangle Helper

Canvas 2D does not have a native `roundRect` in all target browsers.
Use this polyfill:

```js
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
```

### Start Screen Panel

```js
function drawStartOverlay(ctx, timestamp) {
  // Title panel
  ctx.fillStyle = hexAlpha(PALETTE.PANEL_DARK, 0.75);
  roundRect(ctx, 90, 90, 300, 60, 6);
  ctx.fill();

  ctx.font      = 'bold 28px "Courier New", Courier, monospace';
  ctx.fillStyle = PALETTE.TEXT_PRIMARY;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✦ FLAPPY KIRO ✦', LOGICAL_WIDTH / 2, 120);

  // Button panel
  ctx.fillStyle = hexAlpha(PALETTE.PANEL_DARK, 0.65);
  roundRect(ctx, 110, 350, 260, 100, 6);
  ctx.fill();

  drawButton(ctx, 150, 368, 180, 36, 'PLAY',        PALETTE.BUTTON_GREEN, PALETTE.BUTTON_TEXT_GREEN);
  drawButton(ctx, 150, 414, 180, 36, 'HIGH SCORES', PALETTE.BUTTON_BLUE,  PALETTE.BUTTON_TEXT_BLUE);

  // Pulsing hint text
  const alpha = 0.4 + 0.4 * Math.abs(Math.sin(timestamp / 600));
  ctx.globalAlpha = alpha;
  ctx.font        = '12px "Courier New", Courier, monospace';
  ctx.fillStyle   = '#CCCCCC';
  ctx.fillText('press SPACE or tap to begin', LOGICAL_WIDTH / 2, 570);
  ctx.globalAlpha = 1.0;
}
```

### Game Over Panel

```js
function drawGameOverOverlay(ctx, score, highScore, isNewBest, timestamp) {
  // Semi-transparent backdrop
  ctx.fillStyle = hexAlpha(PALETTE.PANEL_GAME_OVER, 0.82);
  roundRect(ctx, 80, 180, 320, 220, 8);
  ctx.fill();

  // Border
  ctx.strokeStyle = PALETTE.PANEL_BORDER;
  ctx.lineWidth   = 2;
  roundRect(ctx, 80, 180, 320, 220, 8);
  ctx.stroke();

  // Heading
  ctx.font      = 'bold 26px "Courier New", Courier, monospace';
  ctx.fillStyle = PALETTE.TEXT_RED;
  ctx.textAlign = 'center';
  ctx.fillText('GAME OVER', LOGICAL_WIDTH / 2, 222);

  // Divider
  ctx.strokeStyle = PALETTE.PANEL_BORDER;
  ctx.lineWidth   = 1;
  ctx.beginPath();
  ctx.moveTo(100, 240); ctx.lineTo(380, 240);
  ctx.stroke();

  // Score rows
  ctx.font      = '16px "Courier New", Courier, monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.TEXT_MUTED;
  ctx.fillText('Score', 110, 268);
  ctx.fillText('Best',  110, 294);

  ctx.textAlign = 'right';
  ctx.font      = 'bold 16px "Courier New", Courier, monospace';
  ctx.fillStyle = PALETTE.TEXT_PRIMARY;
  ctx.fillText(String(score),     370, 268);
  ctx.fillStyle = isNewBest ? PALETTE.TEXT_GOLD : PALETTE.TEXT_PRIMARY;
  ctx.fillText(String(highScore), 370, 294);

  // New best badge
  if (isNewBest) {
    ctx.font      = '14px "Courier New", Courier, monospace';
    ctx.fillStyle = PALETTE.TEXT_GOLD;
    ctx.textAlign = 'center';
    ctx.fillText('✦ New Best! ✦', LOGICAL_WIDTH / 2, 320);
  }

  // Restart button
  drawButton(ctx, 150, 350, 180, 36, 'PLAY AGAIN', PALETTE.BUTTON_GREEN, PALETTE.BUTTON_TEXT_GREEN);

  // Pulsing hint
  const alpha = 0.4 + 0.4 * Math.abs(Math.sin(timestamp / 600));
  ctx.globalAlpha = alpha;
  ctx.font        = '12px "Courier New", Courier, monospace';
  ctx.fillStyle   = '#CCCCCC';
  ctx.textAlign   = 'center';
  ctx.fillText('press SPACE or tap to retry', LOGICAL_WIDTH / 2, 570);
  ctx.globalAlpha = 1.0;
}
```

### Button Drawing

```js
function drawButton(ctx, x, y, w, h, label, fillColour, textColour, isHover) {
  // Fill
  ctx.fillStyle = isHover ? lightenHex(fillColour, 20) : fillColour;
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();

  // Border on hover
  if (isHover) {
    ctx.strokeStyle = textColour;
    ctx.lineWidth   = 1;
    roundRect(ctx, x, y, w, h, 4);
    ctx.stroke();
  }

  // Label
  ctx.font         = '16px "Courier New", Courier, monospace';
  ctx.fillStyle    = textColour;
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2);
}
```

### Utility: hex with alpha

The Canvas 2D API does not accept `#RRGGBBAA` reliably across browsers.
Convert to `rgba()` for alpha-blended fills:

```js
function hexAlpha(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
```

---

## 5. Screen-Space Feedback Effects

### Screen Shake

Documented in `canvas-and-collision.md` §3 for the mechanism. Visual tuning rules:

- Duration: `SCREEN_SHAKE_DURATION` (400 ms) from `game-config.json`
- Magnitude: `SCREEN_SHAKE_MAGNITUDE` (8 px) peak, decays linearly to 0
- Applied as `ctx.translate` before any draw call — affects the entire canvas
  including the Score_Bar (intentional jitter on collision)
- Do **not** ease the magnitude with a curve — linear decay looks correct for
  a collision impact; easing makes it feel like a bounce

### Difficulty Flash

A brief full-canvas colour overlay when a difficulty threshold is crossed:

```js
// renderer.js internal state
let _diffFlashLife = 0;
const DIFF_FLASH_DURATION = 200; // ms — not in config, purely visual

function triggerDifficultyFlash(rendererState) {
  rendererState._diffFlashLife = DIFF_FLASH_DURATION;
}

function drawDifficultyFlash(ctx, rendererState, dt) {
  if (rendererState._diffFlashLife <= 0) return;
  rendererState._diffFlashLife -= dt * 1000;
  const alpha = (rendererState._diffFlashLife / DIFF_FLASH_DURATION) * 0.15;
  ctx.fillStyle = hexAlpha(PALETTE.DIFF_FLASH, Math.max(0, alpha));
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT - SCORE_BAR_HEIGHT);
}
```

Maximum alpha is `0.15` — visible but not blinding. Draw this after pipes and
Kiro but before the Score_Bar so it does not tint the score text.

### Score Popup

Documented in `game-mechanics.md` §3 for the data management. Visual rules:

- Font: `bold 16px "Courier New", Courier, monospace`
- Colour: `PALETTE.TEXT_GOLD` (`#FFD700`)
- Floats **upward** 20 px over its lifetime as alpha decays from 1.0 → 0.0
- Drawn after particles, before the Score_Bar
- Multiple popups can coexist (rapid pipe-passing at high skill level)

### Slide-In Animation (Game Over Panel)

The game-over panel slides in from below on state entry:

```js
// In renderer state, set on GAME_OVER entry:
rendererState._overlayOffsetY = 30;   // starts 30px below final position

// Each frame during GAME_OVER, decay toward 0:
function updateOverlaySlide(rendererState, dt) {
  if (rendererState._overlayOffsetY > 0) {
    // Ease-out: move 80% of remaining distance per 16ms — frame-rate independent
    rendererState._overlayOffsetY *= Math.pow(0.2, dt);
    if (rendererState._overlayOffsetY < 0.5) rendererState._overlayOffsetY = 0;
  }
}

// Apply offset when drawing:
ctx.save();
ctx.translate(0, rendererState._overlayOffsetY);
drawGameOverOverlay(ctx, score, highScore, isNewBest, timestamp);
ctx.restore();
```

`Math.pow(0.2, dt)` gives a frame-rate-independent exponential ease-out:
at 60fps (dt ≈ 0.016) it moves ~2.6% per frame; at 30fps (dt ≈ 0.033) it
moves ~5% per frame — visually identical speed regardless of frame rate.

---

## 6. Typography Rules

Single font stack for all text — no mixing:

```
'Courier New', Courier, monospace
```

Set before every `fillText` call. Never rely on inherited context state.

| Use case              | Size  | Weight | Colour token       |
|-----------------------|-------|--------|--------------------|
| Game title            | 28px  | bold   | `TEXT_PRIMARY`     |
| Game over heading     | 26px  | bold   | `TEXT_RED`         |
| Score bar             | 18px  | bold   | `TEXT_PRIMARY`     |
| Button labels         | 16px  | normal | `BUTTON_TEXT_*`    |
| Score/best values     | 16px  | bold   | `TEXT_PRIMARY` / `TEXT_GOLD` |
| Score/best labels     | 16px  | normal | `TEXT_MUTED`       |
| Score popup (+1)      | 16px  | bold   | `TEXT_GOLD`        |
| New-best badge        | 14px  | normal | `TEXT_GOLD`        |
| Hint text             | 12px  | normal | `#CCCCCC`          |

`textAlign` and `textBaseline` must be set explicitly before every draw call.
Reset to `'left'` and `'alphabetic'` after any centred text block to avoid
leaking alignment into subsequent draws.

```js
// CORRECT — explicit before every text draw
ctx.textAlign    = 'center';
ctx.textBaseline = 'middle';
ctx.fillText('GAME OVER', cx, cy);

// CORRECT — reset after
ctx.textAlign    = 'left';
ctx.textBaseline = 'alphabetic';
```

---

## 7. Visual Anti-Patterns

| Anti-pattern | Problem | Correct approach |
|---|---|---|
| `Math.random()` in background texture | Texture flickers every frame | Use seeded PRNG with fixed seed |
| `#RRGGBBAA` 8-digit hex for alpha fills | Not supported in all target browsers | Use `hexAlpha()` → `rgba(r,g,b,a)` |
| Easing screen shake magnitude | Looks bouncy, not impactful | Linear decay from peak to zero |
| Drawing UI panels with HTML `<div>` | Breaks canvas-only architecture | All UI drawn via Canvas 2D API |
| Hardcoded colour literals in draw calls | Palette changes require hunting across files | Always use `PALETTE.*` tokens |
| Missing `ctx.textAlign` reset | Alignment leaks to next draw call | Reset to `'left'` after centred blocks |
| `ctx.globalAlpha` left non-1.0 | Tints all subsequent draw calls | Always restore to 1.0 after use |
| Easing overlay slide with `Math.easeOut` | Non-existent JS function | Use `Math.pow(factor, dt)` for frame-rate-independent ease |
