# Design Document — Flappy Kiro

## Overview

Flappy Kiro is a browser-based retro endless scroller built entirely with vanilla HTML5, CSS, and JavaScript. There are no build tools, no frameworks, and no server-side dependencies — the game ships as a handful of files opened directly in a browser or served from any static host.

The player controls Kiro, a white ghost character, by tapping/clicking/pressing space to flap upward through gaps in scrolling vertical pipes. The game uses a fixed logical resolution of 480×640 pixels scaled to fit the viewport, delta-time physics for frame-rate independence, and progressive difficulty driven by score thresholds.

This document covers the full technical design: module architecture, data models, the game loop, the physics and collision subsystems, rendering pipeline, audio, and the correctness properties that guide property-based testing.

---

## Architecture

### Technology Constraints

- HTML5 Canvas as the sole rendering surface
- ES6 modules via `<script type="module">` — no bundler
- No external JavaScript dependencies
- All assets are static files in `assets/`

### File Structure

```
/
├── index.html                  # Canvas element + module entry point
├── config.json                 # All numerical tuning constants (single source of truth)
├── assets/
│   ├── ghosty.png              # Kiro sprite
│   ├── jump.wav                # Flap / score sound
│   └── game_over.wav           # Collision sound
└── js/
    ├── config.js               # Loads config.json, validates, re-exports named constants
    ├── assets.js               # Asset_Loader: preloads images and audio
    ├── game.js                 # Top-level orchestrator, rAF loop, State_Machine
    ├── physics.js              # Physics_Engine: gravity, flap, delta-time integration
    ├── input.js                # Input_Handler: keyboard, mouse, touch → game actions
    ├── obstacles.js            # Obstacle_Manager: pipe spawning, scrolling, difficulty
    ├── collision.js            # Collision_Detector: circle-vs-rect, boundary checks
    ├── score.js                # Score_Manager: scoring, localStorage persistence
    ├── audio.js                # Audio_Manager: HTMLAudioElement, clone-for-overlap
    ├── particles.js            # Particle_System: pool-based emitter, lifetime/fade
    ├── clouds.js               # Cloud_System: two parallax layers, wrap-around
    └── renderer.js             # Renderer: all canvas drawing, screen shake, popups, flash
```

### Module Dependency Graph

```mermaid
graph TD
    index.html --> game.js
    game.js --> config.js
    game.js --> assets.js
    game.js --> physics.js
    game.js --> input.js
    game.js --> obstacles.js
    game.js --> collision.js
    game.js --> score.js
    game.js --> audio.js
    game.js --> particles.js
    game.js --> clouds.js
    game.js --> renderer.js
    config.js --> config.json
```

`game.js` is the single orchestrator. Every other module is a pure-logic subsystem that receives its inputs as arguments and returns or mutates its own state objects. No module imports from another module except `config.js` — all cross-subsystem communication flows through `game.js`.

### State Machine

```mermaid
stateDiagram-v2
    [*] --> start
    start --> playing : Flap_Action
    playing --> game_over : Collision detected
    game_over --> start : Flap_Action (triggers full reset)
```

Only these three transitions are permitted. The State_Machine is implemented as a plain string enum in `game.js` with explicit transition guards.

---

## Components and Interfaces

### `config.js` — Asset_Loader-adjacent configuration

```js
// Exported interface
export const GRAVITY, FLAP_VELOCITY, TERMINAL_VELOCITY,
             PIPE_SPEED, PIPE_SPEED_INCREMENT, MAX_PIPE_SPEED,
             PIPE_SPACING, GAP_SIZE, MIN_GAP_SIZE, GAP_SIZE_DECREMENT,
             DIFFICULTY_THRESHOLDS,
             CLOUD_SPEED_BACKGROUND, CLOUD_SPEED_FOREGROUND,
             MAX_DELTA_TIME,
             LOGICAL_WIDTH, LOGICAL_HEIGHT, SCORE_BAR_HEIGHT,
             KIRO_SPRITE_SIZE, KIRO_HITBOX_RADIUS,
             PIPE_WIDTH, PIPE_CAP_WIDTH, PIPE_CAP_HEIGHT,
             SCREEN_SHAKE_DURATION, SCREEN_SHAKE_MAGNITUDE,
             SCORE_POPUP_DURATION,
             PARTICLE_LIFETIME, PARTICLES_PER_FRAME, PARTICLE_SPEED,
             CLOUD_COUNT_BACKGROUND, CLOUD_COUNT_FOREGROUND
```

