# Requirements Document

## Introduction

Flappy Kiro is a browser-based retro endless scroller game implemented entirely in HTML5, CSS, and JavaScript with no server-side dependencies. The player controls Kiro, a white ghost character, guiding it through gaps in scrolling vertical pipes. The game features a sketchy hand-drawn art style, a parallax cloud background, physics-based movement with delta-time interpolation, progressive difficulty, audio/visual feedback, and persistent high score storage.

---

## Glossary

### System Components

- **Game**: The top-level system coordinating all subsystems, the game loop, and state transitions.
- **Renderer**: The subsystem responsible for drawing all visual elements to the HTML5 Canvas each frame.
- **Physics_Engine**: The subsystem that applies gravity, velocity, and delta-time integration to Kiro's position each frame.
- **Input_Handler**: The subsystem that captures keyboard, mouse, and touch events and translates them into game actions.
- **Obstacle_Manager**: The subsystem responsible for spawning, scrolling, and despawning pipe pairs.
- **Collision_Detector**: The subsystem that performs circle-vs-rectangle intersection tests between Kiro and active pipe segments, and Y-coordinate boundary checks against Kiro's circle centre for ceiling and ground detection.
- **Score_Manager**: The subsystem that tracks the current score, high score, and persistence via localStorage.
- **Audio_Manager**: The subsystem that loads and plays sound effects and background music.
- **Particle_System**: The subsystem that spawns, updates, and despaws particle trail effects attached to Kiro.
- **Cloud_System**: The subsystem that manages parallax cloud layers, their scroll speeds, and wrapping behaviour.
- **State_Machine**: The subsystem that manages the three game states and enforces valid transitions between them.
- **Asset_Loader**: The subsystem responsible for preloading all image and audio assets before gameplay begins.

### Named Constants

- **GRAVITY**: The downward acceleration (in pixels per second squared) applied to Kiro's vertical velocity each frame by the Physics_Engine.
- **FLAP_VELOCITY**: The upward velocity impulse (in pixels per second, negative direction) applied instantly to Kiro when a flap action is triggered.
- **TERMINAL_VELOCITY**: The maximum downward vertical velocity (in pixels per second) that the Physics_Engine will allow; velocity is capped at this value each frame.
- **PIPE_SPEED**: The current horizontal scroll speed (in pixels per second) at which pipes move leftward; starts at its initial value and increases at score thresholds.
- **PIPE_SPEED_INCREMENT**: The fixed amount (in pixels per second) by which PIPE_SPEED increases each time a difficulty threshold is crossed.
- **MAX_PIPE_SPEED**: The upper bound on PIPE_SPEED; the Obstacle_Manager will not increase scroll speed beyond this value.
- **PIPE_SPACING**: The fixed horizontal distance (in pixels) between the left edge of one pipe pair and the left edge of the next.
- **GAP_SIZE**: The current vertical pixel height of the open gap between the top and bottom pipes of a pair; starts at its initial value and decreases at score thresholds.
- **MIN_GAP_SIZE**: The lower bound on GAP_SIZE; the Obstacle_Manager will not decrease the gap below this value.
- **CLOUD_LAYER_BACKGROUND**: The identifier for the slow-moving back cloud layer managed by the Cloud_System.
- **CLOUD_LAYER_FOREGROUND**: The identifier for the faster-moving front cloud layer managed by the Cloud_System.
- **CLOUD_SPEED_BACKGROUND**: The horizontal scroll speed (in pixels per second) of CLOUD_LAYER_BACKGROUND; must be less than CLOUD_SPEED_FOREGROUND.
- **CLOUD_SPEED_FOREGROUND**: The horizontal scroll speed (in pixels per second) of CLOUD_LAYER_FOREGROUND; must be less than PIPE_SPEED's initial value.
- **MAX_DELTA_TIME**: The maximum elapsed time (100 ms) the Physics_Engine will accept per frame to prevent tunnelling when the tab regains focus.
- **KIRO_HITBOX_RADIUS**: The radius in pixels of Kiro's circular collision shape, intentionally set smaller than the visible sprite to provide a forgiving "inner circle" feel; defined as a named constant in `config.json`.

### Game States

