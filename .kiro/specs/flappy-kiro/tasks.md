# Implementation Plan: Flappy Kiro

## Overview

Vanilla HTML5/CSS/JavaScript endless-scroller with no build tooling. Implementation proceeds strictly bottom-up: scaffold → config → assets → leaf subsystems (physics, input, obstacles, collision, score, audio, particles, clouds) → renderer → animation → orchestrator → tests. Each module is independently testable and only the orchestrator (`game.js`) ties everything together.

---

## Tasks

- [ ] 1. Project scaffold
  - [-] 1.1 Create `index.html` with a single `<canvas id="gameCanvas">`, `<script type="module" src="js/game.js">`, viewport meta tag, and a `<style>` block: `body { display:flex; justify-content:center; align-items:center; height:100vh; margin:0; background:#000; }` and `canvas { display:block; image-rendering:pixelated; }`
    - Ensure no DOM text elements — all in-game text is rendered via `ctx.fillText()`
    - _Requirements: 1.1, 1.5, 7.6_
  - [-] 1.2 Create empty stub files for every module listed in the design's file structure: `js/config.js`, `js/assets.js`, `js/game.js`, `js/physics.js`, `js/input.js`, `js/obstacles.js`, `js/collision.js`, `js/score.js`, `js/audio.js`, `js/particles.js`, `js/clouds.js`, `js/renderer.js`, `js/animation.js`; create `assets/` directory placeholder (`.gitkeep`)
    - Each stub exports an empty named export so ES6 module resolution succeeds before implementation begins
    - _Requirements: 12.1, 12.2_
  - [-] 1.3 Rename `game-config.json` at the project root to `config.json` (or create `config.json` as the canonical name per the design) and verify all existing fields match the `config.js` export list in the design
    - Fields required: `GRAVITY`, `FLAP_VELOCITY`, `TERMINAL_VELOCITY`, `PIPE_SPEED`, `PIPE_SPEED_INCREMENT`, `MAX_PIPE_SPEED`, `PIPE_SPACING`, `GAP_SIZE`, `MIN_GAP_SIZE`, `GAP_SIZE_DECREMENT`, `DIFFICULTY_THRESHOLDS`, `CLOUD_SPEED_BACKGROUND`, `CLOUD_SPEED_FOREGROUND`, `CLOUD_COUNT_BACKGROUND`, `CLOUD_COUNT_FOREGROUND`, `LOGICAL_WIDTH`, `LOGICAL_HEIGHT`, `SCORE_BAR_HEIGHT`, `MAX_DELTA_TIME`, `KIRO_SPRITE_SIZE`, `KIRO_HITBOX_RADIUS`, `PIPE_WIDTH`, `PIPE_CAP_WIDTH`, `PIPE_CAP_HEIGHT`, `SCREEN_SHAKE_DURATION`, `SCREEN_SHAKE_MAGNITUDE`, `SCORE_POPUP_DURATION`, `PARTICLE_LIFETIME`, `PARTICLES_PER_FRAME`, `PARTICLE_SPEED`
    - _Requirements: 12.1_

- [ ] 2. Config module (`js/config.js`)
  - [~] 2.1 Implement `config.js` to `fetch('config.json')`, parse JSON, validate that every required constant key is present and is a finite number (or array for `DIFFICULTY_THRESHOLDS`), then re-export each as a named constant
    - If `fetch` fails or response is not OK, throw a descriptive `Error`; if any required key is missing or `NaN`, throw a descriptive `Error`
    - Export a top-level `async function loadConfig()` that populates module-level `let` bindings, then freezes them; all other modules import the named constants (not `loadConfig`)
    - _Requirements: 12.1, 12.2, 12.3, 12.4_
  - [ ]* 2.2 Write unit tests for `config.js` validation logic
    - Test: valid JSON passes without throwing
    - Test: missing required key throws with a message naming the key
    - Test: non-finite value (e.g. `null`, `"string"`) throws
    - _Requirements: 12.4_

- [ ] 3. Asset loader (`js/assets.js`)
  - [~] 3.1 Implement `loadAssets()` using `Promise.allSettled` to load `assets/ghosty.png` (as `HTMLImageElement`), `assets/jump.wav`, and `assets/game_over.wav` (as `HTMLAudioElement`)
    - On rejection for any single asset: call `console.error` with a descriptive message including the asset path; set that slot to `null` in the returned object
    - Return `{ kiroSprite, jumpSound, gameOverSound }` where any entry may be `null`
    - _Requirements: 1.3, 1.4_
  - [ ]* 3.2 Write unit tests for `loadAssets()` null-guard contract
    - Test: when all assets load, returned object has no `null` values
    - Test: when one asset fails, only that slot is `null` and `console.error` is called once
    - _Requirements: 1.4_