On load, `config.js` fetches `config.json` using the Fetch API. If the response is not OK or JSON parsing fails, it throws and the `Asset_Loader` catches the error, logs it, and halts initialisation.

### `assets.js` — Asset_Loader

```js
// Public interface
export async function loadAssets(): Promise<{ kiroSprite: HTMLImageElement, jumpSound: HTMLAudioElement, gameOverSound: HTMLAudioElement }>
```

Uses `Promise.allSettled` so that a single failed asset does not crash the loader. Fulfilled assets are returned; rejected assets are logged to `console.error` and replaced with `null`. All downstream consumers must null-check before using an asset.

### `physics.js` — Physics_Engine

```js
// Public interface
export function createKiroState(x, y): KiroState
export function applyGravity(kiro: KiroState, dt: number): void      // mutates kiro.vy
export function applyFlap(kiro: KiroState): void                      // sets kiro.vy = FLAP_VELOCITY
export function integratePosition(kiro: KiroState, dt: number): void  // mutates kiro.y
export function updateRotation(kiro: KiroState): void                 // mutates kiro.rotation
export function resetKiro(kiro: KiroState): void                      // resets to initial spawn position
```

All functions are pure mutations on the `KiroState` object. No internal state is kept in the module.

### `input.js` — Input_Handler

```js
// Public interface
export function createInputHandler(onFlap: () => void): InputHandler
export function destroyInputHandler(handler: InputHandler): void
```

The handler attaches event listeners on construction and removes them on destruction. It tracks key-down/key-up state per key to suppress repeated flaps while held. The `onFlap` callback is called once per unique press event.

### `obstacles.js` — Obstacle_Manager

```js
// Public interface
export function createObstacleManager(): ObstacleManager
export function updateObstacles(mgr: ObstacleManager, dt: number): void
export function checkScoring(mgr: ObstacleManager, kiroX: number, onScore: () => void): void
export function applyDifficulty(mgr: ObstacleManager, score: number): boolean  // returns true if difficulty changed
export function resetObstacles(mgr: ObstacleManager): void
```

### `collision.js` — Collision_Detector

```js
// Public interface
export function circleVsRect(cx, cy, radius, rect: {left, top, right, bottom}): boolean
export function checkPipeCollision(kiro: KiroState, pipes: PipePair[]): boolean
export function checkBoundaryCollision(kiro: KiroState): boolean
```

All functions are stateless pure functions — ideal targets for property-based testing.

### `score.js` — Score_Manager

```js
// Public interface
export function createScoreManager(): ScoreManager
export function incrementScore(mgr: ScoreManager): void
export function resetScore(mgr: ScoreManager): void
export function getScore(mgr: ScoreManager): number
export function getHighScore(mgr: ScoreManager): number
```

Reads from `localStorage` on construction; writes on every high-score update.

### `audio.js` — Audio_Manager

```js
// Public interface
export function createAudioManager(assets): AudioManager
export function playJump(mgr: AudioManager): void
export function playScore(mgr: AudioManager): void
export function playGameOver(mgr: AudioManager): void
export function startMusic(mgr: AudioManager): void
export function stopMusic(mgr: AudioManager): void
```

All play calls are wrapped in `try/catch` to absorb browser autoplay restrictions and missing assets.

### `particles.js` — Particle_System

```js
// Public interface
export function createParticleSystem(poolSize: number): ParticleSystem
export function spawnParticles(sys: ParticleSystem, kiro: KiroState, count: number): void
export function updateParticles(sys: ParticleSystem, dt: number): void
export function getActiveParticles(sys: ParticleSystem): Particle[]
export function clearParticles(sys: ParticleSystem): void
```

Uses a fixed-size pool array. Dead particles (life ≤ 0) are reused first; if the pool is exhausted the spawn is a no-op.

### `clouds.js` — Cloud_System

```js
// Public interface
export function createCloudSystem(): CloudSystem
export function updateClouds(sys: CloudSystem, dt: number): void
export function resetClouds(sys: CloudSystem): void
```

