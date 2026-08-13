# Design Document — Flappy Kiro

## Overview

Flappy Kiro is a browser-based retro endless-scroller game delivered as a self-contained set of static files (HTML, CSS, ES6 JavaScript modules, and assets). There are no server-side dependencies; the entire game runs inside a single browser tab using the HTML5 Canvas 2D API.

The player guides "Kiro", a white ghost sprite, through an infinite series of pipe obstacles. Gravity pulls Kiro downward and each input event (spacebar / click / tap) fires an upward velocity impulse. Pipes scroll left at an accelerating speed; the gap between pipe pairs shrinks progressively, making the game harder over time. A persistent high score is maintained via `localStorage`.

**Key design goals:**

- Frame-rate independence via delta-time physics (semi-implicit Euler).
- Strict separation of concerns: each subsystem defined in the requirements glossary maps to a dedicated ES6 module.
- A single `requestAnimationFrame` game loop — no `setInterval`, no async work per frame.
- Graceful degradation when assets are missing (no crash, console error only).
- Pure-function cores for physics, collision, and scoring so they can be unit- and property-tested without a DOM.

---

## Architecture

### File Structure

```
index.html
assets/
  ghosty.png
  jump.wav
  game_over.wav
src/
  main.js            ← entry point; wires everything together, starts the loop
  constants.js       ← all named constants in one place
  stateMachine.js    ← State_Machine
  assetLoader.js     ← Asset_Loader
  physics.js         ← Physics_Engine (pure functions)
  inputHandler.js    ← Input_Handler
  obstacleManager.js ← Obstacle_Manager
  collisionDetector.js ← Collision_Detector (pure functions)
  scoreManager.js    ← Score_Manager
  audioManager.js    ← Audio_Manager
  particleSystem.js  ← Particle_System
  cloudSystem.js     ← Cloud_System
  renderer.js        ← Renderer
```

`index.html` is minimal: one `<canvas>` element, one `<script type="module" src="src/main.js">`.

### High-Level Dependency Graph

```mermaid
graph TD
  main --> stateMachine
  main --> assetLoader
  main --> inputHandler
  main --> physics
  main --> obstacleManager
  main --> collisionDetector
  main --> scoreManager
  main --> audioManager
  main --> particleSystem
  main --> cloudSystem
  main --> renderer

  inputHandler --> stateMachine
  inputHandler --> physics

  collisionDetector --> stateMachine
  collisionDetector --> physics

  scoreManager --> obstacleManager

  renderer --> cloudSystem
  renderer --> obstacleManager
  renderer --> particleSystem
  renderer --> scoreManager
```

### Game Loop

```mermaid
sequenceDiagram
  participant rAF as requestAnimationFrame
  participant loop as main.js loop
  participant phys as Physics_Engine
  participant obs as Obstacle_Manager
  participant cloud as Cloud_System
  participant part as Particle_System
  participant col as Collision_Detector
  participant score as Score_Manager
  participant rend as Renderer

  rAF->>loop: timestamp
  loop->>loop: deltaTime = min(ts - prevTs, MAX_DELTA_TIME)
  loop->>phys: update(kiro, dt)
  loop->>obs: update(pipes, dt, score)
  loop->>cloud: update(clouds, dt)
  loop->>part: update(particles, dt)
  loop->>col: test(kiro, pipes, canvas) → hit?
  alt hit
    loop->>loop: transition → Game_Over_State
  end
  loop->>score: checkPassedPipes(kiro, pipes)
  loop->>rend: render(state, kiro, pipes, clouds, particles, score)
  loop->>rAF: schedule next frame
```

---

## Components and Interfaces

### constants.js

All named constants are defined here and imported wherever needed.