- [ ] 4. Physics module (`js/physics.js`)
  - [~] 4.1 Implement `createKiroState(x, y)` returning `{ x, y, vy: 0, rotation: 0 }` and `resetKiro(kiro)` that resets to `(LOGICAL_WIDTH * 0.25, LOGICAL_HEIGHT * 0.45)` with `vy = 0, rotation = 0`
    - _Requirements: 10.5_
  - [~] 4.2 Implement `applyGravity(kiro, dt)`: `kiro.vy += GRAVITY * dt`, then clamp `kiro.vy = Math.min(kiro.vy, TERMINAL_VELOCITY)`
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.6_
  - [~] 4.3 Implement `applyFlap(kiro)`: `kiro.vy = FLAP_VELOCITY` unconditionally
    - _Requirements: 2.5_
  - [~] 4.4 Implement `integratePosition(kiro, dt)`: `kiro.y += kiro.vy * dt`
    - _Requirements: 2.7, 2.9_
  - [~] 4.5 Implement `updateRotation(kiro)`: `kiro.rotation = Math.max(-30, Math.min(90, kiro.vy / TERMINAL_VELOCITY * 90))`
    - _Requirements: 2.10_
  - [ ]* 4.6 Write unit tests for physics functions
    - Test `applyGravity`: given `vy=0`, `dt=0.016`, result equals `GRAVITY * 0.016`
    - Test `applyGravity`: given `vy=TERMINAL_VELOCITY`, applying gravity does not increase `vy` beyond `TERMINAL_VELOCITY`
    - Test `applyFlap`: any starting `vy` results in exactly `FLAP_VELOCITY`
    - Test `integratePosition`: `y` changes by exactly `vy * dt`
    - Test `updateRotation`: `vy = TERMINAL_VELOCITY` → `rotation = 90`; `vy = FLAP_VELOCITY` → `rotation = -30`
    - _Requirements: 2.4, 2.5, 2.6, 2.7, 2.9, 2.10_
  - [ ]* 4.7 Write property-based tests using fast-check for physics correctness properties
    - **Property 1: Terminal velocity is an absolute upper bound** — for any `vy` ∈ ℝ and any `dt` ∈ (0, MAX_DELTA_TIME/1000], after `applyGravity`, `kiro.vy ≤ TERMINAL_VELOCITY`
    - **Validates: Requirements 2.6, 2.8, 11.3**
    - **Property 2: No teleportation** — for any `KiroState` and valid `dt`, `new_y === old_y + vy * dt` within floating-point epsilon
    - **Validates: Requirements 2.7, 2.9**
    - **Property 3: Flap unconditionally overrides velocity** — for any `vy`, after `applyFlap`, `kiro.vy === FLAP_VELOCITY`
    - **Validates: Requirement 2.5**
    - **Property 11: Delta-time cap prevents large physics steps** — for any raw elapsed time, capped `dt ≤ MAX_DELTA_TIME / 1000`
    - **Validates: Requirements 2.8, 11.3, 11.4**
    - _Requirements: 2.5, 2.6, 2.7, 2.8, 2.9, 11.3, 11.4_

- [ ] 5. Input module (`js/input.js`)
  - [~] 5.1 Implement `createInputHandler(onFlap)` that attaches `keydown` / `keyup` listeners (spacebar only), a `click` listener, and a `touchstart` listener (with `preventDefault`) to `window`; call `onFlap()` exactly once per unique press (track held keys with a `Set`); return an `InputHandler` object holding the listener references
    - _Requirements: 3.1, 3.2, 3.3_
  - [~] 5.2 Implement `destroyInputHandler(handler)` that removes all event listeners added by `createInputHandler`
    - _Requirements: 3.1_
  - [ ]* 5.3 Write unit tests for input handler debounce contract
    - Test: two `keydown` events for spacebar without intervening `keyup` → `onFlap` called once
    - Test: `keydown` → `keyup` → `keydown` → `onFlap` called twice
    - Test: `destroyInputHandler` prevents further callbacks after destruction
    - _Requirements: 3.2, 3.3_