Initialises background and foreground cloud arrays on construction with randomised blob shapes. Update mutates x positions and wraps clouds that move off screen.

### `renderer.js` — Renderer

```js
// Public interface
export function createRenderer(canvas: HTMLCanvasElement): Renderer
export function render(r: Renderer, state: RenderState): void
export function startScreenShake(r: Renderer): void
export function addScorePopup(r: Renderer, x: number, y: number): void
export function triggerDifficultyFlash(r: Renderer): void
export function resizeCanvas(r: Renderer): void
```

`RenderState` is a plain object assembled by `game.js` each frame, containing all the data the renderer needs without coupling it to the individual subsystem modules.

---

## Data Models

### `KiroState`

```js
{
  x: number,          // horizontal centre (pixels, logical coords)
  y: number,          // vertical centre (pixels, logical coords)
  vy: number,         // vertical velocity (pixels/second, positive = downward)
  rotation: number    // sprite rotation in degrees
}
```

### `PipePair`

```js
{
  x: number,          // left edge of the pipe pair (pixels)
  gapY: number,       // vertical centre of the gap (pixels)
  gapSize: number,    // height of the gap at time of spawn (pixels)
  width: number,      // pipe body width (= PIPE_WIDTH from config)
  scored: boolean     // true once Kiro has passed this pair
}
```

Top pipe AABB: `{ left: x, top: 0, right: x + width, bottom: gapY - gapSize/2 }`  
Bottom pipe AABB: `{ left: x, top: gapY + gapSize/2, right: x + width, bottom: LOGICAL_HEIGHT - SCORE_BAR_HEIGHT }`

### `Cloud`

```js
{
  x: number,          // x position of the cloud anchor (pixels)
  y: number,          // y position of the cloud anchor (pixels)
  layer: 'background' | 'foreground',
  blobs: [{ dx: number, dy: number, rx: number, ry: number }],  // ellipse offsets + radii
  alpha: number,      // 0–1, set at spawn (0.3–0.6 range for semi-transparency)
  speed: number       // pixels/second (= CLOUD_SPEED_BACKGROUND or FOREGROUND)
}
```

### `Particle`

```js
{
  x: number,
  y: number,
  vx: number,         // horizontal velocity (pixels/second)
  vy: number,         // vertical velocity (pixels/second)
  life: number,       // remaining lifetime in milliseconds
  maxLife: number,    // initial lifetime (= PARTICLE_LIFETIME from config)
  size: number,       // radius in pixels
  color: string       // CSS colour string
}
```

Alpha at render time: `life / maxLife` (1.0 when fresh, 0.0 when dead).

### `ScorePopup`

```js
{
  x: number,          // spawn x (near Kiro or Score_Bar)
  y: number,          // spawn y
  value: number,      // integer displayed (always 1 for score events)
  life: number,       // remaining lifetime (ms)
  maxLife: number     // = SCORE_POPUP_DURATION
}
```

### `GameState` (enum)

```js
const GameState = {
  START: 'start',
  PLAYING: 'playing',
  GAME_OVER: 'game-over'
}
```

### `ObstacleManager` (internal shape)

```js
{
  pipes: PipePair[],
  currentPipeSpeed: number,
  currentGapSize: number,
  nextDifficultyIndex: number   // index into DIFFICULTY_THRESHOLDS
}
```

### `RenderState` (assembled each frame by game.js)

```js
{
  gameState: GameState,
  kiro: KiroState,
  pipes: PipePair[],
  particles: Particle[],
  clouds: { background: Cloud[], foreground: Cloud[] },
  score: number,
  highScore: number,
  popups: ScorePopup[],
  assets: { kiroSprite, ... }
}
```

---

## Game Loop Design

`game.js` owns the `requestAnimationFrame` loop. The loop runs every frame unconditionally; state-gated updates are skipped when not in `PLAYING` state.