```js
// Physics
export const GRAVITY            = 1500;   // px/s²
export const FLAP_VELOCITY      = -550;   // px/s  (negative = upward)
export const TERMINAL_VELOCITY  = 600;    // px/s  (positive = downward)
export const MAX_DELTA_TIME     = 100;    // ms

// Canvas / resolution
export const LOGICAL_WIDTH      = 480;    // px
export const LOGICAL_HEIGHT     = 640;    // px
export const SCORE_BAR_HEIGHT   = 40;     // px

// Obstacles
export const PIPE_SPEED_INITIAL    = 200; // px/s
export const PIPE_SPEED_INCREMENT  = 20;  // px/s per threshold
export const MAX_PIPE_SPEED        = 400; // px/s
export const PIPE_SPACING          = 220; // px (left-edge to left-edge)
export const PIPE_WIDTH            = 52;  // px
export const PIPE_CAP_HEIGHT       = 22;  // px
export const PIPE_CAP_OVERHANG     = 8;   // px extra width per side
export const GAP_SIZE_INITIAL      = 160; // px
export const GAP_SIZE_DECREMENT    = 10;  // px per threshold
export const MIN_GAP_SIZE          = 100; // px
export const DIFFICULTY_THRESHOLD  = 5;   // score points between increases

// Clouds
export const CLOUD_SPEED_BACKGROUND = 20; // px/s
export const CLOUD_SPEED_FOREGROUND = 50; // px/s

// Particles
export const PARTICLE_LIFETIME     = 500; // ms
export const PARTICLE_COUNT_MAX    = 80;

// Screen shake
export const SHAKE_DURATION        = 350; // ms
export const SHAKE_MAGNITUDE       = 8;   // px max offset

// Score pop-up
export const SCORE_POPUP_DURATION  = 700; // ms

// Collision shrink (makes bounding box slightly smaller than sprite for fairness)
export const KIRO_BBOX_SHRINK      = 6;   // px inset on each side
```

### stateMachine.js

```js
// States
export const STATE = { START: 'start', PLAYING: 'playing', GAME_OVER: 'game_over' };

// Valid transitions
const TRANSITIONS = {
  [STATE.START]:     [STATE.PLAYING],
  [STATE.PLAYING]:   [STATE.GAME_OVER],
  [STATE.GAME_OVER]: [STATE.START],
};

export class StateMachine {
  constructor() { this.current = STATE.START; }
  transition(next) { /* validates against TRANSITIONS, throws if invalid */ }
  is(state) { return this.current === state; }
}
```

### assetLoader.js

```js
export async function loadAssets() {
  // Returns { images: { ghosty }, sounds: { jump, gameOver } }
  // Each asset is loaded with try/catch; failures are console.error'd and
  // the slot is set to null so the rest of the game can null-check gracefully.
}
```

### physics.js (pure functions)

```js
// Semi-implicit Euler: update velocity first, then integrate position.
export function applyGravity(kiro, dt) {
  // kiro.vy += GRAVITY * (dt / 1000)
  // kiro.vy = min(kiro.vy, TERMINAL_VELOCITY)
}

export function applyFlap(kiro) {
  // kiro.vy = FLAP_VELOCITY
}

export function integratePosition(kiro, dt) {
  // kiro.y += kiro.vy * (dt / 1000)
}

export function computeRotation(vy) {
  // maps vy ∈ [-FLAP_VELOCITY, TERMINAL_VELOCITY] → rotation angle in radians
  // nose-up (negative angle) when vy < 0, nose-down (positive) when vy > 0
}
```

The pure-function design means physics logic can be tested without a canvas or DOM.

### inputHandler.js

```js
export class InputHandler {
  constructor(stateMachine, onFlap) { /* attach keydown, mousedown, touchstart */ }
  // keydown: only fires onFlap on first keydown (tracks held keys by code)
  // keyup: clears the held-key record
  // mousedown / touchstart: always fire onFlap once
  // onFlap checks state: START → triggers state transition
  //                      PLAYING → calls physics.applyFlap
  //                      GAME_OVER → triggers state transition
  destroy() { /* remove all listeners */ }
}
```

### obstacleManager.js

