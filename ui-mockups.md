# UI Mockups — Flappy Kiro

Interface design reference for all screen states.
Canvas logical resolution: **480 × 640 px**.
All coordinates are in logical pixels. The canvas is CSS-scaled to fit the viewport.

---

## Screen 1 — Main Menu (Start_State)

Shown when the page first loads. Kiro plays the idle animation. Background and clouds scroll slowly.

```
+------------------------------------------+  <- 480 px wide
|  sketchy light-blue background           |
|                                          |
|   [cloud bg]          [cloud bg]         |  <- CLOUD_LAYER_BACKGROUND (alpha 0.35)
|                                          |
|        +------------------------+         |
|        |   * FLAPPY KIRO *      |         |  <- title panel
|        +------------------------+         |    bg: #1A1A2E at a 0.75
|                                          |    font: 28px monospace, #F0F0F0
|   [cloud fg]    [cloud fg]               |  <- CLOUD_LAYER_FOREGROUND (alpha 0.5)
|                                          |
|              [Kiro idle]                  |  <- x:120px y:300px, 40x40px
|                                          |
|        +------------------------+         |
|        |  [ > PLAY ]            |         |  <- PLAY button, 180x36px
|        |  [ # HIGH SCORES ]     |         |  <- HIGH SCORES button, 180x36px
|        +------------------------+         |    panel: #1A1A2E at a 0.65
|                                          |
|     press SPACE or tap to begin          |  <- 12px hint, pulses alpha 0.4-0.8
+------------------------------------------+  <- y: 600px
|         Score: 0  |  High: 0            |  <- Score_Bar: #1A1A1A, 40px tall
+------------------------------------------+    font: 18px monospace bold, #F0F0F0
```

### Element Specifications

| Element         | Position (x, y) | Size (w x h)  | Style                               |
|-----------------|-----------------|---------------|-------------------------------------|
| Title panel     | 90, 90          | 300 x 60 px   | #1A1A2E fill, a 0.75, 6px radius    |
| Title text      | centre, 127     | —             | 28px monospace, #F0F0F0, centred    |
| Button panel    | 110, 350        | 260 x 100 px  | #1A1A2E fill, a 0.65, 6px radius    |
| PLAY button     | 150, 368        | 180 x 36 px   | #2E6B1E fill, #AAFFAA text          |
| HIGH SCORES btn | 150, 414        | 180 x 36 px   | #2E4A6B fill, #AADDFF text          |
| Hint text       | centre, 570     | —             | 12px monospace, #CCCCCC, alpha pulse |
| Kiro (idle)     | 120, 280        | 40 x 40 px    | sprite, idle animation              |
| Score_Bar       | 0, 600          | 480 x 40 px   | #1A1A1A fill                        |
| Score text      | centre, 626     | —             | 18px monospace bold, #F0F0F0        |

### Interaction

- PLAY button or SPACE / click / tap -> transition to Playing_State
- HIGH SCORES button -> show stored localStorage value in a small modal
- Kiro idle animation loops; clouds drift slowly left

---

## Screen 2 — In-Game HUD (Playing_State)

Minimal HUD. Score bar always visible at bottom. No overlays obstruct the play area.

```
+------------------------------------------+
|  scrolling background + bg clouds        |
|                                          |
|  ########                  ############ |  <- top pipes (green)
|  ##########                ############ |  <- pipe caps (wider, darker)
|                                          |
|         [Kiro] * *                       |  <- Kiro + particle trail
|                *                         |    rotation follows vy
|                                          |
|  ##########                ############ |  <- pipe caps (bottom)
|  ########                  ############ |  <- bottom pipes
|                                          |
|   [cloud fg]        [cloud fg]           |
|                                          |
|                     +1                   |  <- score popup: fades up over 0.6s
|                                          |    font: 16px bold, #FFD700
+------------------------------------------+
|         Score: 3  |  High: 7            |
+------------------------------------------+
```

### Element Specifications

| Element          | Position (x, y)          | Size          | Style                               |
|------------------|--------------------------|---------------|-------------------------------------|
| Score_Bar        | 0, 600                   | 480 x 40 px   | #1A1A1A fill                        |
| Score text       | centre, 626              | —             | 18px monospace bold, #F0F0F0        |
| Score popup "+1" | kiro.x+10, kiro.y-30     | —             | 16px bold, #FFD700, fades in 0.6s   |
| Particle trail   | behind kiro              | 2-5px circles | hsl(200-260,80%,80%), alpha decays  |
| Difficulty flash | full canvas overlay      | 480 x 600 px  | #FFFF00 at a 0.15, fades in 200ms   |

### HUD Rules

- No score text in the play area during normal play — only in the Score_Bar
- The "+1" popup floats upward 20px and fades out over SCORE_POPUP_DURATION (600ms)
- On difficulty threshold: full-canvas yellow flash at alpha 0.15, decays over 200ms
- Screen shake affects entire canvas including Score_Bar — intentional jitter

---

## Screen 3 — Game Over (Game_Over_State)

Shown immediately after collision. Kiro freezes in death animation frame 5.
Semi-transparent overlay slides in. Score_Bar shows final values.