```
function gameLoop(timestamp):
  dt = min(timestamp - lastTime, MAX_DELTA_TIME) / 1000   // seconds
  lastTime = timestamp

  if state === PLAYING:
    physics.applyGravity(kiro, dt)
    physics.integratePosition(kiro, dt)
    physics.updateRotation(kiro)
    obstacles.updateObstacles(mgr, dt)
    obstacles.checkScoring(mgr, kiro.x, onScore)
    obstacles.applyDifficulty(mgr, score.getScore(scoreMgr))
    clouds.updateClouds(cloudSys, dt)
    particles.spawnParticles(particleSys, kiro, PARTICLES_PER_FRAME)
    particles.updateParticles(particleSys, dt)
    if collision.checkPipeCollision(kiro, mgr.pipes) ||
       collision.checkBoundaryCollision(kiro):
      triggerGameOver()

  renderer.render(r, buildRenderState())
  requestAnimationFrame(gameLoop)
```

**Delta-time capping** is applied before any physics calculation, not inside individual subsystems. The cap prevents the tunnelling problem that occurs when a tab regains focus after being hidden (accumulated time could be several seconds).

**Reset sequence** (on transition to START from GAME_OVER):

1. `obstacles.resetObstacles(mgr)` — clears pipes, resets speed and gap size
2. `score.resetScore(scoreMgr)` — current score → 0, high score retained
3. `physics.resetKiro(kiro)` — position to `(LOGICAL_WIDTH * 0.25, LOGICAL_HEIGHT * 0.45)`, vy → 0
4. `particles.clearParticles(particleSys)`
5. `state = START`

---

## Physics — Semi-Implicit Euler Integration

Each frame in PLAYING state, in order:

```
// 1. Integrate velocity
kiro.vy += GRAVITY * dt

// 2. Clamp to terminal velocity
kiro.vy = Math.min(kiro.vy, TERMINAL_VELOCITY)

// 3. Integrate position
kiro.y += kiro.vy * dt

// 4. Update rotation (visual only, not used in collision)
kiro.rotation = clamp(kiro.vy / TERMINAL_VELOCITY * 90, -30, 90)
```

**Flap** (on Flap_Action, only during PLAYING):

```
kiro.vy = FLAP_VELOCITY   // FLAP_VELOCITY is negative (upward)
```

The flap is an immediate velocity override, not an impulse added to existing velocity. This gives consistent, predictable jump height regardless of current fall speed — standard for the genre.

**Delta-time cap** (applied before the above in `game.js`):

```
dt = Math.min(rawDt, MAX_DELTA_TIME / 1000)
```

---

## Collision Algorithm

### Circle-vs-Rectangle

Used for Kiro against each pipe segment's AABB:

```js
function circleVsRect(cx, cy, radius, { left, top, right, bottom }) {
  const closestX = Math.max(left, Math.min(cx, right));
  const closestY = Math.max(top,  Math.min(cy, bottom));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return (dx * dx + dy * dy) < (radius * radius);
}
```

The test uses strict less-than (`<`) so that a circle whose centre is exactly `radius` away from the closest rect point is not considered a collision. This produces the slightly forgiving feel characteristic of the genre.

Each `PipePair` is tested against **both** the top and bottom pipe segment AABBs independently. A collision on either triggers game over.

### Boundary Checks

```js
// Ceiling
if (kiro.y - KIRO_HITBOX_RADIUS < 0) → collision

// Ground (top of Score_Bar)
if (kiro.y + KIRO_HITBOX_RADIUS > LOGICAL_HEIGHT - SCORE_BAR_HEIGHT) → collision
```

### Pipe Segment AABB Construction

Given a `PipePair`:

```js
const topPipe    = { left: p.x, top: 0,
                     right: p.x + p.width, bottom: p.gapY - p.gapSize / 2 }
const bottomPipe = { left: p.x, top: p.gapY + p.gapSize / 2,
                     right: p.x + p.width, bottom: LOGICAL_HEIGHT - SCORE_BAR_HEIGHT }
```

---

## Rendering Pipeline

The renderer draws directly to the 2D canvas context each frame in the following strict back-to-front order:

### Layer Order