```js
export class ObstacleManager {
  constructor() {
    this.pipes = [];           // PipePair[]
    this.pipeSpeed = PIPE_SPEED_INITIAL;
    this.gapSize   = GAP_SIZE_INITIAL;
  }
  reset() { /* clear pipes, reset speed and gap */ }
  update(dt, score) { /* move pipes, despawn off-screen, spawn if gap exceeded,
                          apply difficulty changes at thresholds */ }
  applyDifficulty(score) { /* increase pipeSpeed, decrease gapSize at thresholds */ }
}
```

### collisionDetector.js (pure functions)

```js
export function aabbOverlap(a, b) {
  // returns true if rectangles {x,y,w,h} intersect
}

export function testKiroPipes(kiro, pipes) {
  // returns true if kiro's shrunk AABB overlaps any pipe segment AABB
}

export function testKiroBoundaries(kiro, canvasHeight, scoreBarHeight) {
  // returns true if kiro's AABB goes above y=0 or below (canvasHeight - scoreBarHeight)
}
```

### scoreManager.js

```js
export class ScoreManager {
  constructor() {
    this.score = 0;
    this.highScore = parseInt(localStorage.getItem('flappyKiroHigh') || '0', 10);
  }
  increment() { /* score++, update highScore if needed, persist to localStorage */ }
  reset() { /* score = 0, highScore retained */ }
  checkPassedPipes(kiro, pipes) { /* marks pipe as scored when kiro centre passes gap centre */ }
}
```

### audioManager.js

```js
export class AudioManager {
  // Uses HTMLAudioElement.cloneNode(true).play() pattern to allow overlapping sounds.
  playFlap()     { /* clone jump.wav, play */ }
  playScore()    { /* clone jump.wav at higher playbackRate, play */ }
  playGameOver() { /* clone game_over.wav, play */ }
  startMusic()   { /* loop bgm if asset present, else no-op */ }
  stopMusic()    { /* pause and reset bgm */ }
}
```

### particleSystem.js

```js
export class ParticleSystem {
  constructor() { this.pool = []; }  // pre-allocated Particle objects
  spawn(x, y, kiroVy) { /* activate a pooled particle, set initial velocity */ }
  update(dt) { /* advance each particle, decrement life, deactivate at 0 */ }
  active() { /* returns iterable of live Particle objects */ }
}
```

### cloudSystem.js

```js
export class CloudSystem {
  constructor() { this.clouds = []; /* seed with initial cloud positions */ }
  update(dt) { /* move each cloud by its layer speed × dt, wrap when off left edge */ }
}
```

### renderer.js

```js
export class Renderer {
  constructor(canvas, assets) { /* store ctx, assets, init shake state */ }
  resize(viewportW, viewportH) { /* compute scale and letterbox offsets */ }
  render(state, kiro, pipes, clouds, particles, scoreManager, effects) {
    // 1. Save + apply scale/letterbox transform
    // 2. Apply screen shake offset (if active)
    // 3. Draw background texture
    // 4. Draw CLOUD_LAYER_BACKGROUND clouds
    // 5. Draw CLOUD_LAYER_FOREGROUND clouds
    // 6. Draw pipes (body + cap, green fill + sketchy outline)
    // 7. Draw Kiro sprite (rotated around centre)
    // 8. Draw particles
    // 9. Draw Score_Bar
    // 10. Draw score pop-up animations
    // 11. Draw difficulty flash overlay
    // 12. Draw state overlays (start prompt / game-over overlay)
    // 13. Restore transform
  }
}
```

---

## Data Models

### Kiro

```js
{
  x:        Number,  // horizontal centre, fixed at LOGICAL_WIDTH * 0.25
  y:        Number,  // vertical centre, pixels from top
  vy:       Number,  // vertical velocity, px/s (positive = downward)
  rotation: Number,  // radians; derived from vy each frame by computeRotation()
  width:    Number,  // sprite display width (e.g. 40px)
  height:   Number,  // sprite display height (e.g. 40px)
}
```

Kiro's `x` is constant during gameplay; only `y` and `vy` are mutated by the physics engine.

### PipePair