- [ ] 6. Obstacle module (`js/obstacles.js`)
  - [~] 6.1 Implement `createObstacleManager()` returning `{ pipes: [], currentPipeSpeed, currentGapSize, nextDifficultyIndex: 0 }` initialised from config constants
    - _Requirements: 4.1, 4.2, 4.4_
  - [~] 6.2 Implement `updateObstacles(mgr, dt)`: move all pipes left by `currentPipeSpeed * dt`; remove pipes whose right edge (`x + PIPE_WIDTH`) is ≤ 0; spawn a new `PipePair` when the rightmost pipe's left edge is more than `PIPE_SPACING` from the right canvas edge (or no pipes exist); compute `gapY` randomly within `[PIPE_CAP_HEIGHT + gapSize/2, LOGICAL_HEIGHT - SCORE_BAR_HEIGHT - PIPE_CAP_HEIGHT - gapSize/2]`
    - Each spawned `PipePair`: `{ x: LOGICAL_WIDTH, gapY, gapSize: currentGapSize, width: PIPE_WIDTH, scored: false }`
    - _Requirements: 4.7, 4.8, 4.9, 4.10_
  - [~] 6.3 Implement `checkScoring(mgr, kiroX, onScore)`: iterate pipes; if `!pipe.scored && kiroX > pipe.x + pipe.width / 2`, set `pipe.scored = true` and call `onScore()`
    - _Requirements: 6.1_
  - [~] 6.4 Implement `applyDifficulty(mgr, score)`: while `score >= DIFFICULTY_THRESHOLDS[nextDifficultyIndex]`, increment `currentPipeSpeed` by `PIPE_SPEED_INCREMENT` (capped at `MAX_PIPE_SPEED`), decrement `currentGapSize` by `GAP_SIZE_DECREMENT` (floored at `MIN_GAP_SIZE`), advance `nextDifficultyIndex`; return `true` if any threshold was crossed
    - _Requirements: 4.5, 4.6, 4.11, 4.12_
  - [~] 6.5 Implement `resetObstacles(mgr)`: clear `pipes` array, reset `currentPipeSpeed` and `currentGapSize` to initial config values, reset `nextDifficultyIndex` to 0
    - _Requirements: 4.13_
  - [ ]* 6.6 Write unit tests for obstacle module
    - Test `applyDifficulty`: score below first threshold → no change, returns `false`
    - Test `applyDifficulty`: score at first threshold → speed incremented, returns `true`
    - Test `applyDifficulty`: repeated calls at same score → threshold crossed only once
    - Test `applyDifficulty`: pipe speed never exceeds `MAX_PIPE_SPEED`, gap size never below `MIN_GAP_SIZE`
    - Test `resetObstacles`: `pipes` is empty; speed and gap size equal initial config values
    - _Requirements: 4.11, 4.12, 4.13_
  - [ ]* 6.7 Write property-based tests for obstacle correctness properties
    - **Property 8: Difficulty values bounded by caps** — for any sequence of score threshold crossings, `currentPipeSpeed ≤ MAX_PIPE_SPEED` and `currentGapSize ≥ MIN_GAP_SIZE`
    - **Validates: Requirements 4.11, 4.12**
    - **Property 10: Pipe gap centre always within legal spawn range** — for any spawned `PipePair`, `gapY ≥ PIPE_CAP_HEIGHT + gapSize/2` and `gapY ≤ LOGICAL_HEIGHT - SCORE_BAR_HEIGHT - PIPE_CAP_HEIGHT - gapSize/2`
    - **Validates: Requirement 4.7**
    - _Requirements: 4.7, 4.11, 4.12_

- [ ] 7. Collision module (`js/collision.js`)
  - [~] 7.1 Implement `circleVsRect(cx, cy, radius, { left, top, right, bottom })`: clamp closest point, compute `dx² + dy²`, return `dx*dx + dy*dy < radius*radius` (strict less-than, squared — no `Math.sqrt`)
    - _Requirements: 5.1, 5.3_
  - [~] 7.2 Implement `checkPipeCollision(kiro, pipes)`: for each pipe, apply broad-phase cull (`kiro.x + radius < pipe.x` or `kiro.x - radius > pipe.x + PIPE_WIDTH` → skip); otherwise call `circleVsRect` against both top and bottom pipe AABBs; return `true` on first hit
    - Top AABB: `{ left: p.x, top: 0, right: p.x + p.width, bottom: p.gapY - p.gapSize / 2 }`
    - Bottom AABB: `{ left: p.x, top: p.gapY + p.gapSize / 2, right: p.x + p.width, bottom: LOGICAL_HEIGHT - SCORE_BAR_HEIGHT }`
    - _Requirements: 5.3, 5.4_
  - [~] 7.3 Implement `checkBoundaryCollision(kiro)`: return `true` if `kiro.y - KIRO_HITBOX_RADIUS < 0` (ceiling) or `kiro.y + KIRO_HITBOX_RADIUS > LOGICAL_HEIGHT - SCORE_BAR_HEIGHT` (ground)
    - _Requirements: 5.5, 5.6_
  - [ ]* 7.4 Write unit tests for collision module
    - Test `circleVsRect`: centre inside rect → `true`; centre outside by more than radius → `false`; centre on corner at exactly `radius` distance → `false` (strict inequality); zero-radius circle at closest point → `false`
    - Test `checkBoundaryCollision`: `kiro.y = KIRO_HITBOX_RADIUS - 1` → `true` (ceiling); `kiro.y = LOGICAL_HEIGHT - SCORE_BAR_HEIGHT - KIRO_HITBOX_RADIUS + 1` → `true` (ground); `kiro.y = LOGICAL_HEIGHT / 2` → `false`
    - _Requirements: 5.3, 5.5, 5.6_
  - [ ]* 7.5 Write property-based tests for collision correctness properties
    - **Property 4: Circle-vs-rectangle collision boundary correctness** — for any rect and any point at distance `d` from the rect's closest point: `d < radius → true`, `d ≥ radius → false`
    - **Validates: Requirements 5.3, 5.4**
    - **Property 5: Boundary collision detects all out-of-bounds positions** — for any `kiro.y < KIRO_HITBOX_RADIUS` or `kiro.y > LOGICAL_HEIGHT - SCORE_BAR_HEIGHT - KIRO_HITBOX_RADIUS`, `checkBoundaryCollision` returns `true`; for any strictly in-bounds `kiro.y`, returns `false`
    - **Validates: Requirements 5.5, 5.6**
    - _Requirements: 5.3, 5.4, 5.5, 5.6_

