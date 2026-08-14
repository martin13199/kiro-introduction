---
inclusion: auto
---

# Canvas Drawing Optimisation — Flappy Kiro

Sixth steering file in the set. Companion to the five existing steering files.

Covers topics not addressed elsewhere: offscreen canvas caching for static
visuals, sprite atlas usage patterns, draw-call reduction techniques, and the
implementation detail of visual feedback effects (screen shake, difficulty flash,
score popup, particle trail) that bridge rendering and game mechanics.

Do not introduce techniques that contradict the patterns in `canvas-and-collision.md`
or `visual-design.md`. Where a topic is already documented there, this file
adds only the optimisation layer on top.

---

## 1. Offscreen Canvas Caching

Static or rarely-changing visuals should be pre-rendered to an offscreen canvas
once and then `drawImage`'d onto the main canvas each frame. This converts
expensive path/fill operations into a single texture blit.

### What to Cache

| Element | Cache? | Reason |
|---------|--------|--------|
| Background texture (sky + sketch strokes) | **Yes** | 120 strokes × 60fps = 7200 stroke ops/s saved |
| Score bar background | **Yes** | Solid rect — negligible, but free win |
| Individual cloud shapes | **Yes** | Blob ellipses are expensive; clouds rarely change shape |
| Pipes | **No** | Pipes are few (≤4), simple rects, and x-position changes every frame |
| Kiro sprite | **No** | Already a pre-decoded image; `drawImage` is already optimal |
| Particles | **No** | Each particle has unique alpha/position; no batching benefit |
| UI overlays (start/game-over panels) | **Optional** | Only if profiling shows them as hot |

### Background Cache

Pre-render once at init, reuse every frame:

```js
// In renderer.js — called once during createRenderer()
function buildBackgroundCache(width, height) {
  const oc  = document.createElement('canvas');
  oc.width  = width;
  oc.height = height;
  const octx = oc.getContext('2d');

  // Draw sky fill + sketch strokes onto offscreen canvas
  drawBackground(octx, 42);   // seeded — same result every call

  return oc;   // store on renderer state as _bgCache
}

// In render() — every frame
function drawCachedBackground(ctx, rendererState) {
  ctx.drawImage(rendererState._bgCache, 0, 0);
}
```

The offscreen canvas is created once. `drawImage(offscreenCanvas, 0, 0)` is a
GPU-accelerated texture copy — orders of magnitude faster than redrawing 120
strokes each frame.

**Rule:** If `drawBackground` logic changes (e.g. new texture detail), rebuild
the cache by calling `buildBackgroundCache` again. Never call `drawBackground`
on the main canvas context at runtime.

### Score Bar Cache

```js
function buildScoreBarCache(width, height) {
  const oc  = document.createElement('canvas');
  oc.width  = width;
  oc.height = height;
  const octx = oc.getContext('2d');
  octx.fillStyle = PALETTE.SCORE_BAR;
  octx.fillRect(0, 0, width, height);
  return oc;
}

// In render() — blit the bar background, then draw text on top
function drawScoreBar(ctx, rendererState, score, highScore) {
  const barY = LOGICAL_HEIGHT - SCORE_BAR_HEIGHT;
  ctx.drawImage(rendererState._scoreBarCache, 0, barY);

  ctx.font         = 'bold 18px "Courier New", Courier, monospace';
  ctx.fillStyle    = PALETTE.TEXT_PRIMARY;
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `Score: ${score} | High: ${highScore}`,
    LOGICAL_WIDTH / 2,
    barY + SCORE_BAR_HEIGHT / 2
  );
  ctx.textAlign    = 'left';
  ctx.textBaseline = 'alphabetic';
}
```

### Cloud Shape Cache

Each cloud's blob shape is fixed after spawn. Pre-render it to a small offscreen
canvas at spawn time; blit it at draw time with a single `drawImage`.

