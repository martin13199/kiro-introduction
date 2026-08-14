---
inclusion: auto
---

# Game Mechanics — Flappy Kiro

Fourth steering file in the set. Companion to `coding-standards.md`,
`canvas-and-collision.md`, and `game-architecture.md`.

Covers the mechanics that have no dedicated home in the other files:
Ghosty movement physics, wall (pipe) generation and spawning algorithms,
the scoring system, parallax cloud movement, and the sprite animation
state machine. Follow these patterns exactly.

---

## 1. Ghosty Movement Physics

Physics values come from `game-config.json`. The canonical values are:

| Constant          | Value        | Unit       | Purpose                              |
|-------------------|--------------|------------|--------------------------------------|
| `GRAVITY`         | 800          | px/s²      | Downward acceleration per frame      |
| `FLAP_VELOCITY`   | −300         | px/s       | Upward velocity override on flap     |
| `TERMINAL_VELOCITY` | 600        | px/s       | Maximum downward speed (clamp floor) |
| `KIRO_HITBOX_RADIUS` | 12        | px         | Circular collision radius            |
| `KIRO_SPRITE_SIZE` | 40          | px         | Rendered size (scaled from 32×32)    |

### Integration Order (Semi-Implicit Euler)

Apply in this exact sequence each frame — order matters:

```js
// 1. Integrate velocity first
kiro.vy += GRAVITY * dt;

// 2. Clamp to terminal velocity (downward only — no upward cap)
if (kiro.vy > TERMINAL_VELOCITY) kiro.vy = TERMINAL_VELOCITY;

// 3. Integrate position using the already-updated velocity
kiro.y += kiro.vy * dt;

// 4. Update visual rotation (display only — not used in collision)
kiro.rotation = Math.max(-30, Math.min(90, (kiro.vy / TERMINAL_VELOCITY) * 90));
```

**Why velocity-first (semi-implicit)?** Integrating velocity before position
produces slightly more stable physics than classic Euler (position first) at the
same step size. It prevents the ghost drifting past obstacles at high dt values
without a smaller timestep.

**Rotation mapping:**
- `vy = FLAP_VELOCITY` (−300) → rotation ≈ −45° (nose up, capped at −30°)
- `vy = 0` → rotation = 0° (level)
- `vy = TERMINAL_VELOCITY` (600) → rotation = +90° (straight down)

### Flap Override

A flap **sets** velocity — it does not add to it:

```js
export function applyFlap(kiro) {
  // Override — not additive. Consistent jump height regardless of fall speed.
  kiro.vy = FLAP_VELOCITY;
}
```

Never write `kiro.vy += FLAP_VELOCITY` — that makes jump height depend on
how fast Kiro was already falling, which feels unpredictable.

### Spawn Position

On reset, Kiro spawns at:

```js
kiro.x  = LOGICAL_WIDTH  * 0.25;   // 120px — left quarter, fixed horizontal position
kiro.y  = LOGICAL_HEIGHT * 0.45;   // 288px — slightly above vertical centre
kiro.vy = 0;
kiro.rotation = 0;
```

Kiro's **horizontal position never changes** during gameplay. The world scrolls
right-to-left past a stationary Kiro.

---

## 2. Wall (Pipe) Generation Algorithm

### Pipe Pair Data Shape

```js
// Spawned by obstacles.js
{
  x:       number,   // left edge, starts at LOGICAL_WIDTH
  gapY:    number,   // vertical centre of the gap
  gapSize: number,   // current GAP_SIZE at time of spawn (snapshot)
  width:   PIPE_WIDTH,
  scored:  false,    // set true once Kiro passes the midline
}
```

`gapSize` is snapshotted at spawn time so a difficulty change mid-flight does
not retroactively resize an active pipe gap.

### Spawn Trigger

Spawn a new pipe pair when the rightmost active pipe's left edge has scrolled
far enough left:

```js
export function updateObstacles(manager, dt) {
  // Scroll all pipes
  for (const pipe of manager.pipes) {
    pipe.x -= manager.currentPipeSpeed * dt;
  }

  // Despawn pipes that have exited left edge
  for (let i = manager.pipes.length - 1; i >= 0; i--) {
    if (manager.pipes[i].x + PIPE_WIDTH < 0) {
      // Swap-and-pop — O(1) removal
      manager.pipes[i] = manager.pipes[manager.pipes.length - 1];
      manager.pipes.pop();
    }
  }

  // Spawn: trigger when the gap between rightmost pipe and right edge >= PIPE_SPACING
  const rightmostX = manager.pipes.length > 0
    ? Math.max(...manager.pipes.map(p => p.x))
    : -Infinity;

  if (LOGICAL_WIDTH - rightmostX >= PIPE_SPACING) {
    spawnPipe(manager);
  }
}
```