- [ ] 8. Score module (`js/score.js`)
  - [~] 8.1 Implement `createScoreManager()`: read high score from `localStorage` using `try/catch` (key: `'flappyKiroHighScore'`); if unavailable or absent, default to 0; return `{ score: 0, highScore }`
    - _Requirements: 6.2, 6.3_
  - [~] 8.2 Implement `incrementScore(mgr)`: increment `mgr.score`; if `mgr.score > mgr.highScore`, update `mgr.highScore` and write to `localStorage` inside `try/catch`
    - _Requirements: 6.1, 6.4_
  - [~] 8.3 Implement `resetScore(mgr)`: set `mgr.score = 0`; do not modify `mgr.highScore` or `localStorage`
    - _Requirements: 6.6_
  - [~] 8.4 Implement `getScore(mgr)` and `getHighScore(mgr)` as simple accessor functions returning `mgr.score` and `mgr.highScore`
    - _Requirements: 6.5_
  - [ ]* 8.5 Write unit tests for score module
    - Test `incrementScore`: score increments from 0 to 1
    - Test `incrementScore`: high score updates when score exceeds it
    - Test `incrementScore`: high score does not update when score is below it
    - Test `resetScore`: score returns to 0; high score unchanged
    - _Requirements: 6.1, 6.4, 6.6_
  - [ ]* 8.6 Write property-based tests for score correctness
    - **Property 6: Score is strictly monotonically non-decreasing during play** — for any sequence of `incrementScore` calls, `getScore` never returns a lower value than the previous call
    - **Validates: Requirements 6.1, 6.4**
    - _Requirements: 6.1, 6.4_

- [ ] 9. Audio module (`js/audio.js`)
  - [~] 9.1 Implement `createAudioManager(assets)` storing references to `jumpSound`, `gameOverSound`; initialise `music` to `null` (placeholder per Requirement 9.4); set volumes per the audio spec (0.7 flap, 0.9 game over, 0.4 music)
    - _Requirements: 9.1, 9.4_
  - [~] 9.2 Implement `playJump(mgr)` using `cloneNode(true).play()` wrapped in `try/catch`; null-guard before cloning
    - _Requirements: 9.1_
  - [~] 9.3 Implement `playScore(mgr)` reusing `jumpSound.cloneNode(true).play()` — same asset, overlapping with flap; null-guard
    - _Requirements: 9.2_
  - [~] 9.4 Implement `playGameOver(mgr)`: `mgr.gameOverSound.currentTime = 0; mgr.gameOverSound.play()` in `try/catch`; null-guard
    - _Requirements: 9.3_
  - [~] 9.5 Implement `startMusic(mgr)` and `stopMusic(mgr)`: silently skip if `mgr.music` is `null`; `startMusic` sets `loop = true` then calls `play()` in `try/catch`; `stopMusic` calls `pause()` in `try/catch`
    - _Requirements: 9.4, 9.5_

- [ ] 10. Particle module (`js/particles.js`)
  - [~] 10.1 Implement `createParticleSystem(poolSize)`: allocate a fixed array of `poolSize` particle objects, each initialised to `{ x:0, y:0, vx:0, vy:0, life:0, maxLife:0, size:0, color:'' }`; return `{ pool }`
    - _Requirements: 9.8_
  - [~] 10.2 Implement `spawnParticles(sys, kiro, count)`: for `count` iterations, find the first pool slot where `life ≤ 0` and populate it per the design's spawn formula (randomised position offset ±4 px, `vx = -PARTICLE_SPEED + rand`, `vy = kiro.vy * 0.3 + rand`, `life = PARTICLE_LIFETIME`, `color` from `hsl(200–260, 80%, 80%)`); if no free slot exists, skip silently
    - _Requirements: 9.8, 9.9_
  - [~] 10.3 Implement `updateParticles(sys, dt)`: for each particle with `life > 0`, subtract `dt * 1000` from `life`; update `x += vx * dt`, `y += vy * dt`
    - _Requirements: 9.10_
  - [~] 10.4 Implement `getActiveParticles(sys)`: return all pool slots where `life > 0`
    - _Requirements: 9.11_
  - [~] 10.5 Implement `clearParticles(sys)`: set `life = 0` on all pool slots
    - _Requirements: 10.5_