```js
function buildCloudCache(cloud) {
  // Compute bounding box of all blobs
  const maxRx = Math.max(...cloud.blobs.map(b => Math.abs(b.dx) + b.rx));
  const maxRy = Math.max(...cloud.blobs.map(b => Math.abs(b.dy) + b.ry));
  const w = (maxRx + 4) * 2;   // +4px padding each side
  const h = (maxRy + 4) * 2;

  const oc   = document.createElement('canvas');
  oc.width   = Math.ceil(w);
  oc.height  = Math.ceil(h);
  const octx = oc.getContext('2d');

  const cx = w / 2;
  const cy = h / 2;

  // Draw blobs centred in the offscreen canvas
  for (const blob of cloud.blobs) {
    octx.beginPath();
    octx.ellipse(cx + blob.dx, cy + blob.dy, blob.rx, blob.ry, 0, 0, Math.PI * 2);
    octx.fillStyle = `rgba(255,255,255,${cloud.alpha})`;
    octx.fill();
  }

  cloud._cache  = oc;
  cloud._cacheW = w;
  cloud._cacheH = h;
}

// In drawClouds() — blit instead of re-drawing ellipses
function drawCloud(ctx, cloud) {
  if (!cloud._cache) return;
  ctx.drawImage(cloud._cache, cloud.x - cloud._cacheW / 2, cloud.y - cloud._cacheH / 2);
}
```

Call `buildCloudCache(cloud)` immediately after `spawnCloud()` returns.
On respawn, rebuild: `buildCloudCache(cloud)` again (blobs change on respawn).

---

## 2. Sprite Atlas Usage

The ghosty sprite sheet (`assets/ghosty.png`) is a 192×32 horizontal strip of
six 32×32 frames. This is already an atlas — do not split it into individual files.

### Frame Extraction

```js
// Canonical frame extraction — matches ghosty-sprites.md spec
const FRAME_WIDTH  = 32;
const FRAME_HEIGHT = 32;

function drawSpriteFrame(ctx, sheet, frameIndex, destX, destY, destSize, rotation) {
  if (!sheet) return;   // null-guard — asset may have failed to load

  const sourceX = frameIndex * FRAME_WIDTH;

  ctx.save();
  ctx.translate(destX, destY);
  ctx.rotate(rotation * (Math.PI / 180));
  ctx.drawImage(
    sheet,
    sourceX, 0,          FRAME_WIDTH, FRAME_HEIGHT,   // source rect
    -destSize / 2, -destSize / 2, destSize, destSize  // dest rect (centred)
  );
  ctx.restore();
}
```

### Adding Future Atlas Frames

If the sprite sheet is extended (e.g. extra animation states added later),
update `ANIM_FRAMES` in `game-mechanics.md` §5 and adjust `sourceX` arithmetic.
No changes to `drawSpriteFrame` are needed — it is intentionally generic.

### Do Not

- Split the sprite sheet into individual PNG files per frame — HTTP overhead and
  cache fragmentation outweigh the convenience.
- Create a new `Image` object per frame draw — load once, reuse the single
  `HTMLImageElement` reference across all frames.
- Draw the sprite at its source resolution (32×32) — always scale to
  `KIRO_SPRITE_SIZE` (40px) for consistent game-world sizing.

---

## 3. Draw-Call Reduction

### Batch Same-Style Fills

Group `fillRect` calls that share the same `fillStyle` to avoid context state
changes between calls:

```js
// CORRECT — set style once, draw all same-colour rects
ctx.fillStyle = PALETTE.PIPE_BODY;
for (const pipe of pipes) {
  const topBottom = pipe.gapY - pipe.gapSize / 2;
  const botTop    = pipe.gapY + pipe.gapSize / 2;
  ctx.fillRect(pipe.x, 0, PIPE_WIDTH, topBottom);
  ctx.fillRect(pipe.x, botTop, PIPE_WIDTH, groundY - botTop);
}

// Then draw all caps in one pass
ctx.fillStyle = PALETTE.PIPE_CAP;
for (const pipe of pipes) {
  // ... cap rects ...
}

// WRONG — style change per pipe
for (const pipe of pipes) {
  ctx.fillStyle = PALETTE.PIPE_BODY;   // context state write per pipe
  ctx.fillRect(...);
  ctx.fillStyle = PALETTE.PIPE_CAP;    // another state write
  ctx.fillRect(...);
}
```

In practice there are ≤4 pipes — the gain is small but the pattern is correct.

### Avoid Redundant State Writes

Cache the last-set context state to skip redundant assignments:

```js
// renderer.js internal
let _lastFillStyle = null;

function setFill(ctx, colour) {
  if (colour !== _lastFillStyle) {
    ctx.fillStyle  = colour;
    _lastFillStyle = colour;
  }
}
```

Reset `_lastFillStyle = null` at the start of each frame (after `clearRect`) so
stale cache values don't bleed across frames where the canvas was partially redrawn.

