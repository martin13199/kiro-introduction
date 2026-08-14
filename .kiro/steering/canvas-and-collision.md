---
inclusion: auto
---

# Canvas API, Animation & Collision Patterns — Flappy Kiro

Companion to `coding-standards.md`. Covers low-level Canvas 2D API usage,
requestAnimationFrame loop design, and the collision detection algorithms
required by the design spec. Follow these patterns exactly when generating
or modifying rendering, game loop, or collision code.

---

## 1. Canvas Setup and Scaling

### Initialisation (once, on page load)

```js
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Fixed logical resolution — all game logic uses these coordinates
canvas.width  = LOGICAL_WIDTH;   // 480
canvas.height = LOGICAL_HEIGHT;  // 640

// Disable anti-aliasing for pixel-art sprites — set ONCE, not per frame
ctx.imageSmoothingEnabled = false;

// Initial scale to fit viewport
resizeCanvas();
window.addEventListener('resize', resizeCanvas);
```

### Viewport Scaling (CSS only — never change canvas.width/height at runtime)

```js
function resizeCanvas() {
  // Cache this — do NOT call getBoundingClientRect() inside the render loop
  const scale = Math.min(
    window.innerWidth  / LOGICAL_WIDTH,
    window.innerHeight / LOGICAL_HEIGHT
  );
  canvas.style.width  = `${LOGICAL_WIDTH  * scale}px`;
  canvas.style.height = `${LOGICAL_HEIGHT * scale}px`;
}
```

CSS to centre the canvas:

```css
body {
  display: flex;
  justify-content: center;
  align-items: center;
  height: 100vh;
  margin: 0;
  background: #000;
  overflow: hidden;
}
canvas {
  display: block;
  image-rendering: pixelated;       /* Chrome / Edge */
  image-rendering: crisp-edges;     /* Firefox */
}
```

**Rules:**
- `canvas.width` and `canvas.height` are set once at init. Changing them clears the canvas and resets all context state including `imageSmoothingEnabled`.
- All mouse/touch coordinates from browser events must be transformed to logical space before any hit-testing (see Section 5).

---

## 2. requestAnimationFrame Loop

### Canonical Loop Structure

```js
let lastTimestamp = 0;
let rafId = null;

function gameLoop(timestamp) {
  // 1. Compute capped delta-time in SECONDS
  const rawDt = (timestamp - lastTimestamp) / 1000;
  const dt = Math.min(rawDt, MAX_DELTA_TIME / 1000);
  lastTimestamp = timestamp;

  // 2. Update phase (state-gated — only game.js decides what runs)
  update(dt);

  // 3. Render phase (runs every frame regardless of game state)
  render(timestamp);  // pass timestamp for time-based animations (pulse, shake)

  // 4. Schedule next frame
  rafId = requestAnimationFrame(gameLoop);
}

// Start
function startLoop() {
  lastTimestamp = performance.now();
  rafId = requestAnimationFrame(gameLoop);
}

// Stop (e.g. for testing or cleanup)
function stopLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}
```

### First-Frame Guard

On the very first frame `lastTimestamp` is 0, producing a large `rawDt`.
The `MAX_DELTA_TIME` cap handles this — no special case needed.

### Tab Visibility / Focus Recovery

When the tab is hidden, `requestAnimationFrame` stops firing. On resume,
`timestamp - lastTimestamp` can be several seconds. The cap prevents
physics tunnelling:

```js
// MAX_DELTA_TIME = 100ms — so at most 0.1s of physics per frame on resume
const dt = Math.min(rawDt, MAX_DELTA_TIME / 1000);
```

Do not use the `visibilitychange` event to pause/resume — the delta-time cap
is sufficient and simpler.

### Timestamp Usage for Non-Physics Animations

Pass `timestamp` (ms since page load) directly to the renderer for effects
that need wall-clock time, not accumulated game time:

```js
// Hint text pulse — uses real time, not game dt
function drawHintText(ctx, timestamp) {
  const alpha = 0.4 + 0.4 * Math.abs(Math.sin(timestamp / 600));
  ctx.globalAlpha = alpha;
  ctx.fillText('press SPACE or tap', cx, cy);
  ctx.globalAlpha = 1.0;  // always restore
}
```

---

## 3. Rendering Pipeline

### Frame Clear

Clear only the play area (above the score bar) each frame, not the full canvas,
unless an overlay covers the whole canvas:

```js
function clearFrame(ctx) {
  ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT - SCORE_BAR_HEIGHT);
}
```

### Drawing Sprites with Rotation

Always use `save`/`translate`/`rotate`/`restore`. The pivot is the sprite centre.