- **Start_State**: The initial state shown when the page loads; displays a prompt, no physics or pipes active.
- **Playing_State**: The active gameplay state; physics, pipes, input, scoring, and particles are all active.
- **Game_Over_State**: The post-collision state; physics halts, an overlay is shown, input transitions back to Start_State or restarts.

### Other Terms

- **Kiro**: The player-controlled white ghost character rendered using the sprite at `assets/ghosty.png`.
- **Pipe_Pair**: A single obstacle consisting of a top pipe segment and a bottom pipe segment with a GAP_SIZE vertical opening between them.
- **Pipe_Cap**: The wider rectangular block drawn at the gap-facing end of each pipe segment to match the retro style.
- **AABB**: Axis-Aligned Bounding Box; the rectangular collision shape used for pipe segments only.
- **Flap_Action**: The input event (spacebar press, left mouse click, or touch tap) that triggers FLAP_VELOCITY on Kiro.
- **Circle_Hitbox**: The circular collision shape used exclusively for Kiro, defined by Kiro's centre point and KIRO_HITBOX_RADIUS. This shape is smaller than the visible sprite bounds to give a forgiving feel.
- **Score_Bar**: The dark rectangular strip at the bottom of the canvas displaying "Score: X | High: X".
- **Canvas**: The HTML5 `<canvas>` element used as the sole rendering surface for the game.
- **Logical_Resolution**: The fixed internal coordinate space of 480×640 pixels used by all game logic.
- **Delta_Time**: The elapsed time in milliseconds between the current and previous animation frames, capped at MAX_DELTA_TIME.
- **Screen_Shake**: A brief camera-offset effect applied to the Renderer when a collision occurs.
- **Particle_Trail**: Small ghost-like or sparkle particles emitted continuously from Kiro's position during Playing_State.

---

## Requirements

### Requirement 1: Game Initialization and Browser Compatibility

**User Story:** As a player, I want the game to load and run in any modern browser without installation, so that I can play immediately from a web page.

#### Acceptance Criteria

1. THE Game SHALL run without server-side dependencies, using only HTML5, CSS, and JavaScript.
2. THE Game SHALL be playable in the latest stable release of Chrome, Firefox, Safari, and Edge without browser-specific workarounds.
3. THE Asset_Loader SHALL preload `assets/ghosty.png`, `assets/jump.wav`, and `assets/game_over.wav` before the Game transitions from its loading phase to Start_State.
4. IF any asset fails to load, THEN THE Asset_Loader SHALL log a descriptive error to the browser console and allow the Game to continue with the missing asset silently degraded (no crash).
5. THE Renderer SHALL use a single HTML5 Canvas element as the sole rendering surface.
6. THE Game SHALL use a Logical_Resolution of 480 pixels wide by 640 pixels tall for all internal coordinate calculations.
7. THE Renderer SHALL scale the Canvas to fit the browser viewport while preserving the 480×640 aspect ratio, adding letterboxing where necessary.
8. WHEN the browser viewport is resized, THE Renderer SHALL recalculate the Canvas scale and reapply it without resetting game state.

---

### Requirement 2: Physics System

**User Story:** As a player, I want Kiro's movement to feel smooth and physically coherent regardless of my device's frame rate, so that the game is fair and responsive.

#### Acceptance Criteria

1. THE Physics_Engine SHALL define GRAVITY as a named constant representing downward acceleration in pixels per second squared.
2. THE Physics_Engine SHALL define FLAP_VELOCITY as a named constant representing the upward velocity impulse in pixels per second applied on a Flap_Action.
3. THE Physics_Engine SHALL define TERMINAL_VELOCITY as a named constant representing the maximum downward speed in pixels per second.
4. EACH frame, WHILE in Playing_State, THE Physics_Engine SHALL add GRAVITY multiplied by Delta_Time to Kiro's current vertical velocity.
5. WHEN a Flap_Action occurs, THE Physics_Engine SHALL set Kiro's vertical velocity to FLAP_VELOCITY, overriding the current velocity.
6. EACH frame, THE Physics_Engine SHALL clamp Kiro's vertical velocity to a maximum magnitude of TERMINAL_VELOCITY in the downward direction.
7. EACH frame, THE Physics_Engine SHALL update Kiro's vertical position by adding current vertical velocity multiplied by Delta_Time.
8. THE Physics_Engine SHALL cap Delta_Time at MAX_DELTA_TIME (100 ms) before applying any position or velocity update.
9. THE Physics_Engine SHALL NOT teleport Kiro's position; all position changes MUST result from velocity and delta-time integration.
10. EACH frame, THE Renderer SHALL rotate Kiro's sprite proportionally to Kiro's current vertical velocity, tilting nose-up when velocity is negative (upward) and nose-down when velocity is positive (downward).

