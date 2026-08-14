---
inclusion: auto
---

# Coding Standards — Flappy Kiro

These standards apply to all JavaScript written for this project.
Kiro must follow them when generating or modifying any `.js` file.

---

## 1. Module Architecture

- Each subsystem is a **single ES6 module** (`js/*.js`). No module may import from another subsystem module — all cross-subsystem communication flows exclusively through `js/game.js`.
- The only shared import allowed across all modules is `js/config.js`.
- Modules export **factory functions** (e.g. `createPhysicsEngine()`) and **pure operation functions** (e.g. `applyGravity(state, dt)`). Do not export classes or singletons.
- No module-level mutable state. All state lives in objects returned by factory functions and passed explicitly to operation functions.

```js
// CORRECT — factory + pure functions
export function createKiroState(x, y) {
  return { x, y, vy: 0, rotation: 0 };
}
export function applyGravity(kiro, dt) {
  kiro.vy = Math.min(kiro.vy + GRAVITY * dt, TERMINAL_VELOCITY);
}

// WRONG — class with internal state
export class PhysicsEngine {
  constructor() { this.kiro = { x: 0, y: 0 }; }  // hidden state
}
```

---

## 2. Naming Conventions

### Files
| Item | Convention | Example |
|------|-----------|---------|
| Module files | `kebab-case.js` | `obstacles.js`, `audio.js` |
| Config data | `kebab-case.json` | `game-config.json` |
| Reference docs | `kebab-case.md` | `ghosty-sprites.md` |

### JavaScript Identifiers
| Item | Convention | Example |
|------|-----------|---------|
| Variables & parameters | `camelCase` | `pipeSpeed`, `deltaTime` |
| Functions | `camelCase`, verb-first | `applyGravity()`, `spawnPipe()` |
| Factory functions | `camelCase`, `create`-prefix | `createCloudSystem()` |
| Constants (config) | `SCREAMING_SNAKE_CASE` | `GRAVITY`, `PIPE_SPEED` |
| Local constants | `camelCase` | `const maxDt = 0.1` |
| State objects | `camelCase`, noun | `kiroState`, `obstacleManager` |
| GameState enum values | `SCREAMING_SNAKE_CASE` | `GameState.PLAYING` |
| Boolean variables | `camelCase`, `is`/`has`/`can` prefix | `isPlaying`, `hasScored` |

### Do Not Use
- Single-letter variables except loop counters (`i`, `j`) and math (`dx`, `dy`)
- Abbreviations that obscure meaning (`mgr` → `manager`, `sys` → `system`)
- Hungarian notation (`strName`, `bFlag`)

---

## 3. Constants and Configuration

- **All numerical game parameters** must come from `game-config.json` via `js/config.js`. No raw magic numbers in game logic.
- Import only the constants you need — named imports only, no namespace imports.

```js
// CORRECT
import { GRAVITY, FLAP_VELOCITY, TERMINAL_VELOCITY } from './config.js';

// WRONG — magic number
kiro.vy += 800 * dt;

// WRONG — namespace import hides dependencies
import * as C from './config.js';
```

- Non-tunable local constants (e.g. array indices, string keys) are fine as inline literals or `const` declarations at the top of the function.

---

## 4. Game Loop Patterns

### Delta-Time Integration
Always receive `dt` in **seconds** (not milliseconds). Cap it before use.

```js
// In game.js — cap once before distributing to subsystems
const dt = Math.min((timestamp - lastTime) / 1000, MAX_DELTA_TIME / 1000);
```

Never re-cap inside subsystem functions — the cap is applied once upstream.

### State-Gated Updates
Use a single state check in the game loop, not scattered checks inside subsystems.

```js
// CORRECT — gating in game.js
if (gameState === GameState.PLAYING) {
  applyGravity(kiroState, dt);
  updateObstacles(obstacleManager, dt);
  updateClouds(cloudSystem, dt);
  updateParticles(particleSystem, dt);
  if (checkCollision(kiroState, obstacleManager.pipes)) {
    transitionTo(GameState.GAME_OVER);
  }
}
render(renderer, buildRenderState());

// WRONG — each subsystem guards its own state
export function applyGravity(kiro, dt, gameState) {  // don't pass state here
  if (gameState !== 'playing') return;
}
```

### requestAnimationFrame
The game loop must use `requestAnimationFrame` exclusively. No `setInterval`, no `setTimeout` for frame scheduling.

```js
function gameLoop(timestamp) {
  const dt = Math.min((timestamp - lastTimestamp) / 1000, MAX_DELTA_TIME / 1000);
  lastTimestamp = timestamp;
  update(dt);
  render();
  requestAnimationFrame(gameLoop);
}
requestAnimationFrame(gameLoop);
```

---

## 5. Rendering Conventions

### Layer Order (back to front — never deviate)
1. Background texture
2. Background clouds (CLOUD_LAYER_BACKGROUND)
3. Foreground clouds (CLOUD_LAYER_FOREGROUND)
4. Pipes (body + caps)
5. Kiro sprite (rotated)
6. Particles
7. Score bar
8. State overlays (start / game-over panels)

### Canvas Context Rules
- Always `ctx.save()` / `ctx.restore()` around any transform (translate, rotate, scale).
- Set `ctx.imageSmoothingEnabled = false` once after canvas creation; do not set it per frame.
- Use `ctx.globalAlpha` sparingly — prefer setting alpha in `ctx.fillStyle` via `rgba()` or `hsla()` to avoid affecting unintended elements.