```js
{
  x:       Number,   // left edge of pipe body, px
  gapY:    Number,   // vertical centre of gap, px from top
  gapSize: Number,   // total vertical pixel height of gap (copy of GAP_SIZE at spawn time)
  scored:  Boolean,  // true once Kiro's centre has passed the gap centre
}
```

Derived geometry (computed on read, not stored):

```
topPipe    = { x, y: 0,            w: PIPE_WIDTH, h: gapY - gapSize/2 }
bottomPipe = { x, y: gapY+gapSize/2, w: PIPE_WIDTH, h: LOGICAL_HEIGHT - SCORE_BAR_HEIGHT - (gapY+gapSize/2) }
topCap     = { x: x - PIPE_CAP_OVERHANG, y: topPipe.h - PIPE_CAP_HEIGHT,    w: PIPE_WIDTH + 2*PIPE_CAP_OVERHANG, h: PIPE_CAP_HEIGHT }
bottomCap  = { x: x - PIPE_CAP_OVERHANG, y: gapY + gapSize/2,               w: PIPE_WIDTH + 2*PIPE_CAP_OVERHANG, h: PIPE_CAP_HEIGHT }
```

### Cloud

```js
{
  x:      Number,   // left edge, px
  y:      Number,   // top edge, px
  layer:  'background' | 'foreground',
  width:  Number,   // px
  height: Number,   // px
  alpha:  Number,   // 0.3 – 0.7, set at spawn
  blobs:  Array<{dx, dy, rx, ry}>,  // ellipse offsets for sketchy shape
}
```

### Particle

```js
{
  active:  Boolean,
  x:       Number,  // px
  y:       Number,  // px
  vx:      Number,  // px/s
  vy:      Number,  // px/s
  life:    Number,  // ms remaining
  maxLife: Number,  // ms at spawn (used to compute alpha = life/maxLife)
  size:    Number,  // px radius
}
```

### ScorePopup

```js
{
  x:    Number,  // px, origin near score bar or Kiro
  y:    Number,  // px, animates upward
  life: Number,  // ms remaining
}
```

### ShakeState

```js
{
  active:    Boolean,
  remaining: Number,  // ms left in shake
  offsetX:   Number,  // current frame random offset
  offsetY:   Number,
}
```

---

## State Machine

```mermaid
stateDiagram-v2
  [*] --> Start_State : page load

  Start_State --> Playing_State : Flap_Action
  Playing_State --> Game_Over_State : collision detected
  Game_Over_State --> Start_State : Flap_Action

  note right of Start_State
    Physics frozen
    Pipes not active
    Prompt displayed
  end note

  note right of Playing_State
    Physics active
    Pipes spawning & scrolling
    Score counting
    Particles active
    Music playing
  end note

  note right of Game_Over_State
    Physics frozen
    Pipes frozen
    Screen shake plays
    Overlay shown
    Music stopped
  end note
```

**Transition actions:**

| Transition | Side Effects |
|---|---|
| START → PLAYING | Reset Kiro position, reset ObstacleManager, reset ScoreManager, start music |
| PLAYING → GAME_OVER | Stop physics updates, freeze pipes, trigger screen shake, play `game_over.wav`, stop music |
| GAME_OVER → START | Clear all pipes, reset score, reposition Kiro, stop shake |

---

## Physics Integration

Flappy Kiro uses **semi-implicit Euler** integration. Velocity is updated before position, which provides better energy conservation than explicit Euler for spring-like systems and is standard for game physics at this scale.

```
// Per frame (dt in seconds):
kiro.vy = kiro.vy + GRAVITY * dt          // 1. accelerate
kiro.vy = min(kiro.vy, TERMINAL_VELOCITY)  // 2. clamp
kiro.y  = kiro.y  + kiro.vy * dt          // 3. integrate
```

On a flap:
```
kiro.vy = FLAP_VELOCITY  // instantaneous velocity override (not an impulse addition)
```

`dt` is capped at `MAX_DELTA_TIME / 1000` seconds (0.1 s) before any of the above, preventing tunnelling when the browser tab re-focuses after being hidden.