---

### Requirement 3: Controls and Input

**User Story:** As a player, I want to control Kiro using the spacebar, mouse click, or screen tap, so that the game is accessible on both desktop and mobile devices.

#### Acceptance Criteria

1. THE Input_Handler SHALL recognise a spacebar key-down event, a left mouse button click event, and a touchstart event as Flap_Action triggers.
2. WHEN a Flap_Action is detected during Playing_State, THE Input_Handler SHALL dispatch the flap command to the Physics_Engine exactly once per event occurrence.
3. WHILE a key is held down, THE Input_Handler SHALL NOT dispatch more than one Flap_Action for that continuous hold; the next Flap_Action for the same key SHALL require a key-up followed by a new key-down.
4. WHEN a Flap_Action is detected during Start_State, THE State_Machine SHALL transition to Playing_State.
5. WHEN a Flap_Action is detected during Game_Over_State, THE State_Machine SHALL transition to Start_State and reset the Game.
6. WHILE in Start_State or Game_Over_State, THE Input_Handler SHALL NOT forward the flap command to the Physics_Engine.

---

### Requirement 4: Obstacle Generation and Progressive Difficulty

**User Story:** As a player, I want obstacles to become progressively harder as my score increases, so that the game remains challenging over time.

#### Acceptance Criteria

1. THE Obstacle_Manager SHALL define PIPE_SPACING as a named constant for the horizontal distance in pixels between consecutive Pipe_Pair left edges.
2. THE Obstacle_Manager SHALL define GAP_SIZE as a named constant for the initial vertical pixel height of the gap in each Pipe_Pair.
3. THE Obstacle_Manager SHALL define MIN_GAP_SIZE as a named constant for the minimum allowable GAP_SIZE value.
4. THE Obstacle_Manager SHALL define PIPE_SPEED as a named constant for the initial leftward scroll speed of pipes in pixels per second.
5. THE Obstacle_Manager SHALL define PIPE_SPEED_INCREMENT as a named constant for the fixed speed increase applied at each difficulty threshold.
6. THE Obstacle_Manager SHALL define MAX_PIPE_SPEED as a named constant for the upper bound on PIPE_SPEED.
7. WHEN a new Pipe_Pair is spawned, THE Obstacle_Manager SHALL set the vertical centre of the gap to a random position such that the entire gap is at least one Pipe_Cap height away from both the top of the canvas and the top of the Score_Bar.
8. EACH frame, WHILE in Playing_State, THE Obstacle_Manager SHALL move all active Pipe_Pairs leftward by PIPE_SPEED multiplied by Delta_Time.
9. WHEN a Pipe_Pair's right edge moves fully past the left edge of the Canvas, THE Obstacle_Manager SHALL remove that Pipe_Pair from the active set.
10. WHEN the horizontal distance between the rightmost Pipe_Pair and the right edge of the Canvas exceeds PIPE_SPACING, THE Obstacle_Manager SHALL spawn a new Pipe_Pair at the right edge.
11. WHEN the Score_Manager reports that the score has crossed a defined difficulty threshold, THE Obstacle_Manager SHALL increase PIPE_SPEED by PIPE_SPEED_INCREMENT, up to MAX_PIPE_SPEED.
12. WHEN the Score_Manager reports that the score has crossed a defined difficulty threshold, THE Obstacle_Manager SHALL decrease GAP_SIZE by a fixed decrement, down to MIN_GAP_SIZE.
13. WHEN the Game transitions to Start_State on restart, THE Obstacle_Manager SHALL clear all active Pipe_Pairs and reset PIPE_SPEED and GAP_SIZE to their initial values.

---

### Requirement 5: Collision Detection and Game Over

**User Story:** As a player, I want the game to accurately detect when Kiro hits a pipe or boundary, so that collisions are fair and consistent.

#### Acceptance Criteria