### Particle Draw Batching

Draw all particles in a single path rather than one `arc`/`fill` per particle:

```js
function drawParticles(ctx, particles) {
  // Group by colour bucket to minimise fillStyle changes
  // Particles use hsl(200–260) — close enough to batch all together
  ctx.fillStyle = 'rgba(180, 210, 255, 1)';   // approximate mid-range colour

  for (const p of particles) {
    if (p.life <= 0) continue;
    const alpha = p.life / p.maxLife;
    // Per-particle alpha requires individual fillStyle — use globalAlpha instead
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 1.0;   // always restore
}
```

**Tradeoff:** Using `globalAlpha` per particle requires a state write per particle
but avoids string construction (`hsl(...)` → `hsla(...)` replace) per particle.
For a pool of ≤100 particles at 60fps, both approaches are fine — choose
`globalAlpha` for simplicity.

---

## 4. Visual Feedback Effect Implementation Details

These are the implementation specifics not already covered in `visual-design.md`
or `game-mechanics.md`. They cover the data structures and update/draw pairing
that must live in `renderer.js`.

### Renderer Internal State Shape

All transient visual effect state lives on the object returned by `createRenderer`:

```js
export function createRenderer(canvas) {
  return {
    canvas,
    ctx:             canvas.getContext('2d'),

    // Offscreen caches (built at init)
    _bgCache:        null,   // set by buildBackgroundCache()
    _scoreBarCache:  null,   // set by buildScoreBarCache()

    // Screen shake
    _shakeEndTime:   0,      // performance.now() + SCREEN_SHAKE_DURATION

    // Difficulty flash
    _diffFlashLife:  0,      // ms remaining

    // Score popups (array of active popups)
    _popups:         [],

    // Game-over panel slide-in
    _overlayOffsetY: 0,
  };
}
```

### Screen Shake — Renderer Integration

```js
// Called from game.js on GAME_OVER entry
export function startScreenShake(r, nowMs) {
  r._shakeEndTime = nowMs + SCREEN_SHAKE_DURATION;
}

// Called at start of render() — wraps entire draw pass
function applyShake(r, ctx, nowMs) {
  if (nowMs >= r._shakeEndTime) return;
  const progress  = (r._shakeEndTime - nowMs) / SCREEN_SHAKE_DURATION; // 1→0
  const magnitude = SCREEN_SHAKE_MAGNITUDE * progress;                 // linear decay
  ctx.translate(
    (Math.random() * 2 - 1) * magnitude,
    (Math.random() * 2 - 1) * magnitude
  );
}

// In render():
export function render(r, renderState) {
  const { ctx } = r;
  const nowMs = renderState.timestamp;

  ctx.save();
  applyShake(r, ctx, nowMs);     // translate BEFORE all drawing
  // ... all draw calls ...
  ctx.restore();                 // removes shake translate
}
```

### Difficulty Flash — Renderer Integration

```js
// Called from game.js when applyDifficulty() returns true
export function triggerDifficultyFlash(r) {
  r._diffFlashLife = 200;   // 200ms — hardcoded, purely visual, not in config
}

// Called in render() after pipes/Kiro, before score bar
function drawDifficultyFlash(r, ctx, dt) {
  if (r._diffFlashLife <= 0) return;
  r._diffFlashLife -= dt * 1000;
  const t     = Math.max(0, r._diffFlashLife / 200);
  const alpha = t * 0.15;   // peak 0.15, decays to 0
  ctx.fillStyle = `rgba(255,255,0,${alpha})`;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT - SCORE_BAR_HEIGHT);
}
```

### Score Popup — Renderer Integration

```js
// Called from game.js in the onScore callback
export function addScorePopup(r, x, y) {
  r._popups.push({
    x,
    y,
    life:    SCORE_POPUP_DURATION,
    maxLife: SCORE_POPUP_DURATION,
  });
  // No pool — popups are infrequent (≤1/second at max difficulty)
  // A simple push/splice is acceptable here
}

// Called in render() — update + draw in one pass
function renderPopups(r, ctx, dt) {
  const dtMs = dt * 1000;

  for (let i = r._popups.length - 1; i >= 0; i--) {
    const p = r._popups[i];
    p.life -= dtMs;

    if (p.life <= 0) {
      // Swap-and-pop removal
      r._popups[i] = r._popups[r._popups.length - 1];
      r._popups.pop();
      continue;
    }

    const alpha   = p.life / p.maxLife;
    const offsetY = (1 - alpha) * 20;   // floats 20px upward as it fades

    ctx.globalAlpha  = alpha;
    ctx.font         = 'bold 16px "Courier New", Courier, monospace';
    ctx.fillStyle    = PALETTE.TEXT_GOLD;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('+1', p.x, p.y - offsetY);
  }

  ctx.globalAlpha  = 1.0;
  ctx.textAlign    = 'left';
  ctx.textBaseline = 'alphabetic';
}
```

