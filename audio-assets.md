# Audio Assets Specification

Sound design reference for Flappy Kiro.
This document defines the required audio assets, their acoustic characteristics,
technical format requirements, and how the `Audio_Manager` module uses each one.

Existing assets in `assets/` that match these specs can be used as-is.
Missing or non-conforming assets should be replaced or generated accordingly.

---

## Asset Inventory

| Constant key       | File path               | Event trigger         | Duration |
|--------------------|-------------------------|-----------------------|----------|
| `jump.wav`         | `assets/jump.wav`       | Flap_Action           | 0.1 s    |
| *(score)*          | `assets/jump.wav`       | Score increment       | 0.1 s    |
| `game_over.wav`    | `assets/game_over.wav`  | Collision / game over | 0.3 s    |
| *(background)*     | `assets/music.mp3`      | Playing_State loop    | 60–120 s |

> The score sound reuses `assets/jump.wav` (played via `cloneNode()` so it can
> overlap with a simultaneous flap sound). No separate score asset is required.
> A distinct score asset can be added later as `assets/score.wav` without code changes.

---

## Sound 1 — Flap (jump.wav)

Played every time the player triggers a Flap_Action during Playing_State.
May overlap with itself if the player flaps rapidly.

| Property         | Value                              |
|------------------|------------------------------------|
| File             | `assets/jump.wav`                  |
| Duration         | 0.1 s                              |
| Character        | Short upward whoosh                |
| Pitch            | Starts mid, rises ~a minor third   |
| Envelope         | Instant attack, fast decay (0.08 s)|
| Timbre           | Airy, slightly breathy — no harsh transients |
| Volume (relative)| 0.7 (out of 1.0)                   |
| Overlap          | Yes — played via `cloneNode().play()` |
| Format           | WAV, 44100 Hz, 16-bit mono         |

**Design notes:**
- Think of a short "fwip" or "shwoop" — light and non-fatiguing since it plays
  on every input.
- Avoid clicks or pops at the start/end; apply a 2 ms fade-in and 5 ms fade-out.
- The sound should feel like effort without being heavy — suits a ghost character.

**Generation (Web Audio API fallback if asset missing):**
```js
// Synthesised fallback — triangle oscillator, frequency glide 440→660 Hz, 0.1 s
const osc = ctx.createOscillator();
osc.type = 'triangle';
osc.frequency.setValueAtTime(440, ctx.currentTime);
osc.frequency.linearRampToValueAtTime(660, ctx.currentTime + 0.1);
```

---

## Sound 2 — Score (reuses jump.wav)

Played when Kiro successfully passes through a pipe gap and the score increments.

| Property         | Value                              |
|------------------|------------------------------------|
| File             | `assets/jump.wav` (reused)         |
| Duration         | 0.1 s                              |
| Character        | Same whoosh, reads as confirmation |
| Overlap          | Yes — played via `cloneNode().play()` simultaneously with any active flap sound |
| Future asset     | `assets/score.wav` (optional distinct chime, 0.2 s) |

**Optional distinct score sound spec (assets/score.wav):**

| Property         | Value                                    |
|------------------|------------------------------------------|
| Duration         | 0.2 s                                    |
| Character        | Pleasant ascending chime                 |
| Pitch            | Two-note figure: root + perfect fifth (e.g. C5 → G5) |
| Envelope         | Fast attack (5 ms), medium decay (0.15 s), no sustain |
| Timbre           | Bell-like or marimba — clear, bright, not harsh |
| Volume (relative)| 0.8                                      |
| Format           | WAV, 44100 Hz, 16-bit mono               |

**Design notes:**
- The chime should feel rewarding without being distracting — short enough that
  it doesn't bleed into the next pipe gap.
- Avoid low frequencies; keep it in the 800 Hz–3 kHz range.

**Generation (Web Audio API fallback):**
```js
// Synthesised fallback — sine oscillator, C5 (523 Hz) then G5 (784 Hz)
const osc = ctx.createOscillator();
osc.type = 'sine';
osc.frequency.setValueAtTime(523, ctx.currentTime);
osc.frequency.setValueAtTime(784, ctx.currentTime + 0.1);
```

---

## Sound 3 — Collision / Game Over (game_over.wav)

Played once when the game transitions to Game_Over_State.
Accompanies the screen shake effect.