**Rotation mapping:**

```
angle = clamp(kiro.vy / TERMINAL_VELOCITY, -1, 1) * MAX_ROTATION_ANGLE
```

where `MAX_ROTATION_ANGLE` ≈ 0.5 rad (~29°). Negative `vy` → negative angle (nose up); positive `vy` → positive angle (nose down).

---

## Collision Detection

The Collision_Detector uses AABB intersection for both pipe segments and canvas boundaries.

**Kiro's collision box** is inset by `KIRO_BBOX_SHRINK` (6 px) on each side relative to the sprite rectangle:

```
kiro_box = {
  x: kiro.x - kiro.width/2  + KIRO_BBOX_SHRINK,
  y: kiro.y - kiro.height/2 + KIRO_BBOX_SHRINK,
  w: kiro.width  - 2 * KIRO_BBOX_SHRINK,
  h: kiro.height - 2 * KIRO_BBOX_SHRINK,
}
```

This shrink factor is a deliberate fairness design decision — pixel-perfect collision against the ghost's non-rectangular silhouette would feel unfair; a slightly smaller box matches player perception.

**Pipe segment boxes** use the exact rendered rectangle (no shrink).

**Boundary tests:**
- Top: `kiro_box.y < 0`
- Bottom: `kiro_box.y + kiro_box.h > LOGICAL_HEIGHT - SCORE_BAR_HEIGHT`

All collision logic is in pure functions in `collisionDetector.js` and is testable without a DOM.

---

## Parallax Cloud System

Two named layers scroll at different speeds to create depth:

| Layer | Speed | Alpha range |
|---|---|---|
| CLOUD_LAYER_BACKGROUND | 20 px/s | 0.30 – 0.50 |
| CLOUD_LAYER_FOREGROUND | 50 px/s | 0.45 – 0.65 |

Both speeds satisfy `CLOUD_SPEED_BACKGROUND < CLOUD_SPEED_FOREGROUND < PIPE_SPEED_INITIAL (200)`.

**Wrap-around logic:** Each frame, if `cloud.x + cloud.width < 0`, the cloud is repositioned to a random `x` in the range `[LOGICAL_WIDTH, LOGICAL_WIDTH + 200]` with a new random `y`, `alpha`, and blob layout. This prevents a visible "teleport wall" of clouds appearing simultaneously.

Clouds are pre-seeded at game init with staggered x positions so the canvas is never empty.

Each cloud shape is rendered as 3–5 overlapping ellipses with randomised radii stored in `blobs[]`. The blobs are computed once at spawn and reused every frame.

---

## Particle System

The particle system uses an **object pool** of size `PARTICLE_COUNT_MAX` to avoid per-frame allocations.

**Spawn (per frame in Playing_State, 1–2 particles):**

```js
particle.active = true;
particle.x = kiro.x + randomOffset(-4, 4);
particle.y = kiro.y + randomOffset(-4, 4);
particle.vx = randomFloat(-30, -10);       // slight left drift
particle.vy = kiro.vy * 0.2 + randomFloat(-20, 20); // inherit fraction of Kiro's vertical motion
particle.life = particle.maxLife = PARTICLE_LIFETIME;
particle.size = randomFloat(2, 5);
```

**Update (per particle per frame):**

```js
particle.x += particle.vx * dt;
particle.y += particle.vy * dt;
particle.life -= dt * 1000;
if (particle.life <= 0) particle.active = false;
```

**Render:** Each active particle is drawn as a small filled circle with `alpha = particle.life / particle.maxLife`, consistent with the semi-transparent sketchy aesthetic.

---

## Screen Shake

Screen shake is applied as a canvas transform offset during the `SHAKE_DURATION` (350 ms) following a collision.

```js
// In renderer.render(), after applying scale/letterbox:
if (shake.active) {
  const t = shake.remaining / SHAKE_DURATION;          // 1→0 decay
  const mag = SHAKE_MAGNITUDE * t;
  ctx.translate(
    randomFloat(-mag, mag),
    randomFloat(-mag, mag)
  );
  shake.remaining -= dt;
  if (shake.remaining <= 0) shake.active = false;
}
```