### Game-Over Overlay Slide — Renderer Integration

```js
// Called from game.js on GAME_OVER entry (before first render frame)
export function startOverlaySlide(r) {
  r._overlayOffsetY = 30;
}

// Called in render() during GAME_OVER state
function updateAndDrawOverlay(r, ctx, renderState, dt) {
  // Decay offset — frame-rate-independent exponential ease-out
  if (r._overlayOffsetY > 0.5) {
    r._overlayOffsetY *= Math.pow(0.2, dt);
  } else {
    r._overlayOffsetY = 0;
  }

  ctx.save();
  ctx.translate(0, r._overlayOffsetY);
  drawGameOverOverlay(
    ctx,
    renderState.score,
    renderState.highScore,
    renderState.score === renderState.highScore && renderState.score > 0,
    renderState.timestamp
  );
  ctx.restore();
}
```

---

## 5. Render Function Structure

The complete `render()` function, showing the correct sequence of all draw calls
and effect integrations:

```js
export function render(r, renderState, dt) {
  const { ctx } = r;
  const { gameState, kiro, pipes, particles, clouds,
          score, highScore, assets, timestamp } = renderState;

  // ── Screen shake wraps everything ──────────────────────────────────
  ctx.save();
  applyShake(r, ctx, timestamp);

  // 1. Background (cached)
  drawCachedBackground(ctx, r);

  // 2–3. Clouds (background then foreground)
  for (const c of clouds.background) drawCloud(ctx, c);
  for (const c of clouds.foreground) drawCloud(ctx, c);

  // 4. Pipes (batched by style)
  drawAllPipes(ctx, pipes);

  // 5. Kiro sprite
  const frameIndex = ANIM_FRAMES[renderState.animState.state]
                       .frames[renderState.animState.frameIndex];
  drawSpriteFrame(ctx, assets.kiroSprite, frameIndex,
                  kiro.x, kiro.y, KIRO_SPRITE_SIZE, kiro.rotation);

  // 6. Particles
  drawParticles(ctx, particles);

  // 6.5 Difficulty flash (after game elements, before UI)
  drawDifficultyFlash(r, ctx, dt);

  // 7. Score bar
  drawScoreBar(ctx, r, score, highScore);

  // 8. Score popups (above score bar)
  renderPopups(r, ctx, dt);

  // 8.5 State overlays
  if (gameState === GameState.START) {
    drawStartOverlay(ctx, timestamp);
  } else if (gameState === GameState.GAME_OVER) {
    updateAndDrawOverlay(r, ctx, renderState, dt);
  }

  ctx.restore();   // removes screen shake translate
}
```

---

## 6. Optimisation Anti-Patterns

| Anti-pattern | Cost | Correct approach |
|---|---|---|
| Redrawing background texture from scratch every frame | ~7200 `stroke()` calls/s | Pre-render to offscreen canvas once at init |
| Creating a new offscreen canvas per cloud per frame | GC pressure, canvas creation overhead | Build cloud cache at spawn, reuse until respawn |
| `ctx.fillStyle = colour` inside inner loop when colour is constant | State write per iteration | Set style once before the loop |
| String concatenation for `rgba()` inside particle draw loop | String alloc per particle per frame | Use `ctx.globalAlpha` + fixed `fillStyle` |
| Splitting sprite sheet into individual files | Multiple HTTP requests, cache misses | Keep as single atlas, use `sourceX = frame * 32` |
| `new Image()` per frame to load sprite | Image decode per frame | Load once in `assets.js`, pass reference |
| `document.createElement('canvas')` per cloud per frame | DOM creation overhead | Create at spawn, cache as `cloud._cache` |
| `ctx.save()` / `ctx.restore()` around every individual `fillRect` | Matrix stack push/pop overhead | Use save/restore only around transforms (translate, rotate) |