**Note on `Math.max(...pipes.map(...))`:** This is inside the update loop but
the pipe array is small (≤ 4 pipes at any time). For strict hot-path purity,
track `rightmostX` as a field on `manager` instead.

### Gap Positioning

The gap centre `gapY` is randomised within safe bounds each spawn:

```js
function spawnPipe(manager) {
  const halfGap  = manager.currentGapSize / 2;
  const margin   = PIPE_CAP_HEIGHT + halfGap + 10;  // 10px breathing room

  const minGapY  = margin;
  const maxGapY  = (LOGICAL_HEIGHT - SCORE_BAR_HEIGHT) - margin;

  const gapY = minGapY + Math.random() * (maxGapY - minGapY);

  manager.pipes.push({
    x:       LOGICAL_WIDTH,
    gapY:    gapY,
    gapSize: manager.currentGapSize,
    width:   PIPE_WIDTH,
    scored:  false,
  });
}
```

**Invariant:** The gap must always be fully reachable from any vertical position
Kiro can occupy. The `margin` calculation ensures the top of the gap is never
closer than `PIPE_CAP_HEIGHT + 10px` to the canvas top, and the bottom never
closer than that to the Score_Bar top.

### Difficulty Progression

Applied once per frame, after scoring, via `applyDifficulty`. Uses a threshold
index to ensure each threshold fires exactly once:

```js
export function applyDifficulty(manager, currentScore) {
  // DIFFICULTY_THRESHOLDS = [5, 10, 20, 35, 50]
  while (
    manager.nextDifficultyIndex < DIFFICULTY_THRESHOLDS.length &&
    currentScore >= DIFFICULTY_THRESHOLDS[manager.nextDifficultyIndex]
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
    return true;  // signals game.js to trigger difficulty flash
  }
  return false;
}
```

Difficulty constants from `game-config.json`:

| Constant              | Value | Effect                        |
|-----------------------|-------|-------------------------------|
| `PIPE_SPEED`          | 120   | Initial px/s                  |
| `PIPE_SPEED_INCREMENT`| 15    | Added per threshold            |
| `MAX_PIPE_SPEED`      | 320   | Hard ceiling                  |
| `GAP_SIZE`            | 140   | Initial gap height px          |
| `GAP_SIZE_DECREMENT`  | 8     | Subtracted per threshold       |
| `MIN_GAP_SIZE`        | 100   | Hard floor                    |
| `PIPE_SPACING`        | 350   | Horizontal distance between pairs |
| `DIFFICULTY_THRESHOLDS` | [5,10,20,35,50] | Score values that trigger changes |

### Reset

```js
export function resetObstacles(manager) {
  manager.pipes.length = 0;              // clear in-place — no new array allocation
  manager.currentPipeSpeed     = PIPE_SPEED;
  manager.currentGapSize       = GAP_SIZE;
  manager.nextDifficultyIndex  = 0;
}
```

Use `array.length = 0` to clear without allocating a new array.

---

## 3. Scoring System

### Pass Detection

Increment exactly once per pipe pair, regardless of frame rate:

```js
export function checkScoring(pipes, kiroX, onScore) {
  for (const pipe of pipes) {
    if (!pipe.scored && kiroX > pipe.x + pipe.width / 2) {
      pipe.scored = true;
      onScore();
    }
  }
}
```

`pipe.scored` is set before `onScore()` is called — no risk of double-fire if
`onScore` is slow or triggers a re-render synchronously.

### Score Manager

```js
export function createScoreManager() {
  const stored = readHighScore();
  return {
    current:   0,
    highScore: stored,
  };
}

export function incrementScore(manager) {
  manager.current++;
  if (manager.current > manager.highScore) {
    manager.highScore = manager.current;
    writeHighScore(manager.highScore);
  }
}

export function resetScore(manager) {
  manager.current = 0;
  // highScore is intentionally NOT reset
}

function readHighScore() {
  try {
    return parseInt(localStorage.getItem('flappyKiro_highScore') ?? '0', 10) || 0;
  } catch { return 0; }
}

function writeHighScore(value) {
  try {
    localStorage.setItem('flappyKiro_highScore', String(value));
  } catch { /* private browsing — high score lives in memory only */ }
}
```

**Key rules:**
- `highScore` is written to `localStorage` on every increment that beats it —
  not batched. The game is short; writes are infrequent.
- `parseInt(..., 10) || 0` guards against `NaN` from corrupted storage values.
- `resetScore` preserves `highScore` — this is intentional and must not be changed.

### Score Popup

Triggered by `game.js` immediately after `incrementScore`:

```js
// In game.js onScore callback
renderer.addScorePopup(rendererState, kiro.x, kiro.y - 30);
```