The shake offset is recalculated every frame (true random jitter), creating a rattling effect that decays as `remaining` approaches 0. The game-over overlay is drawn *after* the shake transform so it appears stable on-screen.

---

## Score Pop-up

A `ScorePopup` object is created each time the score increments:

```js
popup = { x: kiro.x, y: LOGICAL_HEIGHT - SCORE_BAR_HEIGHT - 20, life: SCORE_POPUP_DURATION };
```

Each frame:
```js
popup.y -= 40 * dt;          // float upward
popup.life -= dt * 1000;
alpha = popup.life / SCORE_POPUP_DURATION;
ctx.globalAlpha = alpha;
ctx.fillText('+1', popup.x, popup.y);
ctx.globalAlpha = 1;
```

Multiple pop-ups can be active simultaneously (e.g., fast scoring near max difficulty).

---

## Audio

Audio uses the **`HTMLAudioElement` clone-for-overlap** pattern, which requires no Web Audio API and works without a user gesture after the first interaction has already occurred:

```js
function playSound(audioEl) {
  if (!audioEl) return;  // null-safe: asset may have failed to load
  const clone = audioEl.cloneNode(true);
  clone.play().catch(() => {});  // swallow autoplay policy errors silently
}
```

`game_over.wav` is played as a single instance (no overlap needed). `jump.wav` is cloned on each flap. The scoring sound reuses `jump.wav` with `clone.playbackRate = 1.4` for a distinct higher pitch.

Background music (when the asset is present) uses a single `<audio loop>` element managed by `AudioManager.startMusic()` / `stopMusic()`.

---

## localStorage Persistence

```js
const HS_KEY = 'flappyKiroHigh';

// Read on init
const stored = localStorage.getItem(HS_KEY);
this.highScore = stored ? parseInt(stored, 10) : 0;

// Write when beaten
if (this.score > this.highScore) {
  this.highScore = this.score;
  try {
    localStorage.setItem(HS_KEY, String(this.highScore));
  } catch (e) {
    // Quota exceeded or private-browsing restriction — silently continue
  }
}
```

The `try/catch` around `setItem` handles Safari Private Browsing where `localStorage` is available but throws on writes.

---

## Error Handling

| Scenario | Handling |
|---|---|
| Asset image fails to load | `console.error` the URL; `assets.ghosty = null`; renderer skips `drawImage`, draws a fallback white rectangle |
| Asset audio fails to load | `console.error`; `assets.jump = null`; AudioManager no-ops on null checks |
| `localStorage` unavailable (read) | `catch` → default `highScore = 0` |
| `localStorage` full (write) | `catch` → silently continue, in-memory value still correct |
| `requestAnimationFrame` large gap (tab hidden) | `dt` capped at `MAX_DELTA_TIME`; no tunnelling |
| Transition to invalid state | `StateMachine.transition()` throws `Error`; caught in main loop, logged |

---

## Testing Strategy

### Unit Tests (example-based)

- Physics pure functions: `applyGravity`, `applyFlap`, `integratePosition`, `computeRotation`
- Collision detection: `aabbOverlap`, `testKiroPipes`, `testKiroBoundaries`
- Score logic: increment, high score update, localStorage read/write
- State machine: valid transitions succeed, invalid transitions throw
- Obstacle spawn/despawn: gap centre clamp, pipe removal at left edge

### Property-Based Tests