```
+------------------------------------------+
|  background frozen, no scroll            |
|                                          |
|  ########                  ############ |  <- pipes frozen in place
|  ##########                ############ |
|                                          |
|  +==================================+    |
|  |                                  |    |
|  |         GAME OVER                |    |  <- overlay panel
|  |  --------------------------------|    |    bg: #0D0D1A at a 0.82
|  |                                  |    |    border: 2px #444466
|  |  Score    :    5                 |    |    320 x 220 px centred
|  |  Best     :    12                |    |
|  |                                  |    |
|  |  [Kiro dead]   New Best!  Trophy |    |  <- "New Best!" only if new high score
|  |                                  |    |
|  |  [ Restart: PLAY AGAIN ]         |    |  <- restart button, 180x36px
|  |                                  |    |
|  +==================================+    |
|                                          |
|     press SPACE or tap to retry          |  <- hint text, pulses
+------------------------------------------+
|         Score: 5  |  High: 12           |
+------------------------------------------+
```

### Element Specifications

| Element            | Position (x, y) | Size (w x h)  | Style                                          |
|--------------------|-----------------|---------------|------------------------------------------------|
| Overlay panel      | 80, 180         | 320 x 220 px  | #0D0D1A fill, a 0.82, 8px radius, #444466 2px border |
| "GAME OVER" text   | centre, 222     | —             | 26px monospace bold, #FF6666                   |
| Divider line       | 100, 240        | 280 x 1 px    | #444466                                        |
| "Score:" label     | 110, 268        | —             | 16px monospace, #AAAAAA                        |
| Score value        | 310, 268        | —             | 16px monospace bold, #F0F0F0, right-aligned    |
| "Best:" label      | 110, 294        | —             | 16px monospace, #AAAAAA                        |
| Best value         | 310, 294        | —             | 16px mono bold, #FFD700 if new high else #F0F0F0 |
| "New Best!" badge  | centre, 320     | —             | 14px monospace, #FFD700, shown if new high only |
| Kiro death sprite  | 130, 305        | 40 x 40 px    | death animation frame 5 (frozen)               |
| PLAY AGAIN button  | 150, 350        | 180 x 36 px   | #2E6B1E fill, #AAFFAA text, 4px radius         |
| Hint text          | centre, 570     | —             | 12px monospace, #CCCCCC, alpha pulse            |
| Score_Bar          | 0, 600          | 480 x 40 px   | #1A1A1A fill                                   |
| Score_Bar text     | centre, 626     | —             | 18px monospace bold, #F0F0F0                   |

### Interaction

- PLAY AGAIN button or SPACE / click / tap -> transition to Start_State, full reset
- If current score beats stored high score: Best value renders in #FFD700, "New Best!" badge appears
- Overlay slides in from y+30 over 200ms ease-out on state entry
- Kiro holds death frame 5 for duration of Game_Over_State

---

## Shared UI Components

### Score_Bar

Present in all three states. Never hidden.

    480 x 40 px | fill: #1A1A1A | font: 18px monospace bold | colour: #F0F0F0
    Text: "Score: X | High: X" — centred horizontally and vertically
    "High:" value turns #FFD700 during Game_Over_State if a new high was set

### Hint Text Pulse Animation

    alpha = 0.4 + 0.4 * Math.abs(Math.sin(Date.now() / 600))
    Oscillates between alpha 0.4 and 0.8 with ~1.2s period
    Font: 12px monospace, colour #CCCCCC

### Button States (canvas-drawn, not HTML elements)

| State   | Fill     | Border       | Text colour |
|---------|----------|--------------|-------------|
| Normal  | #2E6B1E  | none         | #AAFFAA     |
| Hover   | #3A8A28  | #AAFFAA 1px  | #FFFFFF     |
| Active  | #1E4A14  | #AAFFAA 1px  | #AAFFAA     |

Mouse coordinates must be transformed from CSS space to logical canvas space:

    const rect = canvas.getBoundingClientRect();
    const scaleX = LOGICAL_WIDTH  / rect.width;
    const scaleY = LOGICAL_HEIGHT / rect.height;
    const logicalX = (event.clientX - rect.left) * scaleX;
    const logicalY = (event.clientY - rect.top)  * scaleY;

---

## Typography

| Use case          | Size  | Weight | Colour   |
|-------------------|-------|--------|----------|
| Game title        | 28px  | bold   | #F0F0F0  |
| Game over heading | 26px  | bold   | #FF6666  |
| Score bar         | 18px  | bold   | #F0F0F0  |
| Button labels     | 16px  | normal | #AAFFAA  |
| Score popup (+1)  | 16px  | bold   | #FFD700  |
| Score/best labels | 16px  | normal | #AAAAAA  |
| Score/best values | 16px  | bold   | #F0F0F0  |
| Hint text         | 12px  | normal | #CCCCCC  |

Font stack for all: 'Courier New', Courier, monospace
All text rendered via ctx.fillText() — no HTML/DOM text elements.

---

## Colour Reference

| Token                 | Hex      | Usage                                 |
|-----------------------|----------|---------------------------------------|
| Background (sky)      | #A8C8E8  | Canvas background fill                |
| Panel dark            | #1A1A2E  | Title / button panels                 |
| Panel dark (gameover) | #0D0D1A  | Game over overlay                     |
| Score bar             | #1A1A1A  | Score_Bar fill                        |
| Pipe body             | #2E8B2E  | Pipe fill                             |
| Pipe cap              | #1E6B1E  | Pipe cap / outline                    |
| Text primary          | #F0F0F0  | Most labels and values                |
| Text muted            | #AAAAAA  | Secondary labels                      |
| Text gold             | #FFD700  | High score, score popup, new-best     |
| Text red              | #FF6666  | Game Over heading                     |
| Button green          | #2E6B1E  | Play / restart buttons                |
| Button blue           | #2E4A6B  | High Scores button                    |
| Panel border          | #444466  | Game over overlay border              |