```js
// CORRECT — scoped transform
ctx.save();
ctx.translate(kiro.x, kiro.y);
ctx.rotate(kiro.rotation * Math.PI / 180);
ctx.drawImage(sprite, -halfW, -halfH, KIRO_SPRITE_SIZE, KIRO_SPRITE_SIZE);
ctx.restore();

// CORRECT — alpha in style
ctx.fillStyle = `rgba(255, 255, 255, ${cloud.alpha})`;

// WRONG — global alpha leaks
ctx.globalAlpha = 0.5;
ctx.drawImage(sprite, x, y);
// (forgot to reset globalAlpha)
```

### Text Rendering
Set font and style before every text draw. Do not rely on inherited context state.

```js
ctx.font = 'bold 18px "Courier New", Courier, monospace';
ctx.fillStyle = '#F0F0F0';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText(`Score: ${score} | High: ${highScore}`, cx, cy);
```

---

## 6. Performance Guidelines

### Object Allocation
- **Never allocate objects inside the game loop** (no `new`, no `{}`, no `[]` per frame).
- Pre-allocate pools at initialisation and reuse slots. Dead pool members are identified by a sentinel value (e.g. `particle.life <= 0`).
- Prefer mutating existing state objects over creating new ones.

```js
// CORRECT — mutate in place
function applyGravity(kiro, dt) {
  kiro.vy = Math.min(kiro.vy + GRAVITY * dt, TERMINAL_VELOCITY);
  kiro.y += kiro.vy * dt;
}

// WRONG — new object per frame
function applyGravity(kiro, dt) {
  return { ...kiro, vy: kiro.vy + GRAVITY * dt };  // allocates every frame
}
```

### Array Operations
- Use `for` loops or `for...of` over arrays in hot paths — avoid `.forEach`, `.map`, `.filter`, `.reduce` inside the game loop (they allocate closures and intermediate arrays).
- Remove despawned pipes by swapping with the last element and popping, not by `splice` (which shifts the whole array).

```js
// CORRECT — swap-and-pop removal
function removePipe(pipes, index) {
  pipes[index] = pipes[pipes.length - 1];
  pipes.pop();
}

// WRONG — splice shifts entire array
pipes.splice(index, 1);
```

### DOM and Canvas
- Cache `canvas.getBoundingClientRect()` on resize events, not per mouse event.
- Do not read layout properties (`offsetWidth`, `getBoundingClientRect`) inside the render loop.
- Resize the canvas CSS dimensions only on `window.resize` events, not every frame.

### Audio
- Use `element.cloneNode(true).play()` for sounds that can overlap (flap, score).
- Wrap all `play()` calls in `try/catch` — browser autoplay policies throw synchronously.
- Do not create new `Audio` objects per sound event; clone from a preloaded source.

---

## 7. Error Handling

- Asset load failures must be caught and logged; they must never throw unhandled errors that crash the game loop.
- `localStorage` access must be wrapped in `try/catch` — it throws in private browsing on some browsers.
- Audio `play()` must be wrapped in `try/catch` — autoplay policy throws a `DOMException`.
- Do not swallow errors silently in non-audio, non-asset code — use `console.error` with a descriptive message.

```js
// CORRECT
function saveHighScore(score) {
  try {
    localStorage.setItem('flappyKiro_highScore', String(score));
  } catch (e) {
    console.error('Could not save high score to localStorage:', e);
  }
}
```

---

## 8. Code Style

- **Indentation:** 2 spaces. No tabs.
- **Quotes:** Single quotes for strings; template literals for interpolation.
- **Semicolons:** Always.
- **Line length:** Soft limit 100 characters.
- **Trailing commas:** Yes, in multi-line arrays and objects.
- **Equality:** Always `===` and `!==`. Never `==`.
- **Variable declarations:** `const` by default; `let` when reassignment is required; never `var`.
- **Arrow functions:** Use for callbacks and short expressions. Use named `function` declarations for exported functions and anything that appears in a stack trace.
- **Comments:** Write comments that explain *why*, not *what*. Code explains what; comments explain intent, tradeoffs, and non-obvious behaviour.

```js
// WRONG — restates the code
kiro.vy = FLAP_VELOCITY; // set vy to FLAP_VELOCITY

// CORRECT — explains intent
// Override any downward momentum immediately — consistent jump height
// regardless of how fast Kiro was falling feels fairer to the player.
kiro.vy = FLAP_VELOCITY;
```

---

## 9. Property-Based Testing

- PBT tests live in `tests/` and use [fast-check](https://github.com/dubzzz/fast-check).
- Each property test file mirrors its source module: `tests/physics.test.js` tests `js/physics.js`.
- Tag each property with a comment identifying the correctness property it validates:

```js
// Feature: flappy-kiro, Property 1: terminal velocity is an absolute upper bound
test('vy never exceeds TERMINAL_VELOCITY after any sequence of gravity steps', () => {
  fc.assert(fc.property(
    fc.float({ min: -2000, max: 2000 }),  // initial vy
    fc.array(fc.float({ min: 0.001, max: 0.1 }), { minLength: 1, maxLength: 100 }),  // dt sequence
    (initialVy, dtSequence) => {
      const kiro = { vy: initialVy, y: 320 };
      for (const dt of dtSequence) {
        applyGravity(kiro, dt);
      }
      return kiro.vy <= TERMINAL_VELOCITY;
    }
  ));
});
```

- Pure functions (physics, collision, scoring, difficulty) must have PBT coverage for all 11 correctness properties defined in `design.md`.
- UI rendering, audio, and asset loading are excluded from PBT.