**Kiro's Collision Shape**

1. THE Collision_Detector SHALL represent Kiro's collision shape as a Circle_Hitbox defined by Kiro's centre point and KIRO_HITBOX_RADIUS; THE Collision_Detector SHALL NOT use an AABB for Kiro.
2. KIRO_HITBOX_RADIUS SHALL be set to a value strictly less than half of Kiro's rendered sprite width and strictly less than half of Kiro's rendered sprite height, ensuring the Circle_Hitbox lies entirely within the visible sprite bounds.

**Pipe Collision — Circle vs Rectangle**

3. EACH frame, WHILE in Playing_State, THE Collision_Detector SHALL test Kiro's Circle_Hitbox against the AABB of every active pipe segment using a circle-vs-rectangle intersection algorithm defined as follows:
   - Compute the closest point on the pipe segment's AABB to Kiro's centre by clamping Kiro's centre x-coordinate to the range [rect.left, rect.right] and Kiro's centre y-coordinate to the range [rect.top, rect.bottom].
   - Compute the Euclidean distance from Kiro's centre to that closest point.
   - A collision is detected IF that distance is less than KIRO_HITBOX_RADIUS.
4. THE Collision_Detector SHALL apply the circle-vs-rectangle test to both the top pipe segment AABB and the bottom pipe segment AABB of each Pipe_Pair independently.

**Boundary Collision — Y-Coordinate Check**

5. EACH frame, WHILE in Playing_State, THE Collision_Detector SHALL detect a ceiling collision WHEN Kiro's centre y-coordinate minus KIRO_HITBOX_RADIUS is less than 0.
6. EACH frame, WHILE in Playing_State, THE Collision_Detector SHALL detect a ground collision WHEN Kiro's centre y-coordinate plus KIRO_HITBOX_RADIUS is greater than the y-coordinate of the top edge of the Score_Bar.

**Game Over Transition**

7. WHEN the Collision_Detector detects a collision with any pipe segment or boundary, THE Collision_Detector SHALL notify the State_Machine to transition to Game_Over_State within the same frame.
8. WHEN the State_Machine transitions to Game_Over_State, THE Physics_Engine SHALL cease all velocity and position updates for Kiro.
9. WHEN the State_Machine transitions to Game_Over_State, THE Obstacle_Manager SHALL cease all pipe movement.
10. WHEN the State_Machine transitions to Game_Over_State, THE Renderer SHALL display a game-over overlay showing the final score and high score.

---

### Requirement 6: Scoring and Persistence

**User Story:** As a player, I want my score to increment as I pass pipes and my high score to be saved between sessions, so that I can track my progress.

#### Acceptance Criteria

1. WHEN Kiro's horizontal centre passes the horizontal centre of a Pipe_Pair's gap during Playing_State, THE Score_Manager SHALL increment the current score by 1.
2. THE Score_Manager SHALL persist the high score using the browser's localStorage API under a defined key.
3. WHEN the Game initialises, THE Score_Manager SHALL read the stored high score from localStorage; IF localStorage is unavailable or the key is absent, THEN THE Score_Manager SHALL initialise the high score to 0.
4. WHEN the current score exceeds the stored high score, THE Score_Manager SHALL update the high score value in both memory and localStorage immediately.
5. THE Renderer SHALL display the Score_Bar as a dark rectangle at the bottom of the Canvas, rendering the text "Score: X | High: X" in a monospace or pixel-style font, where X is the respective integer value.
6. WHEN the Game transitions to Start_State on restart, THE Score_Manager SHALL reset the current score to 0 while retaining the high score.

---

### Requirement 7: Visual Rendering and Retro Style

**User Story:** As a player, I want the game to have a consistent retro hand-drawn visual style, so that the aesthetic is cohesive and appealing.

#### Acceptance Criteria