```js
function drawKiro(ctx, kiro, sprite) {
  const hw = KIRO_SPRITE_SIZE / 2;
  const hh = KIRO_SPRITE_SIZE / 2;

  ctx.save();
  ctx.translate(kiro.x, kiro.y);                    // move origin to sprite centre
  ctx.rotate(kiro.rotation * (Math.PI / 180));       // rotation in radians
  ctx.drawImage(sprite, -hw, -hh, KIRO_SPRITE_SIZE, KIRO_SPRITE_SIZE);
  ctx.restore();
}
```

### Drawing Semi-Transparent Shapes

Prefer `rgba()` / `hsla()` in `fillStyle` over `globalAlpha` to avoid scope issues:

```js
// Cloud blob — semi-transparent fill
function drawCloud(ctx, cloud) {
  ctx.save();
  for (const blob of cloud.blobs) {
    ctx.beginPath();
    ctx.ellipse(
      cloud.x + blob.dx, cloud.y + blob.dy,
      blob.rx, blob.ry,
      0, 0, Math.PI * 2
    );
    ctx.fillStyle = `rgba(255, 255, 255, ${cloud.alpha})`;
    ctx.fill();
  }
  ctx.restore();
}
```

### Drawing Pipes

```js
function drawPipe(ctx, pipe) {
  const { x, gapY, gapSize } = pipe;
  const groundY = LOGICAL_HEIGHT - SCORE_BAR_HEIGHT;
  const topPipeBottom  = gapY - gapSize / 2;
  const botPipeTop     = gapY + gapSize / 2;

  // Top pipe body
  ctx.fillStyle = '#2E8B2E';
  ctx.fillRect(x, 0, PIPE_WIDTH, topPipeBottom);

  // Top pipe cap (wider, darker, at the gap-facing end)
  ctx.fillStyle = '#1E6B1E';
  const capX = x - (PIPE_CAP_WIDTH - PIPE_WIDTH) / 2;
  ctx.fillRect(capX, topPipeBottom - PIPE_CAP_HEIGHT, PIPE_CAP_WIDTH, PIPE_CAP_HEIGHT);

  // Bottom pipe body
  ctx.fillStyle = '#2E8B2E';
  ctx.fillRect(x, botPipeTop, PIPE_WIDTH, groundY - botPipeTop);

  // Bottom pipe cap
  ctx.fillStyle = '#1E6B1E';
  ctx.fillRect(capX, botPipeTop, PIPE_CAP_WIDTH, PIPE_CAP_HEIGHT);

  // Sketchy outline strokes (2px darker lines on left/right edges)
  ctx.strokeStyle = '#1A5A1A';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, 0, PIPE_WIDTH, topPipeBottom);
  ctx.strokeRect(x, botPipeTop, PIPE_WIDTH, groundY - botPipeTop);
}
```

### Screen Shake

Apply shake as a canvas `translate` wrapping the entire draw pass.
Magnitude decays linearly over `SCREEN_SHAKE_DURATION`:

```js
// In renderer state
let shakeEndTime = 0;

function startScreenShake(timestamp) {
  shakeEndTime = timestamp + SCREEN_SHAKE_DURATION;
}

function applyScreenShake(ctx, timestamp) {
  if (timestamp >= shakeEndTime) return false;
  const progress = (shakeEndTime - timestamp) / SCREEN_SHAKE_DURATION;  // 1→0
  const magnitude = SCREEN_SHAKE_MAGNITUDE * progress;
  const dx = (Math.random() * 2 - 1) * magnitude;
  const dy = (Math.random() * 2 - 1) * magnitude;
  ctx.translate(dx, dy);
  return true;
}

// In render():
function render(ctx, state, timestamp) {
  ctx.save();
  applyScreenShake(ctx, timestamp);  // translate before drawing anything
  clearFrame(ctx);
  drawBackground(ctx);
  drawClouds(ctx, state.clouds);
  drawPipes(ctx, state.pipes);
  drawKiro(ctx, state.kiro, state.sprite);
  drawParticles(ctx, state.particles);
  drawScoreBar(ctx, state.score, state.highScore);
  drawOverlay(ctx, state.gameState, state.score, state.highScore, timestamp);
  ctx.restore();  // removes shake translate
}
```

---

## 4. Collision Detection Algorithms

### 4.1 Circle vs Rectangle (Kiro vs Pipe)

This is the canonical implementation. Do not deviate from this exact algorithm.