The popup object lives in the renderer's internal array:

```js
// renderer.js internal
function addScorePopup(state, x, y) {
  state._popups.push({ x, y, life: SCORE_POPUP_DURATION, maxLife: SCORE_POPUP_DURATION });
}

function updatePopups(state, dt) {
  const dtMs = dt * 1000;
  for (let i = state._popups.length - 1; i >= 0; i--) {
    state._popups[i].life -= dtMs;
    if (state._popups[i].life <= 0) {
      state._popups[i] = state._popups[state._popups.length - 1];
      state._popups.pop();
    }
  }
}

function drawPopups(ctx, state) {
  for (const popup of state._popups) {
    const alpha   = popup.life / popup.maxLife;
    const offsetY = (1 - alpha) * 20;   // floats upward 20px as it fades
    ctx.globalAlpha = alpha;
    ctx.font        = 'bold 16px "Courier New", Courier, monospace';
    ctx.fillStyle   = '#FFD700';
    ctx.textAlign   = 'center';
    ctx.fillText('+1', popup.x, popup.y - offsetY);
  }
  ctx.globalAlpha = 1.0;  // always restore
}
```

---

## 4. Parallax Cloud System

### Cloud Data Shape

```js
{
  x:     number,            // anchor x (leftmost blob edge reference)
  y:     number,            // anchor y
  layer: 'background' | 'foreground',
  speed: number,            // CLOUD_SPEED_BACKGROUND or CLOUD_SPEED_FOREGROUND
  alpha: number,            // 0.25–0.55 (set at spawn, constant thereafter)
  blobs: [                  // 3–5 ellipses per cloud
    { dx: number, dy: number, rx: number, ry: number }
  ],
}
```

### Initial Population

Clouds are spread across the canvas at init so there is no empty-sky frame:

```js
export function createCloudSystem() {
  const background = Array.from({ length: CLOUD_COUNT_BACKGROUND }, (_, i) => (
    spawnCloud('background', (i / CLOUD_COUNT_BACKGROUND) * LOGICAL_WIDTH)
  ));
  const foreground = Array.from({ length: CLOUD_COUNT_FOREGROUND }, (_, i) => (
    spawnCloud('foreground', (i / CLOUD_COUNT_FOREGROUND) * LOGICAL_WIDTH)
  ));
  return { background, foreground };
}
```

Passing a distributed `initialX` to `spawnCloud` instead of always spawning at
the right edge prevents the "all clouds arrive together" effect on game start.

### Spawn / Respawn

```js
function spawnCloud(layer, initialX) {
  const speed = layer === 'background' ? CLOUD_SPEED_BACKGROUND : CLOUD_SPEED_FOREGROUND;
  const blobCount = 3 + Math.floor(Math.random() * 3);   // 3–5 blobs

  return {
    x:     initialX ?? LOGICAL_WIDTH + Math.random() * 120,
    y:     20 + Math.random() * (LOGICAL_HEIGHT * 0.55),  // upper 55% of playfield
    layer,
    speed,
    alpha: 0.25 + Math.random() * 0.3,                   // 0.25–0.55
    blobs: Array.from({ length: blobCount }, () => ({
      dx: (Math.random() - 0.5) * 50,
      dy: (Math.random() - 0.5) * 18,
      rx: 18 + Math.random() * 28,                       // 18–46px horizontal radius
      ry: 10 + Math.random() * 14,                       // 10–24px vertical radius
    })),
  };
}
```

### Update (wrap-around)

```js
export function updateClouds(system, dt) {
  updateLayer(system.background, dt);
  updateLayer(system.foreground, dt);
}

function updateLayer(clouds, dt) {
  for (const cloud of clouds) {
    cloud.x -= cloud.speed * dt;

    // Compute the rightmost blob extent to know when cloud is fully off-screen
    const maxBlobRight = Math.max(...cloud.blobs.map(b => b.dx + b.rx));

    if (cloud.x + maxBlobRight < 0) {
      // Respawn at right edge — mutate in-place, no new object
      const fresh = spawnCloud(cloud.layer);
      cloud.x     = fresh.x;
      cloud.y     = fresh.y;
      cloud.alpha = fresh.alpha;
      cloud.blobs = fresh.blobs;
      // speed and layer are unchanged
    }
  }
}
```

**Why mutate in-place on respawn?** Avoids allocating a new cloud object and
keeps the pool size fixed. Only `blobs` (an array) gets a new allocation on
respawn — acceptable since respawns are infrequent (~once per 8–20 seconds).

### Speed Invariant

Must always hold:

```
CLOUD_SPEED_BACKGROUND (20) < CLOUD_SPEED_FOREGROUND (50) < PIPE_SPEED initial (120)
```