1. THE Renderer SHALL draw a light-blue sketchy background texture covering the full Canvas area above the Score_Bar each frame.
2. THE Renderer SHALL draw Kiro using the sprite loaded from `assets/ghosty.png`, scaled to a consistent size, and rotated according to the current vertical velocity as specified in Requirement 2.
3. THE Renderer SHALL draw each pipe segment with a solid green fill and a darker sketchy outline.
4. THE Renderer SHALL draw a Pipe_Cap at the gap-facing end of each pipe segment; the Pipe_Cap SHALL be wider than the pipe body and drawn as a filled rectangle with the same sketchy outline style.
5. THE Renderer SHALL draw the Score_Bar as a filled dark rectangle at the bottom of the Canvas.
6. THE Renderer SHALL use a monospace or pixel-style font for all in-game text, including score display and state overlay messages.
7. THE Renderer SHALL draw all layers in the following back-to-front order: background, CLOUD_LAYER_BACKGROUND clouds, CLOUD_LAYER_FOREGROUND clouds, pipes, Kiro, particle trail, Score_Bar, UI overlays.

---

### Requirement 8: Parallax Cloud System

**User Story:** As a player, I want to see layered clouds scrolling at different speeds in the background, so that the scene has visual depth and atmosphere.

#### Acceptance Criteria

1. THE Cloud_System SHALL maintain exactly two named cloud layers: CLOUD_LAYER_BACKGROUND and CLOUD_LAYER_FOREGROUND.
2. THE Cloud_System SHALL define CLOUD_SPEED_BACKGROUND as a named constant for the scroll speed of CLOUD_LAYER_BACKGROUND in pixels per second.
3. THE Cloud_System SHALL define CLOUD_SPEED_FOREGROUND as a named constant for the scroll speed of CLOUD_LAYER_FOREGROUND in pixels per second.
4. THE Cloud_System SHALL ensure CLOUD_SPEED_BACKGROUND is less than CLOUD_SPEED_FOREGROUND.
5. THE Cloud_System SHALL ensure CLOUD_SPEED_FOREGROUND is less than the initial value of PIPE_SPEED.
6. EACH frame, WHILE in Playing_State, THE Cloud_System SHALL move clouds in CLOUD_LAYER_BACKGROUND leftward by CLOUD_SPEED_BACKGROUND multiplied by Delta_Time.
7. EACH frame, WHILE in Playing_State, THE Cloud_System SHALL move clouds in CLOUD_LAYER_FOREGROUND leftward by CLOUD_SPEED_FOREGROUND multiplied by Delta_Time.
8. WHEN a cloud's right edge moves fully past the left edge of the Canvas, THE Cloud_System SHALL reposition that cloud to a randomised x-coordinate beyond the right edge of the Canvas.
9. THE Renderer SHALL draw all clouds with semi-transparent fill (alpha less than 1.0) to avoid fully occluding background elements.
10. THE Renderer SHALL draw each cloud using an irregular blob-like shape (multiple overlapping ellipses or a freehand path) consistent with the sketchy aesthetic.

---

### Requirement 9: Audio and Visual Feedback

**User Story:** As a player, I want immediate audio and visual responses to my actions and game events, so that the game feels lively and rewarding.

#### Acceptance Criteria

**Audio Feedback**

1. WHEN a Flap_Action is dispatched during Playing_State, THE Audio_Manager SHALL play `assets/jump.wav`.
2. WHEN the Score_Manager increments the score, THE Audio_Manager SHALL play a scoring sound effect; this MAY reuse `assets/jump.wav` at a different pitch or be a distinct audio asset.
3. WHEN the State_Machine transitions to Game_Over_State, THE Audio_Manager SHALL play `assets/game_over.wav`.
4. WHILE in Playing_State, THE Audio_Manager SHALL loop a background music track; WHERE no background music asset is present, THE Audio_Manager SHALL skip background music playback without error (placeholder requirement pending asset availability).
5. WHEN the State_Machine transitions out of Playing_State, THE Audio_Manager SHALL stop the background music loop.

**Screen Shake**

6. WHEN the State_Machine transitions to Game_Over_State, THE Renderer SHALL apply a Screen_Shake effect to the Canvas for a defined short duration before displaying the game-over overlay.
7. THE Renderer SHALL implement Screen_Shake by applying a small randomised pixel offset to the Canvas transform on each frame during the shake duration.

**Particle Trail**

8. WHILE in Playing_State, THE Particle_System SHALL continuously spawn small ghost-like or sparkle particles at Kiro's position.
9. THE Particle_System SHALL offset each spawned particle's initial velocity to reflect Kiro's current direction of movement.
10. THE Particle_System SHALL fade out and remove each particle after a defined short lifetime.
11. THE Renderer SHALL draw active particles as small semi-transparent shapes consistent with the sketchy aesthetic.

