---
inclusion: auto
---

# Game Architecture Standards — Flappy Kiro

Third steering file in the set. Companion to `coding-standards.md` and
`canvas-and-collision.md`. Covers the modular system boundaries, event
handling patterns, and state management rules that govern how all modules
in `js/` fit together.

Follow these patterns exactly when generating or modifying any game module.

---

## 1. Module Boundaries and Responsibilities

The architecture is a **hub-and-spoke** model. `game.js` is the hub.
Every other module is a spoke. Spokes never talk to each other.

```
                    config.js
                       │
       ┌───────────────┼───────────────────────┐
       │               │                       │
   assets.js       input.js              renderer.js
       │               │                       │
       └───────────────┤                       │
                   game.js ───────────────────►│
                       │                       │
       ┌───────────────┼───────────────────────┤
       │       │       │       │       │       │
  physics.js  obs. collision  score  audio  clouds
            .js    .js      .js    .js    .js
                                           particles.js
```

### Hard Rules

1. **No spoke imports another spoke.** `physics.js` must not import from `obstacles.js`. `renderer.js` must not import from `score.js`. All data flows through `game.js`.
2. **The only shared import is `config.js`.** Every module may import named constants from `js/config.js`. Nothing else is shared.
3. **Spokes are stateless modules.** They export factory functions and pure operation functions. All state lives in objects created by factory functions and owned by `game.js`.
4. **`game.js` owns all state objects** and assembles `RenderState` each frame to pass to `renderer.js`.

### Module Responsibility Summary

| Module | Creates | Operates on | Must NOT |
|--------|---------|-------------|----------|
| `config.js` | Exports constants | — | Import from any other module |
| `assets.js` | Asset handles | HTMLImageElement, HTMLAudioElement | Touch game state |
| `game.js` | All state objects | Orchestrates every subsystem | Contain drawing logic |
| `physics.js` | `KiroState` | `KiroState` | Know about pipes or canvas |
| `input.js` | `InputHandler` | DOM events | Call game logic directly |
| `obstacles.js` | `ObstacleManager` | `PipePair[]` | Know about Kiro position |
| `collision.js` | Nothing (pure fns) | `KiroState`, `PipePair[]` | Trigger state transitions |
| `score.js` | `ScoreManager` | score, highScore, localStorage | Render anything |
| `audio.js` | `AudioManager` | HTMLAudioElement | Know about game state |
| `particles.js` | `ParticleSystem` | `Particle[]` pool | Know about pipes |
| `clouds.js` | `CloudSystem` | `Cloud[]` arrays | Know about Kiro |
| `renderer.js` | `Renderer` | `RenderState` (read-only) | Mutate any state object |

---

## 2. State Object Ownership

`game.js` creates and holds references to all state objects. It passes them
to subsystem functions as arguments. No subsystem stores a reference to another
subsystem's state.

```js
// game.js — owns everything
const kiro          = physics.createKiroState(LOGICAL_WIDTH * 0.25, LOGICAL_HEIGHT * 0.45);
const obstacleManager = obstacles.createObstacleManager();
const scoreManager  = score.createScoreManager();
const audioManager  = audio.createAudioManager(assets);
const particleSystem= particles.createParticleSystem(100);
const cloudSystem   = clouds.createCloudSystem();
const renderer      = renderer.createRenderer(canvas);
const inputHandler  = input.createInputHandler(onFlap);

let gameState = GameState.START;
```

### RenderState Assembly

`game.js` assembles a plain `RenderState` object each frame. The renderer
receives a snapshot — it must not mutate anything in it.

```js
function buildRenderState() {
  return {
    gameState,
    kiro,                                         // renderer reads x, y, rotation
    pipes:     obstacleManager.pipes,             // renderer reads for drawing
    particles: particles.getActiveParticles(particleSystem),
    clouds:    { background: cloudSystem.background, foreground: cloudSystem.foreground },
    score:     score.getScore(scoreManager),
    highScore: score.getHighScore(scoreManager),
    assets,
    timestamp: performance.now(),                 // for time-based effects
  };
}
```

`RenderState` is a **shallow snapshot assembled per frame**. Never cache it.
Never store it across frames.

---

## 3. State Machine

### States

```js
const GameState = Object.freeze({
  START:     'start',
  PLAYING:   'playing',
  GAME_OVER: 'game-over',
});
```

Use `Object.freeze` so state values cannot be accidentally mutated.

### Permitted Transitions

```
START     ──[flap input]──► PLAYING
PLAYING   ──[collision]───► GAME_OVER
GAME_OVER ──[flap input]──► START
```

No other transitions are permitted. Enforce with an explicit transition function:

```js
function transitionTo(newState) {
  const allowed = {
    [GameState.START]:     [GameState.PLAYING],
    [GameState.PLAYING]:   [GameState.GAME_OVER],
    [GameState.GAME_OVER]: [GameState.START],
  };

  if (!allowed[gameState].includes(newState)) {
    console.error(`Invalid transition: ${gameState} → ${newState}`);
    return;
  }

  gameState = newState;
  onStateEnter(newState);
}
```

### State Entry Actions

```js
function onStateEnter(state) {
  switch (state) {
    case GameState.PLAYING:
      obstacles.resetObstacles(obstacleManager);
      score.resetScore(scoreManager);
      physics.resetKiro(kiro);
      particles.clearParticles(particleSystem);
      audio.startMusic(audioManager);
      break;

    case GameState.GAME_OVER:
      audio.stopMusic(audioManager);
      audio.playGameOver(audioManager);
      renderer.startScreenShake(renderer, performance.now());
      break;

    case GameState.START:
      // No-op — state was reset in PLAYING entry on the previous cycle
      break;
  }
}
```

**Rule:** All side effects of a state transition live in `onStateEnter`.
Never spread transition side effects across unrelated code paths.

---

## 4. Event Handling Patterns

### Input Handler — Callback Injection

`input.js` does not know what the flap action *does*. It only fires a callback.
The callback is injected by `game.js` at construction time.

```js
// input.js — knows nothing about game logic
export function createInputHandler(onFlap) {
  let spaceDown = false;

  function onKeyDown(e) {
    if (e.code === 'Space' && !spaceDown) {
      spaceDown = true;
      onFlap();
    }
  }
  function onKeyUp(e) {
    if (e.code === 'Space') spaceDown = false;
  }
  function onClick() { onFlap(); }
  function onTouchStart(e) {
    e.preventDefault();
    onFlap();
  }

  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup',   onKeyUp);
  canvas.addEventListener('click',      onClick);
  canvas.addEventListener('touchstart', onTouchStart, { passive: false });

  return {
    destroy() {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup',   onKeyUp);
      canvas.removeEventListener('click',      onClick);
      canvas.removeEventListener('touchstart', onTouchStart);
    },
  };
}
```

```js
// game.js — injects the callback, decides what flap does
const inputHandler = input.createInputHandler(function onFlap() {
  if (gameState === GameState.START || gameState === GameState.GAME_OVER) {
    transitionTo(GameState.PLAYING);
    return;
  }
  if (gameState === GameState.PLAYING) {
    physics.applyFlap(kiro);
    audio.playJump(audioManager);
  }
});
```

**Rule:** Input modules fire callbacks. They never call game logic directly.
All game-logic decisions in response to input live in `game.js`.

### Score Callback

Scoring is detected in `obstacles.js` via `checkScoring`, which fires a
callback rather than calling `scoreManager` directly:

```js
// In game loop — game.js
obstacles.checkScoring(obstacleManager.pipes, kiro.x, function onScore() {
  score.incrementScore(scoreManager);
  audio.playScore(audioManager);
  renderer.addScorePopup(renderer, kiro.x, kiro.y - 30);

  const changed = obstacles.applyDifficulty(obstacleManager, score.getScore(scoreManager));
  if (changed) renderer.triggerDifficultyFlash(renderer);
});
```

### Difficulty Callback

`applyDifficulty` returns a boolean rather than calling the renderer directly:

```js
// obstacles.js — returns true/false, no side effects on external systems
export function applyDifficulty(manager, currentScore) {
  const thresholds = DIFFICULTY_THRESHOLDS;
  while (
    manager.nextDifficultyIndex < thresholds.length &&
    currentScore >= thresholds[manager.nextDifficultyIndex]
  ) {
    manager.currentPipeSpeed = Math.min(
      manager.currentPipeSpeed + PIPE_SPEED_INCREMENT,
      MAX_PIPE_SPEED
    );
    manager.currentGapSize = Math.max(
      manager.currentGapSize - GAP_SIZE_DECREMENT,
      MIN_GAP_SIZE
    );
    manager.nextDifficultyIndex++;
    return true;  // signal: difficulty changed this frame
  }
  return false;
}
```

**Rule:** When a subsystem needs to trigger an action in another subsystem,
it returns a signal value. `game.js` reads the signal and dispatches the
action. Subsystems never call each other.

---

## 5. Reset Sequence

When transitioning to `PLAYING` (on start or restart), reset must happen in
this exact order to avoid one-frame glitches:

```js
// Correct order — called from onStateEnter(GameState.PLAYING)
1. obstacles.resetObstacles(obstacleManager)   // clear pipes, reset speed/gap
2. score.resetScore(scoreManager)              // current score → 0
3. physics.resetKiro(kiro)                     // position + velocity reset
4. particles.clearParticles(particleSystem)    // remove leftover particles
5. audio.startMusic(audioManager)              // begin background music
```

**Why this order:**
- Pipes must be cleared before Kiro is repositioned (no one-frame collision on reset)
- Score resets before difficulty is re-evaluated (difficulty reads score)
- Particles clear after Kiro resets (particles reference Kiro position)
- Music starts last (browser autoplay requires prior user interaction — by this
  point the user has tapped/clicked, satisfying the gesture requirement)

---

## 6. Factory Function Contracts

Every module that manages state exposes a `create*` factory function.
The returned object is a plain JavaScript object — not a class instance.

### Required Shape

```js
// Every factory function returns a plain object
export function createObstacleManager() {
  return {
    pipes: [],                              // mutable array owned by this manager
    currentPipeSpeed: PIPE_SPEED,
    currentGapSize:   GAP_SIZE,
    nextDifficultyIndex: 0,
    _spawnTimer: 0,                         // underscore prefix = internal detail
  };
}
```

### Internal vs Public Fields

- Fields prefixed with `_` are internal implementation details. External code
  (including `game.js`) must not read or write them directly.
- Fields without `_` prefix are public and may be read by `game.js` to assemble
  `RenderState` (e.g. `obstacleManager.pipes`).
- `game.js` must not mutate public fields directly — mutations go through
  the module's operation functions.

```js
// CORRECT — mutation via operation function
obstacles.resetObstacles(obstacleManager);

// WRONG — direct mutation bypasses encapsulation
obstacleManager.pipes = [];
obstacleManager.currentPipeSpeed = PIPE_SPEED;
```

---

## 7. Asset Loading Pattern

Assets are loaded asynchronously before the game loop starts.
`game.js` awaits `loadAssets()` before calling `startLoop()`.

```js
// game.js — top-level initialisation
async function init() {
  const config = await loadConfig();        // config.js — fetch + validate config.json
  const assets = await loadAssets(config);  // assets.js — preload images + audio

  // Construct all subsystems with loaded assets
  const audioManager = audio.createAudioManager(assets);
  // ... other subsystems ...

  startLoop();  // begin rAF loop only after all assets are ready
}

init().catch(err => {
  console.error('Game failed to initialise:', err);
  // Show a static error message on the canvas or in the DOM
});
```

`loadAssets` uses `Promise.allSettled` so a single failed asset does not block
the entire game:

```js
// assets.js
export async function loadAssets() {
  const results = await Promise.allSettled([
    loadImage('assets/ghosty.png'),
    loadAudio('assets/jump.wav'),
    loadAudio('assets/game_over.wav'),
    loadAudio('assets/music.mp3'),          // optional — may 404
  ]);

  return {
    kiroSprite:     results[0].status === 'fulfilled' ? results[0].value : null,
    jumpSound:      results[1].status === 'fulfilled' ? results[1].value : null,
    gameOverSound:  results[2].status === 'fulfilled' ? results[2].value : null,
    music:          results[3].status === 'fulfilled' ? results[3].value : null,
  };
}
```

Null assets are handled defensively in each consumer — never assumed non-null.

---

## 8. config.js Loading Pattern

`config.js` fetches `game-config.json` at startup, validates required keys,
and re-exports named constants. It must be the first async operation in `init()`.