See **Correctness Properties** section below. A property-based testing library (e.g., [fast-check](https://github.com/dubzzz/fast-check) for JavaScript) will be used. Each property test runs a minimum of **100 iterations**.

Tag format for each property test:

```
// Feature: flappy-kiro, Property N: <property text>
```

### Integration / Smoke Tests

- Full game loop renders one frame without throwing (smoke test).
- `localStorage` high score round-trip in a real browser environment.
- Asset loading with a missing file produces a console error and does not crash.

### What is NOT property-tested

- Canvas rendering output (visual regression or snapshot approach instead).
- Audio playback (mock-based unit tests asserting `.play()` was called).
- `localStorage` persistence (example-based integration test).


---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Property-based testing is appropriate for Flappy Kiro because its core logic (physics, collision, scoring, obstacle management) consists of pure functions whose correctness holds universally across a wide input space. A library such as [fast-check](https://github.com/dubzzz/fast-check) will be used. Each property test runs a minimum of **100 iterations**.

Tag format:
```
// Feature: flappy-kiro, Property N: <property text>
```

---

### Property 1: Viewport scale preserves aspect ratio

*For any* browser viewport width and height (both positive), the scale factor computed by the Renderer SHALL produce a canvas that fits within the viewport and preserves the 480:640 aspect ratio (i.e., `scaledWidth / scaledHeight ≈ 480 / 640` and `scaledWidth ≤ viewportWidth` and `scaledHeight ≤ viewportHeight`).

**Validates: Requirements 1.7**

---

### Property 2: Gravity integration is exact

*For any* initial vertical velocity `vy` and any valid delta time `dt` (0 < dt ≤ MAX_DELTA_TIME ms), after one call to `applyGravity(kiro, dt)`, the resulting velocity SHALL equal `vy + GRAVITY * (dt / 1000)` before terminal-velocity clamping.

**Validates: Requirements 2.4**

---

### Property 3: Terminal velocity is never exceeded

*For any* initial velocity `vy` (including values already above TERMINAL_VELOCITY) and any valid `dt`, after one physics step (gravity + clamp), the resulting `kiro.vy` SHALL satisfy `kiro.vy ≤ TERMINAL_VELOCITY`.

**Validates: Requirements 2.6**

---

### Property 4: Position integration is exact

*For any* position `y`, velocity `vy`, and valid `dt`, after one call to `integratePosition(kiro, dt)`, the resulting `kiro.y` SHALL equal `y + vy * (dt / 1000)`. Position changes ONLY via this integration (no teleportation).

**Validates: Requirements 2.7, 2.9**

---

### Property 5: Delta-time cap prevents physics blow-up

*For any* elapsed time `rawDt` (including arbitrarily large values simulating tab-hidden scenarios), the `dt` value used in physics SHALL satisfy `dt ≤ MAX_DELTA_TIME`. The resulting position delta SHALL never exceed `TERMINAL_VELOCITY * (MAX_DELTA_TIME / 1000)` pixels in a single frame.

**Validates: Requirements 2.8, 11.3, 11.4**

---

### Property 6: Flap overrides velocity unconditionally

*For any* initial `kiro.vy` (positive, negative, or zero), after `applyFlap(kiro)`, the resulting `kiro.vy` SHALL equal exactly `FLAP_VELOCITY`, regardless of the previous value.

**Validates: Requirements 2.5**

---

### Property 7: Sprite rotation direction matches velocity sign

*For any* vertical velocity `vy`, `computeRotation(vy)` SHALL return a value with the same sign as `vy` (negative → nose-up; positive → nose-down), and the absolute value SHALL be bounded by `MAX_ROTATION_ANGLE`.

**Validates: Requirements 2.10**

---

### Property 8: Input in non-Playing states does not mutate physics

*For any* flap event received while the State_Machine is in Start_State or Game_Over_State, Kiro's `vy` SHALL remain unchanged after the event is processed.

**Validates: Requirements 3.6**

---

### Property 9: Held key does not produce multiple flaps

*For any* sequence of keydown events for the same key code without an intervening keyup, the Input_Handler SHALL dispatch at most one Flap_Action for that unbroken hold sequence.

**Validates: Requirements 3.3**

---

### Property 10: Pipe gap is always within safe spawn bounds

*For any* spawned PipePair, the gap vertical centre `gapY` SHALL satisfy:
- `gapY - gapSize / 2 ≥ PIPE_CAP_HEIGHT` (gap top clears the canvas top)
- `gapY + gapSize / 2 ≤ LOGICAL_HEIGHT - SCORE_BAR_HEIGHT - PIPE_CAP_HEIGHT` (gap bottom clears the Score_Bar)

*For all* randomly generated spawn positions.

**Validates: Requirements 4.7**

---

### Property 11: Pipe movement is proportional to speed and dt

*For any* pipe at position `x`, pipe speed `s`, and valid `dt`, after one `obstacleManager.update(dt)` call, the pipe's new `x` SHALL equal `x - s * (dt / 1000)`.

**Validates: Requirements 4.8**

---

### Property 12: PIPE_SPEED never exceeds MAX_PIPE_SPEED

*For any* starting pipe speed and any number of difficulty threshold crossings, the resulting `pipeSpeed` value tracked by the Obstacle_Manager SHALL always satisfy `pipeSpeed ≤ MAX_PIPE_SPEED`.

**Validates: Requirements 4.11**

---

### Property 13: GAP_SIZE never falls below MIN_GAP_SIZE

*For any* starting gap size and any number of difficulty threshold crossings, the resulting `gapSize` value tracked by the Obstacle_Manager SHALL always satisfy `gapSize ≥ MIN_GAP_SIZE`.

**Validates: Requirements 4.12**

---

### Property 14: AABB overlap is symmetric and geometrically correct

*For any* two rectangles `a` and `b`, `aabbOverlap(a, b)` SHALL return true if and only if they geometrically intersect (non-zero intersection area), and the result SHALL be symmetric: `aabbOverlap(a, b) === aabbOverlap(b, a)`.

**Validates: Requirements 5.1, 5.2**

---

### Property 15: Score is strictly monotonically non-decreasing during play

*For any* sequence of `checkPassedPipes` calls during Playing_State, the current score SHALL never decrease. Each Pipe_Pair SHALL be scored at most once (the `scored` flag prevents double-counting).

**Validates: Requirements 6.1**

---

### Property 16: High score is always ≥ current score

*For any* sequence of score increments, the high score SHALL always satisfy `highScore ≥ score`. After each increment, if `score > highScore`, then `highScore` is updated to equal `score` immediately.

**Validates: Requirements 6.4**

---

### Property 17: Score bar text contains current score and high score values

*For any* integer `score` and `highScore` (both ≥ 0), the rendered Score_Bar text SHALL contain the substring `"Score: " + score` and `"High: " + highScore`.

**Validates: Requirements 6.5**

---

### Property 18: Cloud movement is proportional to layer speed and dt

*For any* cloud at position `x`, layer speed `s`, and valid `dt`, after one `cloudSystem.update(dt)` call, the cloud's new `x` SHALL equal `x - s * (dt / 1000)`.

**Validates: Requirements 8.6, 8.7**

---

### Property 19: Off-screen clouds are repositioned beyond the right edge

*For any* cloud where `x + width < 0` after a movement update, the cloud SHALL be repositioned such that its new `x ≥ LOGICAL_WIDTH`.

**Validates: Requirements 8.8**

---

### Property 20: Particle positions start near Kiro

*For any* `spawn(kiroX, kiroY, kiroVy)` call, the spawned particle's initial `x` and `y` SHALL each be within 10 pixels of the corresponding Kiro coordinate.

**Validates: Requirements 9.8**

---

### Property 21: Particles become inactive after their lifetime elapses

*For any* particle with `maxLife` milliseconds, after a total elapsed time of `≥ maxLife` ms has been passed to `particleSystem.update(dt)` in one or more calls, the particle SHALL be marked `active = false`.

**Validates: Requirements 9.10**

---

### Property 22: State machine rejects all undefined transitions

*For any* (fromState, toState) pair that is NOT one of `(Start → Playing)`, `(Playing → GameOver)`, `(GameOver → Start)`, calling `stateMachine.transition(toState)` SHALL throw an error (or return a failure) without mutating the current state.

**Validates: Requirements 10.6**