- [ ] 11. Cloud module (`js/clouds.js`)
  - [~] 11.1 Implement `createCloudSystem()`: generate `CLOUD_COUNT_BACKGROUND` background clouds and `CLOUD_COUNT_FOREGROUND` foreground clouds; distribute initial `x` positions across `[0, LOGICAL_WIDTH]` so the sky is populated on frame 0 (no empty-sky flash); each cloud gets randomly generated `blobs` array (3–5 ellipses with random `dx/dy/rx/ry`), randomised `y` in upper 60% of playfield, and `alpha` in `[0.3, 0.6]`
    - _Requirements: 8.1, 8.2, 8.3_
  - [~] 11.2 Implement `updateClouds(sys, dt)`: for each cloud, subtract `cloud.speed * dt` from `cloud.x`; if the cloud's right extent (max `x + dx + rx` across blobs) is < 0, reposition to `LOGICAL_WIDTH + Math.random() * 100` with a new random `y`
    - CLOUD_LAYER_BACKGROUND clouds use `CLOUD_SPEED_BACKGROUND`; CLOUD_LAYER_FOREGROUND clouds use `CLOUD_SPEED_FOREGROUND`
    - _Requirements: 8.6, 8.7, 8.8_
  - [~] 11.3 Implement `resetClouds(sys)`: reinitialise cloud positions as in `createCloudSystem` — spread across canvas width so there is no empty-sky frame on restart
    - _Requirements: 8.8_
  - [ ]* 11.4 Write property-based tests for cloud correctness
    - **Property 9: Cloud speed ordering invariants** — `CLOUD_SPEED_BACKGROUND < CLOUD_SPEED_FOREGROUND < initial PIPE_SPEED`; after N `updateClouds` calls, no cloud is permanently lost (each off-screen cloud wraps to `x ≥ LOGICAL_WIDTH`)
    - **Validates: Requirements 8.4, 8.5, 8.8**
    - _Requirements: 8.4, 8.5, 8.8_