If `PIPE_SPEED` in `game-config.json` is lowered below 50, update the cloud
speeds proportionally to maintain the visual hierarchy.

---

## 5. Sprite Animation State Machine

Defined in `ghosty-sprites.md`. Implementation pattern for `js/physics.js`
(or a dedicated `js/animation.js` module):

### Animation State Shape

```js
// Stored on KiroState (or a companion animState object)
{
  state:      'idle' | 'flap' | 'death',
  frameIndex: 0,          // index within current state's frame list
  frameTimer: 0,          // ms elapsed since last frame advance
}
```

### Frame Definitions

```js
const ANIM_FRAMES = {
  idle:  { frames: [0, 1], fps: 6,  loop: true,  freezeOnLast: false },
  flap:  { frames: [2, 3], fps: 16, loop: false, freezeOnLast: false },
  death: { frames: [4, 5], fps: 10, loop: false, freezeOnLast: true  },
};
```

Frame indices map directly to sprite sheet columns: `sourceX = frame * 32`.

### Update Logic

```js
export function updateAnimation(animState, dt, gameState) {
  const anim   = ANIM_FRAMES[animState.state];
  const dtMs   = dt * 1000;
  const msPerFrame = 1000 / anim.fps;

  animState.frameTimer += dtMs;

  if (animState.frameTimer >= msPerFrame) {
    animState.frameTimer -= msPerFrame;
    animState.frameIndex++;

    if (animState.frameIndex >= anim.frames.length) {
      if (anim.loop) {
        animState.frameIndex = 0;                  // restart loop
      } else if (anim.freezeOnLast) {
        animState.frameIndex = anim.frames.length - 1;  // hold last frame
      } else {
        animState.frameIndex = 0;
        animState.state = 'idle';                  // return to idle (flap → idle)
      }
    }
  }
}
```

### Transition Rules

```js
// Called from game.js onFlap callback
export function triggerFlapAnim(animState) {
  if (animState.state === 'death') return;   // death cannot be interrupted
  animState.state      = 'flap';
  animState.frameIndex = 0;
  animState.frameTimer = 0;
}

// Called from game.js onStateEnter(GAME_OVER)
export function triggerDeathAnim(animState) {
  animState.state      = 'death';
  animState.frameIndex = 0;
  animState.frameTimer = 0;
}

// Called from game.js onStateEnter(PLAYING) — reset to idle
export function resetAnim(animState) {
  animState.state      = 'idle';
  animState.frameIndex = 0;
  animState.frameTimer = 0;
}
```

### Drawing the Current Frame

```js
function drawKiro(ctx, kiro, animState, spriteSheet) {
  if (!spriteSheet) return;   // asset failed to load — skip silently

  const anim      = ANIM_FRAMES[animState.state];
  const frameNum  = anim.frames[animState.frameIndex];
  const sourceX   = frameNum * 32;                    // 32px per frame in sheet
  const hw        = KIRO_SPRITE_SIZE / 2;

  ctx.save();
  ctx.translate(kiro.x, kiro.y);
  ctx.rotate(kiro.rotation * (Math.PI / 180));
  ctx.drawImage(
    spriteSheet,
    sourceX, 0, 32, 32,                             // source rect in sheet
    -hw, -hw, KIRO_SPRITE_SIZE, KIRO_SPRITE_SIZE    // dest rect on canvas
  );
  ctx.restore();
}
```

---

## 6. Mechanics Interaction Map

How the five mechanics connect through `game.js`:

```
[Input]
  └─ onFlap()
       ├─ physics.applyFlap(kiro)          → updates kiro.vy
       ├─ anim.triggerFlapAnim(animState)  → switches to flap frames
       └─ audio.playJump(audioManager)

[Each frame — PLAYING only]
  physics.applyGravity + integratePosition → kiro.y, kiro.vy, kiro.rotation
  anim.updateAnimation                     → animState.frameIndex
  obstacles.updateObstacles(dt)            → pipe positions, despawn, spawn
  obstacles.checkScoring(pipes, kiro.x)
    └─ onScore()
         ├─ score.incrementScore           → current++, highScore update
         ├─ audio.playScore
         ├─ renderer.addScorePopup         → _popups[]
         └─ obstacles.applyDifficulty      → speed++, gap--
              └─ if changed: renderer.triggerDifficultyFlash
  clouds.updateClouds(dt)                  → cloud positions, wrap
  particles.updateParticles(dt)            → particle positions, fade
  collision.checkPipeCollision             → → GAME_OVER if hit
  collision.checkBoundaryCollision         → → GAME_OVER if hit

[GAME_OVER entry]
  anim.triggerDeathAnim(animState)
  audio.stopMusic + audio.playGameOver
  renderer.startScreenShake
```