| # | Layer | Description |
|---|-------|-------------|
| 1 | Background | Light-blue `fillRect` + seeded short sketch strokes for texture |
| 2 | BG clouds | Semi-transparent overlapping ellipses, CLOUD_LAYER_BACKGROUND |
| 3 | FG clouds | Semi-transparent overlapping ellipses, CLOUD_LAYER_FOREGROUND |
| 4 | Pipes | Green body `fillRect` + Pipe_Cap `fillRect` + darker sketchy outline strokes |
| 5 | Kiro | `save / translate / rotate / drawImage / restore` |
| 6 | Particles | Small semi-transparent filled circles, alpha = `life/maxLife` |
| 7 | Score bar | Dark `fillRect` + monospace "Score: X \| High: X" |
| 8 | State overlays | Start prompt or game-over panel (semi-transparent backdrop + text) |
| 9 | Screen shake | `ctx.translate(shakeX, shakeY)` applied around the full draw pass |
| 10 | Score popups | "+1" floating text, fades over `SCORE_POPUP_DURATION` |
| 11 | Difficulty flash | Brief full-canvas colour overlay at low alpha, decays each frame |

### Screen Shake Implementation

Screen shake wraps the entire draw pass (layers 1–8) in a translated context:

```js
if (shakeRemaining > 0) {
  const magnitude = SCREEN_SHAKE_MAGNITUDE * (shakeRemaining / SCREEN_SHAKE_DURATION);
  ctx.save();
  ctx.translate(
    (Math.random() * 2 - 1) * magnitude,
    (Math.random() * 2 - 1) * magnitude
  );
}
// ... draw everything ...
if (shakeRemaining > 0) {
  ctx.restore();
  shakeRemaining -= dt * 1000;
}
```

### Canvas Scaling

The canvas is kept at `480×640` internal pixels. On each resize event:

```js
function resizeCanvas() {
  const scale = Math.min(
    window.innerWidth  / LOGICAL_WIDTH,
    window.innerHeight / LOGICAL_HEIGHT
  );
  canvas.style.width  = (LOGICAL_WIDTH  * scale) + 'px';
  canvas.style.height = (LOGICAL_HEIGHT * scale) + 'px';
}
```

CSS centres the canvas:

```css
body { display: flex; justify-content: center; align-items: center;
       height: 100vh; margin: 0; background: #000; }
canvas { display: block; image-rendering: pixelated; }
```

---

## Parallax Cloud System

Each cloud stores a list of blobs (relative offsets + radii) generated at construction time, giving each cloud an irregular hand-drawn silhouette:

```js
// On spawn
const blobs = Array.from({ length: 3 + Math.floor(Math.random() * 3) }, () => ({
  dx: (Math.random() - 0.5) * 40,
  dy: (Math.random() - 0.5) * 15,
  rx: 20 + Math.random() * 25,
  ry: 12 + Math.random() * 12
}));
```

**Update loop** (per cloud, per frame):

```js
cloud.x -= cloud.speed * dt;
if (cloud.x + maxBlobExtent(cloud) < 0) {
  cloud.x = LOGICAL_WIDTH + Math.random() * 100;
  cloud.y = Math.random() * (LOGICAL_HEIGHT * 0.6);  // upper 60% of playfield
}
```

Background clouds initialise spread across the canvas at construction so there is no empty-sky frame on game start.

---

## Particle System

Uses a fixed pool of `N = CLOUD_COUNT_BACKGROUND + CLOUD_COUNT_FOREGROUND + 100` particles (the constant `PARTICLE_POOL_SIZE` is derived in `particles.js` from config values, targeting a comfortable upper bound).

**Spawn** (called `PARTICLES_PER_FRAME` times per frame in PLAYING state):

```js
function spawnParticle(sys, kiro) {
  const slot = sys.pool.find(p => p.life <= 0);
  if (!slot) return;   // pool exhausted, skip silently
  slot.x      = kiro.x + (Math.random() - 0.5) * 8;
  slot.y      = kiro.y + (Math.random() - 0.5) * 8;
  slot.vx     = -PARTICLE_SPEED + (Math.random() - 0.5) * 40;
  slot.vy     = kiro.vy * 0.3 + (Math.random() - 0.5) * 40;
  slot.life   = PARTICLE_LIFETIME;
  slot.maxLife= PARTICLE_LIFETIME;
  slot.size   = 2 + Math.random() * 3;
  slot.color  = `hsl(${200 + Math.random() * 60}, 80%, 80%)`;
}
```

**Update** each frame: `particle.life -= dt * 1000`. Particles with `life <= 0` are skipped by the renderer.