- [ ] 12. Renderer module (`js/renderer.js`)
  - [~] 12.1 Implement `createRenderer(canvas)`: obtain `ctx = canvas.getContext('2d')`; define `PALETTE` constant object mapping token names to hex strings (from UI mockups colour reference: `SKY: '#A8C8E8'`, `PIPE_BODY: '#2E8B2E'`, `PIPE_CAP: '#1E6B1E'`, `SCORE_BAR: '#1A1A1A'`, etc.); initialise internal state `{ shakeRemaining: 0, popups: [], difficultyFlashAlpha: 0 }`; call `resizeCanvas(r)` immediately
    - _Requirements: 1.5, 1.6, 1.7, 7.1_
  - [~] 12.2 Implement `resizeCanvas(r)`: compute `scale = Math.min(innerWidth / LOGICAL_WIDTH, innerHeight / LOGICAL_HEIGHT)`; set `canvas.style.width` and `canvas.style.height` accordingly; attach `window` resize listener that calls `resizeCanvas` (add listener only once)
    - _Requirements: 1.7, 1.8_
  - [~] 12.3 Implement background layer drawing (layer 1): fill `#A8C8E8` rect; draw short randomised sketch strokes for texture using a seeded PRNG (seed from a fixed constant so strokes are stable across frames — no per-frame regeneration)
    - _Requirements: 7.1_
  - [~] 12.4 Implement cloud drawing helper: for a given `Cloud`, iterate `blobs`, draw each as a filled `ellipse` on `ctx`; set `ctx.globalAlpha = cloud.alpha` before drawing, restore after; use semi-transparent fill (alpha < 1.0) and blob-like overlapping ellipses consistent with the sketchy aesthetic
    - _Requirements: 8.9, 8.10_
  - [~] 12.5 Implement pipe drawing: for each `PipePair`, draw the pipe body as a green `fillRect`; draw the `Pipe_Cap` as a slightly wider (`PIPE_CAP_WIDTH`), darker `fillRect` at the gap-facing end of each pipe segment; draw a darker sketchy outline on both (2–3 short stroke lines at ±1 px offset for retro feel)
    - _Requirements: 7.3, 7.4_
  - [~] 12.6 Implement Kiro drawing: `ctx.save()`; translate to `kiro.x, kiro.y`; rotate by `kiro.rotation` in radians; draw sprite with `ctx.drawImage(sheet, frameX, 0, 32, 32, -KIRO_SPRITE_SIZE/2, -KIRO_SPRITE_SIZE/2, KIRO_SPRITE_SIZE, KIRO_SPRITE_SIZE)` where `frameX = currentFrame * 32`; set `ctx.imageSmoothingEnabled = false`; null-guard if `kiroSprite` is null; `ctx.restore()`
    - _Requirements: 7.2_
  - [~] 12.7 Implement particle drawing (layer 6): for each active particle, draw a filled circle at `(p.x, p.y)` with radius `p.size`; set `ctx.globalAlpha = p.life / p.maxLife`; restore alpha after
    - _Requirements: 9.11_
  - [~] 12.8 Implement Score_Bar drawing (layer 7): fill dark rect `(0, LOGICAL_HEIGHT - SCORE_BAR_HEIGHT, LOGICAL_WIDTH, SCORE_BAR_HEIGHT)` with `#1A1A1A`; draw `"Score: X | High: X"` centred in monospace bold 18px `#F0F0F0`; during `GAME_OVER` state, render High value in `#FFD700` if a new high score was set
    - _Requirements: 6.5, 7.5, 7.6_
  - [~] 12.9 Implement Start_State overlay (layer 8): draw title panel `(90, 90, 300×60)` with `#1A1A2E` at α 0.75; draw `"* FLAPPY KIRO *"` centred at 28px monospace `#F0F0F0`; draw button panel `(110, 350, 260×100)` at α 0.65; draw canvas-drawn PLAY button `(150, 368, 180×36)` with `#2E6B1E` fill and `#AAFFAA` label; draw HIGH SCORES button `(150, 414, 180×36)` with `#2E4A6B` fill and `#AADDFF` label; draw pulsing hint text `"press SPACE or tap to begin"` at 12px (alpha pulse formula: `0.4 + 0.4 * Math.abs(Math.sin(Date.now() / 600))`)
    - Track hover/active button state for PLAY and HIGH SCORES; transform mouse coords from CSS to logical space before hit testing
    - _Requirements: 10.2_
  - [~] 12.10 Implement Game_Over overlay (layer 8): draw semi-transparent panel `(80, 180, 320×220)` with `#0D0D1A` at α 0.82; animate slide-in from `y+30` over 200 ms ease-out; draw `"GAME OVER"` at 26px `#FF6666`; draw divider line; draw score/best labels and values; show `"New Best!"` badge in `#FFD700` only when a new high score was set; draw PLAY AGAIN button; draw pulsing hint text
    - _Requirements: 5.10, 10.4_
  - [~] 12.11 Implement `startScreenShake(r)`: set `r.shakeRemaining = SCREEN_SHAKE_DURATION`; inside `render`, if `shakeRemaining > 0`, wrap the full draw pass (layers 1–8) with `ctx.save()`, `ctx.translate(rand*magnitude, rand*magnitude)`, `ctx.restore()`, decrement `shakeRemaining` by `dt * 1000`
    - _Requirements: 9.6, 9.7_
  - [~] 12.12 Implement `addScorePopup(r, x, y)`: push `{ x, y, value: 1, life: SCORE_POPUP_DURATION, maxLife: SCORE_POPUP_DURATION }` to `r.popups`; in `render`, for each popup draw `"+1"` at 16px bold `#FFD700`, translate y upward proportionally (`y -= 20 * elapsed/maxLife`), set alpha to `life/maxLife`; remove expired popups
    - _Requirements: 9.12_
  - [~] 12.13 Implement `triggerDifficultyFlash(r)`: set `r.difficultyFlashAlpha = 0.15`; in `render`, if `> 0`, draw full-canvas `fillRect` with `rgba(255,255,0, alpha)` and decrement by `dt * 0.75` (decays over ~200 ms)
    - _Requirements: 9.13_
  - [~] 12.14 Implement the top-level `render(r, state)` function wiring all layers in strict order (background → BG clouds → FG clouds → pipes → Kiro → particles → Score_Bar → state overlays → screen shake context → score popups → difficulty flash); wrap with screen shake translate if active
    - _Requirements: 7.7_

- [ ] 13. Animation module (`js/animation.js`)
  - [~] 13.1 Implement `createAnimState()` returning `{ state: 'idle', currentFrame: 0, frameTimer: 0 }` where frame mappings follow the sprite spec: idle → frames [0,1] at 6 fps looping; flap → frames [2,3] at 16 fps once then → idle; death → frames [4,5] at 10 fps once then freeze on frame 5
    - _Requirements: 7.2_
  - [~] 13.2 Implement `updateAnimation(anim, dt)`: advance `frameTimer += dt * 1000`; when timer exceeds the current state's frame duration, advance `currentFrame` and reset timer; handle state completion (flap complete → idle; death complete → freeze)
    - _Requirements: 7.2_
  - [~] 13.3 Implement `triggerFlapAnim(anim)`: if `anim.state !== 'death'`, set `state = 'flap'`, `currentFrame = 0`, `frameTimer = 0`
    - _Requirements: 7.2_
  - [~] 13.4 Implement `triggerDeathAnim(anim)`: set `state = 'death'`, `currentFrame = 0`, `frameTimer = 0`
    - _Requirements: 7.2_
  - [~] 13.5 Implement `resetAnim(anim)`: reset to idle state — `state = 'idle'`, `currentFrame = 0`, `frameTimer = 0`
    - _Requirements: 7.2_