**Score Pop-up**

12. WHEN the Score_Manager increments the score, THE Renderer SHALL display a brief "+1" text animation originating near the Score_Bar or Kiro's position that fades out over a defined short duration.

**Difficulty Flash**

13. WHEN the Obstacle_Manager increases PIPE_SPEED or decreases GAP_SIZE at a difficulty threshold, THE Renderer SHALL apply a brief full-canvas colour overlay flash to signal the difficulty increase.

---

### Requirement 10: Game State Management

**User Story:** As a player, I want clear game states with predictable transitions, so that I always understand what is happening and how to continue.

#### Acceptance Criteria

1. THE State_Machine SHALL maintain exactly three states: Start_State, Playing_State, and Game_Over_State.
2. WHILE in Start_State, THE Renderer SHALL display a prompt instructing the player to press spacebar, click, or tap to begin; THE Physics_Engine SHALL NOT update Kiro's position; THE Obstacle_Manager SHALL NOT spawn or move pipes.
3. WHEN the State_Machine transitions to Playing_State from Start_State, THE Physics_Engine SHALL begin applying GRAVITY and processing Flap_Actions; THE Obstacle_Manager SHALL begin spawning and scrolling pipes.
4. WHILE in Game_Over_State, THE Renderer SHALL display the final score, the high score, and a restart prompt; THE Physics_Engine SHALL NOT update Kiro's position; THE Obstacle_Manager SHALL NOT move pipes.
5. WHEN the State_Machine transitions to Start_State following Game_Over_State, THE Obstacle_Manager SHALL clear all active Pipe_Pairs; THE Score_Manager SHALL reset the current score to 0; THE Physics_Engine SHALL place Kiro at the horizontal centre of the Canvas and the vertical centre of the playfield.
6. THE State_Machine SHALL NOT permit any transition other than Start_State → Playing_State, Playing_State → Game_Over_State, and Game_Over_State → Start_State.

---

### Requirement 11: Performance and Frame Rate Stability

**User Story:** As a player, I want the game to run smoothly and consistently without stuttering or physics anomalies when I switch browser tabs, so that my experience is not disrupted.

#### Acceptance Criteria

1. THE Game SHALL use `requestAnimationFrame` as the sole mechanism for scheduling game loop iterations.
2. EACH frame, THE Physics_Engine SHALL calculate Delta_Time as the difference in milliseconds between the current and previous `requestAnimationFrame` timestamps.
3. THE Physics_Engine SHALL cap Delta_Time at MAX_DELTA_TIME (100 ms) before using it in any physics calculation, as defined in Requirement 2.
4. WHEN the browser tab regains focus after being hidden, THE Physics_Engine SHALL apply the capped MAX_DELTA_TIME for the first resumed frame rather than the full accumulated elapsed time.
5. THE Game loop SHALL complete all update and render steps within a single `requestAnimationFrame` callback without spawning additional asynchronous work per frame.

---

### Requirement 12: Named Constants Configuration

**User Story:** As a developer, I want all numerical tuning constants defined in a single data file and re-exported through a dedicated module, so that game behaviour can be adjusted without touching game logic code.

#### Acceptance Criteria

1. THE Game SHALL define all named numerical constants (including but not limited to GRAVITY, FLAP_VELOCITY, TERMINAL_VELOCITY, PIPE_SPEED, PIPE_SPEED_INCREMENT, MAX_PIPE_SPEED, PIPE_SPACING, GAP_SIZE, MIN_GAP_SIZE, CLOUD_SPEED_BACKGROUND, CLOUD_SPEED_FOREGROUND, MAX_DELTA_TIME, and KIRO_HITBOX_RADIUS) in a single `config.json` data file at the project root.
2. THE Game SHALL provide a `config.js` module that loads `config.json` at startup and re-exports each constant as a named export.
3. WHEN any game logic module requires a named constant, THE module SHALL import it from `config.js`; no raw numeric literal that represents a tunable game parameter SHALL appear directly in any game logic module.
4. IF `config.json` is absent or malformed at startup, THEN THE Asset_Loader SHALL log a descriptive error to the browser console and halt game initialisation rather than proceeding with undefined constants.
