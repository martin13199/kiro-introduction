# Ghosty Sprite Specification

Character design reference for Kiro, the player-controlled ghost in Flappy Kiro.
This document defines sprite dimensions, animation frames, hitbox, and rendering behaviour
for use by the Renderer and Particle_System modules.

---

## Sprite Sheet Layout

The sprite sheet `assets/ghosty.png` is organized as a horizontal strip of frames,
each **32×32 pixels**.

| Property         | Value              |
|------------------|--------------------|
| Frame width      | 32 px              |
| Frame height     | 32 px              |
| Total frames     | 6                  |
| Sheet dimensions | 192×32 px          |
| Format           | PNG with alpha     |
| Rendered size    | 40×40 px (scaled)  |

The renderer scales each 32×32 source frame to **40×40 px** on the logical canvas
(controlled by `KIRO_SPRITE_SIZE` in `game-config.json`).

---

## Hitbox

Kiro uses a **circular hitbox** centred on the sprite's rendered centre point.

| Property        | Value  |
|-----------------|--------|
| Shape           | Circle |
| Radius          | 12 px  |
| Centre offset X | 0 px   |
| Centre offset Y | 0 px   |

> **Note:** The hitbox radius (12 px) is intentionally smaller than the rendered
> half-width (20 px) to give a forgiving "inner circle" feel.
> Update `KIRO_HITBOX_RADIUS` in `game-config.json` to adjust at runtime.

---

## Animation States

### State 1 — Idle

Played when the game is in `Start_State` before the player has acted.

| Property      | Value                    |
|---------------|--------------------------|
| Frames        | 0, 1                     |
| Frame indices | 0–1 (columns 0–1)        |
| Frame rate    | 6 fps                    |
| Loop          | Yes                      |
| Description   | Gentle bob: eyes open, body slightly inflated on frame 0, slightly deflated on frame 1 |

**Frame 0 (Idle A)** — 32×32 px, column 0
- Body: full round white ghost silhouette, soft shadow at base
- Eyes: two small black oval dots, centred
- Expression: neutral / slight smile

**Frame 1 (Idle B)** — 32×32 px, column 1
- Body: same silhouette, 1–2 px narrower on each side (subtle squish)
- Eyes: same as frame 0
- Expression: same as frame 0

---

### State 2 — Flap

Played for a fixed duration (≈120 ms) immediately after a flap input.
Returns to Idle when the duration expires.

| Property      | Value                    |
|---------------|--------------------------|
| Frames        | 2, 3                     |
| Frame indices | 2–3 (columns 2–3)        |
| Frame rate    | 16 fps                   |
| Loop          | No (plays once then returns to Idle) |
| Description   | Upward wing-flap motion, eyes widened |

**Frame 2 (Flap A)** — 32×32 px, column 2
- Body: stretched vertically ~2 px, compressed horizontally ~2 px (launch squash)
- Eyes: widened vertically (surprise/effort expression)
- Optional: small motion lines (2–3 curved strokes) above the head

**Frame 3 (Flap B)** — 32×32 px, column 3
- Body: returns toward neutral shape
- Eyes: back to normal size
- Optional: motion lines faded/absent

---

### State 3 — Death

Played once when the game transitions to `Game_Over_State` (collision detected).
Freezes on the last frame after completing one cycle.

| Property      | Value                    |
|---------------|--------------------------|
| Frames        | 4, 5                     |
| Frame indices | 4–5 (columns 4–5)        |
| Frame rate    | 10 fps                   |
| Loop          | No (freezes on frame 5)  |
| Description   | Dazed / knocked expression, body distorted |

**Frame 4 (Death A)** — 32×32 px, column 4
- Body: irregular distorted silhouette, slight horizontal squash
- Eyes: X marks or spirals (classic cartoon "dazed" look)
- Optional: small stars or sparks around the head (2–3 tiny shapes)

**Frame 5 (Death B)** — 32×32 px, column 5
- Body: even more squashed, partially transparent edges (fading)
- Eyes: same X / spiral marks
- Expression: same as frame 4

---

## Sprite Rotation

The renderer applies a rotation to the drawn sprite each frame based on Kiro's
vertical velocity. This is applied **on top of** the current animation frame —
no separate rotation frames are needed in the sprite sheet.

| Condition                  | Rotation          |
|----------------------------|-------------------|
| Flapping (vy at FLAP_VELOCITY) | −30°          |
| Neutral / coasting         | 0°                |
| Falling (vy at TERMINAL_VELOCITY) | +90°       |

Rotation is linearly interpolated: `angle = clamp(vy / TERMINAL_VELOCITY × 90, −30, 90)` degrees.
The rotation pivot is the sprite centre (16, 16) in source coordinates.

---

## Colour Palette

| Element          | Colour              | Hex       |
|------------------|---------------------|-----------|
| Body fill        | White               | `#FFFFFF` |
| Body shadow/edge | Light grey          | `#CCCCCC` |
| Eye fill         | Black               | `#1A1A1A` |
| Eye highlight    | White               | `#FFFFFF` |
| Death mark (X)   | Dark red            | `#AA2222` |
| Motion lines     | Light blue-grey     | `#AABBCC` |
| Stars/sparks     | Pale yellow         | `#FFEEAA` |

All colours should be consistent with the retro sketchy palette used by the
background and pipes (light blues, greens, dark outlines).

---

## Rendering Notes

- Draw the sprite with `ctx.drawImage(sheet, frameX, 0, 32, 32, drawX, drawY, 40, 40)`
  where `frameX = currentFrame × 32`.
- Apply rotation around the sprite centre using `ctx.translate` / `ctx.rotate` / `ctx.translate` back.
- Set `ctx.imageSmoothingEnabled = false` before drawing to preserve the pixel-art look.
- The sprite is drawn in layer 5 of the rendering pipeline (above pipes, below particles).

---

## Animation Controller Logic

```
state       active_frames   trigger
──────────────────────────────────────────────────────────────
idle        [0, 1]          default; loops at 6 fps
flap        [2, 3]          on Flap_Action; plays once (120 ms), then → idle
death       [4, 5]          on Game_Over_State; plays once, freezes on frame 5
```

The animation controller tracks:
- `currentState`: `'idle' | 'flap' | 'death'`
- `currentFrame`: index within the state's frame array
- `frameTimer`: ms elapsed since last frame advance

Transition rules:
1. Flap_Action → set state to `flap`, reset `frameTimer`
2. `flap` complete (both frames shown) → set state to `idle`
3. Game_Over_State → set state to `death`, play through, freeze

State `death` cannot be interrupted by a Flap_Action.