- [~] 14. Checkpoint — subsystems complete
  - Ensure all subsystem modules (config, assets, physics, input, obstacles, collision, score, audio, particles, clouds, renderer, animation) export their public interfaces without runtime errors when imported. Ask the user if any questions arise before proceeding to the orchestrator.

- [ ] 15. Game orchestrator (`js/game.js`)
  - [~] 15.1 Implement `GameState` enum `{ START: 'start', PLAYING: 'playing', GAME_OVER: 'game-over' }` and `transitionTo(newState)` with explicit transition guards (only `start→playing`, `playing→game-over`, `game-over→start` are permitted; all other pairs are no-ops with a `console.warn`)
    - _Requirements: 10.1, 10.6_
  - [~] 15.2 Implement the `onStateEnter` handler: on entering `PLAYING` — start `requestAnimationFrame` loop, start music; on entering `GAME_OVER` — call `playGameOver`, `startScreenShake`, `triggerDeathAnim`, stop music; on entering `START` — execute full reset sequence (`resetObstacles`, `resetScore`, `resetKiro`, `clearParticles`, `resetAnim`, `resetClouds`)
    - _Requirements: 10.2, 10.3, 10.4, 10.5_
  - [~] 15.3 Implement `async init()`: `await loadConfig()`, then `await loadAssets()`; create canvas from `document.getElementById('gameCanvas')`; instantiate all subsystems (`createRenderer`, `createKiroState`, `createObstacleManager`, `createScoreManager`, `createAudioManager`, `createParticleSystem`, `createCloudSystem`, `createAnimState`); create `InputHandler` with `onFlap` callback; call `transitionTo('start')`; start game loop
    - _Requirements: 1.3, 1.4, 12.4_
  - [~] 15.4 Implement the `onFlap` callback: if `START` → `transitionTo('playing')`; if `PLAYING` → `applyFlap(kiro)`, `triggerFlapAnim(anim)`, `playJump(audioMgr)`; if `GAME_OVER` → `transitionTo('start')`
    - _Requirements: 3.4, 3.5, 3.6_
  - [~] 15.5 Implement `gameLoop(timestamp)`: compute `dt = Math.min(timestamp - lastTime, MAX_DELTA_TIME) / 1000`; update `lastTime`; if PLAYING — call all subsystem updates in order (gravity, integrate, rotate, obstacles, scoring, difficulty, clouds, spawn particles, update particles, collision check); assemble `buildRenderState()` and call `render`; `requestAnimationFrame(gameLoop)`
    - _Requirements: 2.4, 2.7, 4.8, 8.6, 8.7, 9.8, 11.1, 11.2, 11.3, 11.4, 11.5_
  - [~] 15.6 Implement `buildRenderState()`: assemble and return the `RenderState` plain object containing `gameState`, `kiro`, `anim`, `pipes`, `particles`, `clouds`, `score`, `highScore`, `assets`; pass this to `renderer.render` each frame so the renderer has no subsystem imports
    - _Requirements: 7.7_
  - [~] 15.7 Wire the `onScore` callback: call `incrementScore(scoreMgr)`, `playScore(audioMgr)`, `addScorePopup(r, kiro.x + 10, kiro.y - 30)`; call `applyDifficulty` and if it returns `true`, call `triggerDifficultyFlash(r)`
    - _Requirements: 6.1, 6.4, 9.2, 9.12, 9.13_

- [ ] 16. Property-based test suite setup (`tests/`)
  - [~] 16.1 Create `tests/` directory with a `package.json` (or `tests/setup.js`) that installs `fast-check` and a test runner (e.g. `vitest` or `jest`) as dev dependencies; add an `npm test` script that runs with `--run` flag for single execution
    - _Requirements: 12.1 (developer ergonomics)_
  - [~] 16.2 Create `tests/physics.property.test.js` implementing all four physics properties (Properties 1, 2, 3, 11) using `fc.property` with 200+ iterations each; import the pure functions from `js/physics.js` directly
    - _Requirements: 2.5, 2.6, 2.7, 2.8, 2.9, 11.3, 11.4_
  - [~] 16.3 Create `tests/collision.property.test.js` implementing Properties 4 and 5; generate arbitrary rect dimensions and circle positions using `fc.record` and `fc.float`; verify strict less-than boundary semantics
    - _Requirements: 5.3, 5.4, 5.5, 5.6_
  - [~] 16.4 Create `tests/obstacles.property.test.js` implementing Properties 8 and 10; simulate sequences of score increments driving `applyDifficulty`; simulate `updateObstacles` calls verifying gap spawn bounds
    - _Requirements: 4.7, 4.11, 4.12_
  - [~] 16.5 Create `tests/score.property.test.js` implementing Property 6; generate arbitrary sequences of `incrementScore` calls and assert `getScore` is non-decreasing
    - _Requirements: 6.1, 6.4_
  - [~] 16.6 Create `tests/clouds.property.test.js` implementing Property 9; verify speed ordering constants and that no cloud remains permanently off-screen after many `updateClouds` calls (all eventually wrap)
    - _Requirements: 8.4, 8.5, 8.8_