| Property         | Value                              |
|------------------|------------------------------------|
| File             | `assets/game_over.wav`             |
| Duration         | 0.3 s                              |
| Character        | Soft thud with brief low rumble    |
| Pitch            | Low impact transient ~80–120 Hz, short decay |
| Envelope         | Instant attack, exponential decay (0.25 s) |
| Timbre           | Dull, muted — not harsh or jarring; suits the retro aesthetic |
| Volume (relative)| 0.9                                |
| Overlap          | No — `currentTime = 0; play()` (one-shot) |
| Format           | WAV, 44100 Hz, 16-bit mono         |

**Design notes:**
- Should feel like bumping into something soft, not a violent crash — matches
  the ghost character's non-violent personality.
- A subtle low-frequency "bwump" or "thump" works well.
- Optionally layer a faint descending pitch sweep (200→80 Hz) under the thud
  to add a sense of failure without being punishing.
- Timed to align with the peak of the screen shake (first ~100 ms).

**Generation (Web Audio API fallback):**
```js
// Synthesised fallback — noise burst + low sine, 0.3 s
const buf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
const data = buf.getChannelData(0);
for (let i = 0; i < data.length; i++) {
  data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.05));
}
```

---

## Sound 4 — Background Music (music.mp3) — Optional

Looped ambient track played during Playing_State. Placeholder — asset not yet created.

| Property         | Value                              |
|------------------|------------------------------------|
| File             | `assets/music.mp3`                 |
| Duration         | 60–120 s (seamless loop point)     |
| Character        | Upbeat retro chiptune / lo-fi      |
| Tempo            | 120–140 BPM                        |
| Key              | Major (bright, encouraging)        |
| Instrumentation  | Chiptune leads, simple percussion, no vocals |
| Loop             | Yes — `audio.loop = true`          |
| Volume (relative)| 0.4 (background; must not compete with SFX) |
| Format           | MP3 128 kbps or OGG 96 kbps        |

**Design notes:**
- Must have a clean loop point — silence or a held note at the loop boundary.
- Should not be distracting; tempo and melody should feel like background, not foreground.
- Volume is intentionally low (0.4) relative to SFX so gameplay sounds remain clear.
- If `assets/music.mp3` is absent, `Audio_Manager` silently skips — no error thrown.

---

## Audio_Manager Implementation Notes

### Playback Pattern per Sound

| Sound        | Method                              | Reason                                 |
|--------------|-------------------------------------|----------------------------------------|
| Flap         | `sound.cloneNode(true).play()`      | Allows rapid overlapping playback      |
| Score        | `sound.cloneNode(true).play()`      | Same — may overlap with flap           |
| Game over    | `sound.currentTime = 0; sound.play()` | One-shot; no overlap needed          |
| Music        | `sound.loop = true; sound.play()`   | Continuous loop during Playing_State   |

### Graceful Degradation

All audio calls are wrapped in `try/catch`:
```js
try {
  sound.cloneNode(true).play();
} catch (e) {
  // Autoplay policy blocked or asset null — silently ignored
}
```

If an asset is `null` (failed to load), the call is skipped before `play()` is attempted.

### Volume Control

Volumes above are relative suggestions. Implement using `HTMLAudioElement.volume`:
```js
sound.volume = 0.7; // flap
```
Clones inherit the volume of the source element at the time of cloning.

---

## Recommended Tools for Asset Creation

| Tool              | Type    | Notes                                      |
|-------------------|---------|--------------------------------------------|
| Bfxr / Sfxr       | SFX     | Free, browser-based retro SFX generator    |
| jfxr              | SFX     | Web-based, exports WAV                     |
| Audacity          | SFX/Music editing | Free, cross-platform            |
| BeepBox           | Music   | Browser-based chiptune composer, exports WAV/MP3 |
| FamiStudio        | Music   | NES-style chiptune DAW, free               |
| Web Audio API     | Fallback | In-engine synthesis (see snippets above)  |

Bfxr presets for quick generation:
- **Flap**: Category → "Jump", then reduce Duration to ~0.1 s, raise Pitch Jump
- **Score**: Category → "Pickup / Coin", adjust to two-note feel
- **Collision**: Category → "Hit / Hurt", lower pitch, increase Sustain Punch