---

## Audio Design

```js
// Overlapping sounds (jump plays multiple times before previous ends)
function playJump(mgr) {
  try {
    if (!mgr.jumpSound) return;
    mgr.jumpSound.cloneNode().play();
  } catch (e) { /* autoplay blocked or asset missing */ }
}

// One-shot sounds
function playGameOver(mgr) {
  try {
    if (!mgr.gameOverSound) return;
    mgr.gameOverSound.currentTime = 0;
    mgr.gameOverSound.play();
  } catch (e) {}
}

// Background music loop
function startMusic(mgr) {
  try {
    if (!mgr.music) return;
    mgr.music.loop = true;
    mgr.music.play();
  } catch (e) {}
}
function stopMusic(mgr) {
  try { mgr.music?.pause(); } catch (e) {}
}
```

Score sound reuses `jump.wav` at default pitch (no distinct asset required per Requirement 9.2).

---

## Scoring Detection

Scoring is detected once per pipe pair. Each frame in PLAYING state:

```js
for (const pipe of mgr.pipes) {
  if (!pipe.scored && kiro.x > pipe.x + pipe.width / 2) {
    pipe.scored = true;
    score.incrementScore(scoreMgr);
    audio.playScore(audioMgr);
    renderer.addScorePopup(r, kiro.x, kiro.y - 30);
  }
}
```

The `scored` flag is set on the `PipePair` object so the check fires exactly once per pair regardless of frame rate.

---

## Progressive Difficulty

`applyDifficulty` is called each frame after scoring. It compares the current score against `DIFFICULTY_THRESHOLDS`:

```js
function applyDifficulty(mgr, score) {
  while (mgr.nextDifficultyIndex < DIFFICULTY_THRESHOLDS.length &&
         score >= DIFFICULTY_THRESHOLDS[mgr.nextDifficultyIndex]) {
    mgr.currentPipeSpeed = Math.min(mgr.currentPipeSpeed + PIPE_SPEED_INCREMENT, MAX_PIPE_SPEED);
    mgr.currentGapSize   = Math.max(mgr.currentGapSize   - GAP_SIZE_DECREMENT,   MIN_GAP_SIZE);
    mgr.nextDifficultyIndex++;
    return true;  // signal to renderer to trigger difficulty flash
  }
  return false;
}
```

Returning `true` signals `game.js` to call `renderer.triggerDifficultyFlash()`.

---

## Error Handling

| Failure Mode | Handling |
|---|---|
| `config.json` absent or malformed | `config.js` throws; `asset_loader` catches, logs, halts init |
| Image asset fails to load | `assets.js` logs `console.error`; sprite draws are null-guarded (Kiro invisible but game runs) |
| Audio asset fails to load | `assets.js` logs `console.error`; all audio calls null-guard |
| Browser autoplay policy blocks audio | All `audio.play()` calls wrapped in `try/catch` |
| `localStorage` unavailable | `score.js` wraps all read/write in `try/catch`; high score lives in memory only |
| Viewport resize during play | `resizeCanvas()` recalculates CSS scale only; no game state reset |

---

## Testing Strategy

### Unit Tests

Unit tests cover specific examples and edge cases for pure functions:

- `circleVsRect`: centre inside rect, centre outside, centre on edge, zero-radius circle
- `applyGravity`: known dt and initial vy produce expected result
- `applyFlap`: vy is always set to exactly `FLAP_VELOCITY` regardless of prior state
- `applyDifficulty`: score below threshold makes no change; score at threshold applies change once
- `resetObstacles`: pipe array is empty after reset; speed and gap size return to initial values
- `incrementScore` / `resetScore`: correct values; high score only updates when beaten
- `checkBoundaryCollision`: known positions at and around the ceiling/ground boundaries

### Property-Based Testing