- [ ] 17. Unit test suite (`tests/`)
  - [~] 17.1 Create `tests/collision.unit.test.js` with example-based tests for `circleVsRect`: centre inside rect (`true`); centre outside by > radius (`false`); centre at corner exactly `radius` away (`false`); zero-radius circle at closest point (`false`)
    - _Requirements: 5.3_
  - [~] 17.2 Create `tests/physics.unit.test.js` with example-based tests for `applyGravity`, `applyFlap`, `integratePosition`, `updateRotation` using known numerical inputs and expected outputs
    - _Requirements: 2.4, 2.5, 2.7, 2.10_
  - [~] 17.3 Create `tests/obstacles.unit.test.js` with example-based tests for `applyDifficulty` (below/at threshold) and `resetObstacles` (empty array, reset values)
    - _Requirements: 4.11, 4.12, 4.13_
  - [~] 17.4 Create `tests/score.unit.test.js` with example-based tests for `incrementScore`, `resetScore`, high-score update logic (updates when beaten, not otherwise)
    - _Requirements: 6.1, 6.4, 6.6_
  - [~] 17.5 Create `tests/boundary.unit.test.js` with example-based tests for `checkBoundaryCollision` at ceiling boundary (`true`), ground boundary (`true`), and middle of playfield (`false`)
    - _Requirements: 5.5, 5.6_
  - [~] 17.6 Create `tests/stateMachine.unit.test.js` implementing Property 7 as example-based tests; verify all valid transitions (`start→playing`, `playing→game-over`, `game-over→start`) and all invalid pairs leave state unchanged; extract state transition logic from `game.js` into a pure `transition(state, event)` function to make it directly testable
    - **Property 7: State machine only permits defined transitions**
    - **Validates: Requirement 10.6**
    - _Requirements: 10.6_

- [~] 18. Final checkpoint — end-to-end validation
  - Ensure all tests pass (`npm test`). Open `index.html` in a browser to verify: game loads in Start_State, flap transitions to Playing, pipes scroll, score increments, collision triggers Game_Over, restart resets fully. Ask the user if any questions arise.

---

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP build
- All property tests use a minimum of 200 iterations each to catch edge cases example tests miss
- The renderer is the only module that may use `ctx.save/restore` and `ctx.globalAlpha` — all other modules are pure logic
- No raw numeric literals representing tunable parameters should appear outside `config.json` and `config.js`
- The `tests/stateMachine.unit.test.js` task (17.6) requires extracting the transition function from `game.js` — this is intentional to keep state logic pure and testable
- fast-check property tags follow the convention: `// Feature: flappy-kiro, Property N: <title>`

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "3.1"] },
    { "id": 3, "tasks": ["3.2", "4.1", "4.2", "4.3", "4.4", "4.5"] },
    { "id": 4, "tasks": ["4.6", "4.7", "5.1", "6.1", "7.1", "8.1", "9.1", "10.1", "11.1"] },
    { "id": 5, "tasks": ["5.2", "5.3", "6.2", "6.3", "6.4", "6.5", "7.2", "7.3", "8.2", "8.3", "8.4", "9.2", "9.3", "9.4", "9.5", "10.2", "10.3", "10.4", "10.5", "11.2", "11.3"] },
    { "id": 6, "tasks": ["6.6", "6.7", "7.4", "7.5", "8.5", "8.6", "11.4", "12.1"] },
    { "id": 7, "tasks": ["12.2", "12.3", "12.4", "12.5", "13.1", "13.2", "13.3", "13.4", "13.5"] },
    { "id": 8, "tasks": ["12.6", "12.7", "12.8", "12.9", "12.10", "12.11", "12.12", "12.13"] },
    { "id": 9, "tasks": ["12.14"] },
    { "id": 10, "tasks": ["15.1"] },
    { "id": 11, "tasks": ["15.2", "15.3"] },
    { "id": 12, "tasks": ["15.4", "15.5", "15.6"] },
    { "id": 13, "tasks": ["15.7", "16.1"] },
    { "id": 14, "tasks": ["16.2", "16.3", "16.4", "16.5", "16.6"] },
    { "id": 15, "tasks": ["17.1", "17.2", "17.3", "17.4", "17.5", "17.6"] }
  ]
}
```