```js
// config.js
const REQUIRED_KEYS = [
  'GRAVITY', 'FLAP_VELOCITY', 'TERMINAL_VELOCITY',
  'PIPE_SPEED', 'PIPE_SPEED_INCREMENT', 'MAX_PIPE_SPEED',
  'PIPE_SPACING', 'GAP_SIZE', 'MIN_GAP_SIZE', 'GAP_SIZE_DECREMENT',
  'DIFFICULTY_THRESHOLDS',
  'CLOUD_SPEED_BACKGROUND', 'CLOUD_SPEED_FOREGROUND',
  'CLOUD_COUNT_BACKGROUND', 'CLOUD_COUNT_FOREGROUND',
  'LOGICAL_WIDTH', 'LOGICAL_HEIGHT', 'SCORE_BAR_HEIGHT',
  'MAX_DELTA_TIME', 'KIRO_SPRITE_SIZE', 'KIRO_HITBOX_RADIUS',
  'PIPE_WIDTH', 'PIPE_CAP_WIDTH', 'PIPE_CAP_HEIGHT',
  'SCREEN_SHAKE_DURATION', 'SCREEN_SHAKE_MAGNITUDE',
  'SCORE_POPUP_DURATION', 'PARTICLE_LIFETIME',
  'PARTICLES_PER_FRAME', 'PARTICLE_SPEED',
];

let _config = null;

export async function loadConfig() {
  const response = await fetch('game-config.json');
  if (!response.ok) throw new Error(`Failed to load game-config.json: ${response.status}`);
  _config = await response.json();

  const missing = REQUIRED_KEYS.filter(k => !(_config.hasOwnProperty(k)));
  if (missing.length > 0) {
    throw new Error(`game-config.json is missing required keys: ${missing.join(', ')}`);
  }
  return _config;
}

// Named exports — modules import these, not the raw _config object
export const getConfig = () => _config;

// Re-exported constants (populated after loadConfig() resolves)
export let GRAVITY, FLAP_VELOCITY, TERMINAL_VELOCITY;
// ... all other constants ...

// Called internally after loadConfig() resolves to populate exports
export function _applyConfig(cfg) {
  GRAVITY            = cfg.GRAVITY;
  FLAP_VELOCITY      = cfg.FLAP_VELOCITY;
  TERMINAL_VELOCITY  = cfg.TERMINAL_VELOCITY;
  // ... all other constants ...
}
```

**Alternative — simpler synchronous approach** if fetch timing is a concern:
Inline `game-config.json` values as a `<script>` tag in `index.html` and
export them directly from `config.js` without a fetch. Only use this if the
async loading approach causes test or browser compatibility issues.

---

## 9. Testing Architecture

### Test File Layout

```
tests/
  physics.test.js        mirrors js/physics.js
  collision.test.js      mirrors js/collision.js
  obstacles.test.js      mirrors js/obstacles.js
  score.test.js          mirrors js/score.js
  state-machine.test.js  tests transition logic in game.js
```

### What to Test vs Skip

| Module | Test type | Rationale |
|--------|-----------|-----------|
| `physics.js` | PBT + unit | Pure math — high PBT value |
| `collision.js` | PBT + unit | Pure geometry — high PBT value |
| `obstacles.js` | PBT + unit | Difficulty bounds, spawn range |
| `score.js` | Unit | Simple counters, localStorage mock |
| `game.js` (state machine) | Unit | Finite transitions — enumerate all |
| `renderer.js` | None | Canvas drawing — not unit-testable |
| `audio.js` | None | Browser API — mock complexity not worth it |
| `assets.js` | None | Network I/O — integration test territory |
| `input.js` | None | DOM events — too shallow to PBT |

### State Machine Unit Test Pattern

Enumerate all valid and invalid transitions explicitly:

```js
// state-machine.test.js
const validTransitions = [
  ['start',     'flap',      'playing'],
  ['playing',   'collision', 'game-over'],
  ['game-over', 'flap',      'start'],
];

const invalidTransitions = [
  ['start',     'collision', 'start'],     // collision ignored in start state
  ['game-over', 'collision', 'game-over'], // collision ignored in game-over state
  ['playing',   'flap',      'playing'],   // flap does not change state in playing
];
```

### Mocking localStorage in Tests

```js
// Simple in-memory localStorage mock for score.test.js
const mockStorage = (() => {
  let store = {};
  return {
    getItem: k => store[k] ?? null,
    setItem: (k, v) => { store[k] = String(v); },
    clear:   ()     => { store = {}; },
  };
})();

// Inject before tests, restore after
beforeEach(() => { global.localStorage = mockStorage; mockStorage.clear(); });
```

---

## 10. Anti-Patterns — Never Do These

| Anti-pattern | Why it's wrong | Correct approach |
|---|---|---|
| Importing one spoke from another | Creates hidden coupling; breaks modular design | Route through `game.js` |
| Storing `gameState` inside a subsystem | State machine lives in `game.js` only | Pass state as parameter or use callback |
| Calling `renderer.draw*` from physics/obstacles | Renders should be declarative, not imperative calls scattered around | Return/mutate data; renderer reads it in `buildRenderState()` |
| `window.onload` instead of `<script type="module">` | Doesn't compose with ES6 modules | Use `<script type="module" src="js/game.js">` |
| Exporting mutable module-level variables | Shared mutable state across imports breaks isolation | Return state from factory functions; keep module scope clean |
| Using `async` inside the game loop | Breaks frame timing; introduces microtask interleaving | All async work completes before `startLoop()` |
| Direct DOM manipulation from subsystems | Couples game logic to HTML structure | All DOM interaction in `game.js` or `renderer.js` only |
| `console.log` in hot paths | Serialises to string every frame — measurable perf cost at 60fps | Use conditional debug flags; remove before shipping |