The project uses [fast-check](https://github.com/dubzzz/fast-check) for property-based tests. Each property test runs a minimum of **100 iterations**.

Each test is tagged with a comment identifying the design property it validates:

```
// Feature: flappy-kiro, Property N: <property_text>
```

**PBT applicability assessment**: Flappy Kiro contains a substantial pure-logic layer (physics integration, collision geometry, scoring logic, difficulty progression, cloud wrapping) where input variation meaningfully exercises edge cases that example tests would miss. PBT is appropriate for these subsystems. UI rendering, audio triggering, and asset loading are excluded from PBT.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Terminal velocity is an absolute upper bound on downward speed

*For any* initial vertical velocity and any sequence of delta-time values (each in the range (0, MAX_DELTA_TIME/1000]), after applying `applyGravity` and clamping, `kiro.vy` shall never exceed `TERMINAL_VELOCITY`.

**Validates: Requirements 2.6, 2.8, 11.3**

### Property 2: Position changes only through velocity integration (no teleportation)

*For any* `KiroState` and any valid `dt`, `kiro.y` after `integratePosition(kiro, dt)` shall equal the original `kiro.y + kiro.vy * dt` exactly (within floating-point precision). There is no path by which `kiro.y` changes by an amount other than `vy * dt`.

**Validates: Requirements 2.7, 2.9**

### Property 3: Flap unconditionally overrides vertical velocity

*For any* prior `kiro.vy` value (including values beyond `TERMINAL_VELOCITY`, during a fall, or mid-flap), after `applyFlap(kiro)`, `kiro.vy` shall equal exactly `FLAP_VELOCITY`.

**Validates: Requirements 2.5**

### Property 4: Circle-vs-rectangle collision boundary correctness

*For any* rectangle and any point whose Euclidean distance from the closest point on that rectangle is strictly greater than or equal to `KIRO_HITBOX_RADIUS`, `circleVsRect` shall return `false`. *For any* point whose distance is strictly less than `KIRO_HITBOX_RADIUS`, `circleVsRect` shall return `true`.

**Validates: Requirements 5.3, 5.4**

### Property 5: Boundary collision detects all out-of-bounds positions

*For any* `kiro.y` such that `kiro.y - KIRO_HITBOX_RADIUS < 0` (ceiling) or `kiro.y + KIRO_HITBOX_RADIUS > LOGICAL_HEIGHT - SCORE_BAR_HEIGHT` (ground), `checkBoundaryCollision` shall return `true`. *For any* `kiro.y` strictly within bounds, it shall return `false`.

**Validates: Requirements 5.5, 5.6**

### Property 6: Score is strictly monotonically non-decreasing during play

*For any* sequence of game frames during PLAYING state, the score returned by `getScore` shall never decrease. Score can only stay the same or increase by 1 per pipe passed.

**Validates: Requirements 6.1, 6.4**

### Property 7: State machine only permits defined transitions

*For any* current game state and any input event, the resulting state shall be one of: `start → playing` (on flap), `playing → game-over` (on collision), `game-over → start` (on flap). All other (`state`, `event`) pairs shall leave the state unchanged.

**Validates: Requirement 10.6**

### Property 8: Difficulty values are bounded by their caps

*For any* sequence of score threshold crossings, `currentPipeSpeed` shall never exceed `MAX_PIPE_SPEED` and `currentGapSize` shall never fall below `MIN_GAP_SIZE`.

**Validates: Requirements 4.11, 4.12**

### Property 9: Cloud speed ordering invariants hold at all times

*For any* `CloudSystem` configuration, `CLOUD_SPEED_BACKGROUND < CLOUD_SPEED_FOREGROUND < initial PIPE_SPEED` shall hold. Additionally, after any number of `updateClouds` calls, every cloud's `x` position shall be such that it is either visible on screen or positioned just beyond the right edge (ready to enter from the right) — no cloud shall be permanently lost off the left edge.

**Validates: Requirements 8.4, 8.5, 8.8**

### Property 10: Pipe gap centre is always within the legal spawn range

*For any* newly spawned `PipePair`, `gapY` shall be at least `PIPE_CAP_HEIGHT + gapSize/2` pixels from the top of the canvas and at least `PIPE_CAP_HEIGHT + gapSize/2` pixels from the top of the Score_Bar.

**Validates: Requirement 4.7**

### Property 11: Delta-time cap prevents large physics steps

*For any* raw elapsed time value (including very large values simulating tab-switch resume), the `dt` value passed to any physics or movement function shall never exceed `MAX_DELTA_TIME / 1000` seconds.

**Validates: Requirements 2.8, 11.3, 11.4**
