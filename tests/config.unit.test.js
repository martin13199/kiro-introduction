import { describe, expect, test, vi, beforeEach } from 'vitest';
import { loadConfig, validateConfig, GRAVITY } from '../js/config.js';

const valid = {
  GRAVITY: 800,
  FLAP_VELOCITY: -300,
  TERMINAL_VELOCITY: 600,
  PIPE_SPEED: 120,
  PIPE_SPEED_INCREMENT: 15,
  MAX_PIPE_SPEED: 320,
  PIPE_SPACING: 350,
  GAP_SIZE: 140,
  MIN_GAP_SIZE: 100,
  GAP_SIZE_DECREMENT: 8,
  DIFFICULTY_THRESHOLDS: [5, 10, 20, 35, 50],
  CLOUD_SPEED_BACKGROUND: 20,
  CLOUD_SPEED_FOREGROUND: 50,
  CLOUD_COUNT_BACKGROUND: 4,
  CLOUD_COUNT_FOREGROUND: 3,
  LOGICAL_WIDTH: 480,
  LOGICAL_HEIGHT: 640,
  SCORE_BAR_HEIGHT: 40,
  MAX_DELTA_TIME: 100,
  KIRO_SPRITE_SIZE: 40,
  KIRO_HITBOX_RADIUS: 14,
  PIPE_WIDTH: 52,
  PIPE_CAP_WIDTH: 64,
  PIPE_CAP_HEIGHT: 20,
  SCREEN_SHAKE_DURATION: 400,
  SCREEN_SHAKE_MAGNITUDE: 8,
  SCORE_POPUP_DURATION: 600,
  PARTICLE_LIFETIME: 500,
  PARTICLES_PER_FRAME: 2,
  PARTICLE_SPEED: 60,
};

describe('config validation', () => {
  test('valid JSON passes without throwing', () => {
    expect(() => validateConfig(valid)).not.toThrow();
  });

  test('missing required key throws with a message naming the key', () => {
    const { GRAVITY: _ignored, ...rest } = valid;
    expect(() => validateConfig(rest)).toThrow(/GRAVITY/);
  });

  test('non-finite value throws', () => {
    expect(() => validateConfig({ ...valid, PIPE_SPEED: null })).toThrow(/PIPE_SPEED/);
    expect(() => validateConfig({ ...valid, GAP_SIZE: 'wide' })).toThrow(/GAP_SIZE/);
  });

  test('loadConfig applies named exports after a successful fetch', async () => {
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      json: async () => valid,
    }));
    await loadConfig();
    expect(GRAVITY).toBe(800);
    vi.unstubAllGlobals();
  });
});