```js
/**
 * Tests whether a circle overlaps an axis-aligned rectangle.
 * Uses strict less-than (<) so a circle touching the edge is NOT a collision —
 * this gives a slightly forgiving feel consistent with the genre.
 *
 * @param {number} cx     Circle centre x
 * @param {number} cy     Circle centre y
 * @param {number} r      Circle radius (KIRO_HITBOX_RADIUS)
 * @param {number} left   Rect left edge
 * @param {number} top    Rect top edge
 * @param {number} right  Rect right edge
 * @param {number} bottom Rect bottom edge
 * @returns {boolean}
 */
export function circleVsRect(cx, cy, r, left, top, right, bottom) {
  // Find the closest point on the rectangle to the circle centre
  const closestX = cx < left ? left : cx > right  ? right  : cx;
  const closestY = cy < top  ? top  : cy > bottom ? bottom : cy;

  // Squared distance avoids a sqrt — compare against r² directly
  const dx = cx - closestX;
  const dy = cy - closestY;
  return (dx * dx + dy * dy) < (r * r);
}
```

**Why squared distance:** `Math.sqrt` is expensive; comparing `dx²+dy²` against `r²` is equivalent and avoids it entirely.

**Why strict `<`:** A circle whose centre is exactly `r` pixels from the rect edge returns `false`. This 1px grace on the exact boundary feels fairer in fast gameplay.

### 4.2 Pipe Segment AABB Construction

Derive the two AABBs from a `PipePair` object before calling `circleVsRect`:

```js
/**
 * Returns true if Kiro's circle hitbox overlaps either pipe segment.
 */
export function checkPipeCollision(kiro, pipes) {
  const { x: cx, y: cy } = kiro;
  const r = KIRO_HITBOX_RADIUS;
  const groundY = LOGICAL_HEIGHT - SCORE_BAR_HEIGHT;

  for (const pipe of pipes) {
    const pipeRight = pipe.x + PIPE_WIDTH;

    // Top pipe AABB: from canvas top to gap top edge
    const topBottom = pipe.gapY - pipe.gapSize / 2;
    if (circleVsRect(cx, cy, r, pipe.x, 0, pipeRight, topBottom)) return true;

    // Bottom pipe AABB: from gap bottom edge to ground
    const botTop = pipe.gapY + pipe.gapSize / 2;
    if (circleVsRect(cx, cy, r, pipe.x, botTop, pipeRight, groundY)) return true;
  }
  return false;
}
```

**Optimisation — broad-phase skip:** Only test pipes that are horizontally near Kiro.
Because pipe width is ~52px and KIRO_HITBOX_RADIUS is 12px, skip any pipe whose
right edge is more than `PIPE_WIDTH + r` pixels behind Kiro, or whose left edge is
more than `r` pixels ahead of Kiro:

```js
// Broad-phase horizontal cull (avoids ellipse math for off-screen pipes)
const cullLeft  = cx - r;
const cullRight = cx + r;
for (const pipe of pipes) {
  if (pipe.x > cullRight) continue;           // pipe is fully ahead — not yet reachable
  if (pipe.x + PIPE_WIDTH < cullLeft) continue; // pipe is fully behind Kiro
  // ... narrow-phase circle-vs-rect tests
}
```

### 4.3 Boundary Collision (Ceiling and Ground)

Pure arithmetic — no geometry function needed:

```js
/**
 * Returns true if Kiro's circle has breached the ceiling or ground boundary.
 */
export function checkBoundaryCollision(kiro) {
  const r = KIRO_HITBOX_RADIUS;
  const groundY = LOGICAL_HEIGHT - SCORE_BAR_HEIGHT;

  // Ceiling: top of circle above y=0
  if (kiro.y - r < 0) return true;

  // Ground: bottom of circle below top of Score_Bar
  if (kiro.y + r > groundY) return true;

  return false;
}
```

### 4.4 Scoring Detection (Point-in-Zone)

Score increments when Kiro's centre crosses the pipe midline. Use a `scored` flag
to ensure it fires exactly once per pipe regardless of frame rate:

```js
export function checkScoring(pipes, kiroX, onScore) {
  for (const pipe of pipes) {
    if (!pipe.scored && kiroX > pipe.x + PIPE_WIDTH / 2) {
      pipe.scored = true;
      onScore();  // callback to Score_Manager.incrementScore()
    }
  }
}
```

**Do not use a distance check here** — the midline cross is reliable and frame-rate
independent. A distance check could fire multiple times if Kiro is moving slowly.

### 4.5 Button Hit-Testing (Canvas UI)

Buttons are drawn on canvas (not HTML elements). Test mouse/touch against logical
button rectangles after transforming to logical coordinates:

```js
/**
 * Returns true if the logical point (lx, ly) is inside the button rect.
 */
function pointInRect(lx, ly, rect) {
  return lx >= rect.x &&
         lx <= rect.x + rect.w &&
         ly >= rect.y &&
         ly <= rect.y + rect.h;
}

// Transform browser event coords to logical canvas space first:
function toLogical(event, canvas) {
  const rect = canvas.getBoundingClientRect();  // cached on resize, not here
  return {
    x: (event.clientX - rect.left)  * (LOGICAL_WIDTH  / rect.width),
    y: (event.clientY - rect.top)   * (LOGICAL_HEIGHT / rect.height),
  };
}
```

---

## 5. Input Coordinate Transformation

All pointer events (mouse, touch) arrive in CSS pixel space. Convert to logical
canvas coordinates before any hit-testing or game logic:

```js
// Cache on resize — do NOT call getBoundingClientRect on every event
let cachedCanvasRect = canvas.getBoundingClientRect();
window.addEventListener('resize', () => {
  resizeCanvas();
  cachedCanvasRect = canvas.getBoundingClientRect();
});

function getLogicalPointer(event) {
  const clientX = event.touches ? event.touches[0].clientX : event.clientX;
  const clientY = event.touches ? event.touches[0].clientY : event.clientY;
  return {
    x: (clientX - cachedCanvasRect.left) * (LOGICAL_WIDTH  / cachedCanvasRect.width),
    y: (clientY - cachedCanvasRect.top)  * (LOGICAL_HEIGHT / cachedCanvasRect.height),
  };
}
```

---

## 6. Particle System — Pool Pattern

Pre-allocate a fixed array of particle objects. Reuse dead slots to avoid GC pressure.

```js
export function createParticleSystem(poolSize) {
  const pool = Array.from({ length: poolSize }, () => ({
    x: 0, y: 0, vx: 0, vy: 0,
    life: 0, maxLife: 0,
    size: 0, color: '#fff',
  }));
  return { pool };
}

export function spawnParticle(system, kiro) {
  // Find first dead slot — O(n) but pool is small (< 100)
  const slot = system.pool.find(p => p.life <= 0);
  if (!slot) return;  // pool exhausted — silently skip, never throw

  slot.x      = kiro.x + (Math.random() - 0.5) * 8;
  slot.y      = kiro.y + (Math.random() - 0.5) * 8;
  slot.vx     = -PARTICLE_SPEED + (Math.random() - 0.5) * 40;
  slot.vy     = kiro.vy * 0.3 + (Math.random() - 0.5) * 40;
  slot.life   = PARTICLE_LIFETIME;
  slot.maxLife= PARTICLE_LIFETIME;
  slot.size   = 2 + Math.random() * 3;
  slot.color  = `hsl(${200 + Math.random() * 60 | 0}, 80%, 80%)`;
}

export function updateParticles(system, dt) {
  const dtMs = dt * 1000;
  for (const p of system.pool) {
    if (p.life <= 0) continue;
    p.life -= dtMs;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

export function drawParticles(ctx, system) {
  for (const p of system.pool) {
    if (p.life <= 0) continue;
    const alpha = p.life / p.maxLife;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fillStyle = p.color.replace(')', `, ${alpha})`).replace('hsl', 'hsla');
    ctx.fill();
  }
}
```

**Key rules:**
- Pool size is fixed at init — never push to the pool array.
- `find` for a dead slot is acceptable; the pool is < 100 entries.
- `color` is stored as `hsl(...)` so alpha can be injected at draw time without object allocation.

---

## 7. Common Canvas Pitfalls to Avoid

| Pitfall | Problem | Correct Pattern |
|---------|---------|-----------------|
| Calling `canvas.width = x` in render loop | Resets all context state and clears canvas | Set dimensions once at init only |
| `ctx.globalAlpha` without restore | Leaks alpha to subsequent draw calls | Use `rgba()`/`hsla()` in `fillStyle` instead |
| Missing `ctx.beginPath()` before shapes | Previous path bleeds into new shape | Always call `beginPath()` before `arc`, `rect` (not needed for `fillRect`) |
| `getBoundingClientRect()` in event handler | Layout thrash on every pointer move | Cache on `resize`, read cache in handlers |
| `imageSmoothingEnabled = false` per frame | Unnecessary state write every frame | Set once at canvas init |
| `Math.sqrt` in collision loop | Expensive — called 60× per pipe per frame | Use squared-distance comparison (`dx²+dy² < r²`) |
| `splice` to remove pipes | O(n) shift on every removal | Swap-and-pop (`pipes[i] = pipes[pipes.length-1]; pipes.pop()`) |
| `new Array()` or `[]` in game loop | GC pressure causes frame stutters | Pre-allocate pools; mutate in place |
