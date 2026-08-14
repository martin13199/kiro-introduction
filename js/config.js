// config.js — loads config.json, validates, re-exports named constants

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

export let GRAVITY;
export let FLAP_VELOCITY;
export let TERMINAL_VELOCITY;
export let PIPE_SPEED;
export let PIPE_SPEED_INCREMENT;
export let MAX_PIPE_SPEED;
export let PIPE_SPACING;
export let GAP_SIZE;
export let MIN_GAP_SIZE;
export let GAP_SIZE_DECREMENT;
export let DIFFICULTY_THRESHOLDS;
export let CLOUD_SPEED_BACKGROUND;
export let CLOUD_SPEED_FOREGROUND;
export let CLOUD_COUNT_BACKGROUND;
export let CLOUD_COUNT_FOREGROUND;
export let LOGICAL_WIDTH;
export let LOGICAL_HEIGHT;
export let SCORE_BAR_HEIGHT;
export let MAX_DELTA_TIME;
export let KIRO_SPRITE_SIZE;
export let KIRO_HITBOX_RADIUS;
export let PIPE_WIDTH;
export let PIPE_CAP_WIDTH;
export let PIPE_CAP_HEIGHT;
export let SCREEN_SHAKE_DURATION;
export let SCREEN_SHAKE_MAGNITUDE;
export let SCORE_POPUP_DURATION;
export let PARTICLE_LIFETIME;
export let PARTICLES_PER_FRAME;
export let PARTICLE_SPEED;

export function getConfig() {
  return _config;
}

export function _applyConfig(cfg) {
  GRAVITY = cfg.GRAVITY;
  FLAP_VELOCITY = cfg.FLAP_VELOCITY;
  TERMINAL_VELOCITY = cfg.TERMINAL_VELOCITY;
  PIPE_SPEED = cfg.PIPE_SPEED;
  PIPE_SPEED_INCREMENT = cfg.PIPE_SPEED_INCREMENT;
  MAX_PIPE_SPEED = cfg.MAX_PIPE_SPEED;
  PIPE_SPACING = cfg.PIPE_SPACING;
  GAP_SIZE = cfg.GAP_SIZE;
  MIN_GAP_SIZE = cfg.MIN_GAP_SIZE;
  GAP_SIZE_DECREMENT = cfg.GAP_SIZE_DECREMENT;
  DIFFICULTY_THRESHOLDS = Object.freeze([...cfg.DIFFICULTY_THRESHOLDS]);
  CLOUD_SPEED_BACKGROUND = cfg.CLOUD_SPEED_BACKGROUND;
  CLOUD_SPEED_FOREGROUND = cfg.CLOUD_SPEED_FOREGROUND;
  CLOUD_COUNT_BACKGROUND = cfg.CLOUD_COUNT_BACKGROUND;
  CLOUD_COUNT_FOREGROUND = cfg.CLOUD_COUNT_FOREGROUND;
  LOGICAL_WIDTH = cfg.LOGICAL_WIDTH;
  LOGICAL_HEIGHT = cfg.LOGICAL_HEIGHT;
  SCORE_BAR_HEIGHT = cfg.SCORE_BAR_HEIGHT;
  MAX_DELTA_TIME = cfg.MAX_DELTA_TIME;
  KIRO_SPRITE_SIZE = cfg.KIRO_SPRITE_SIZE;
  KIRO_HITBOX_RADIUS = cfg.KIRO_HITBOX_RADIUS;
  PIPE_WIDTH = cfg.PIPE_WIDTH;
  PIPE_CAP_WIDTH = cfg.PIPE_CAP_WIDTH;
  PIPE_CAP_HEIGHT = cfg.PIPE_CAP_HEIGHT;
  SCREEN_SHAKE_DURATION = cfg.SCREEN_SHAKE_DURATION;
  SCREEN_SHAKE_MAGNITUDE = cfg.SCREEN_SHAKE_MAGNITUDE;
  SCORE_POPUP_DURATION = cfg.SCORE_POPUP_DURATION;
  PARTICLE_LIFETIME = cfg.PARTICLE_LIFETIME;
  PARTICLES_PER_FRAME = cfg.PARTICLES_PER_FRAME;
  PARTICLE_SPEED = cfg.PARTICLE_SPEED;
}

export function validateConfig(cfg) {
  const missing = REQUIRED_KEYS.filter((key) => !Object.prototype.hasOwnProperty.call(cfg, key));
  if (missing.length > 0) {
    throw new Error(`config.json is missing required keys: ${missing.join(', ')}`);
  }

  for (const key of REQUIRED_KEYS) {
    const value = cfg[key];
    if (key === 'DIFFICULTY_THRESHOLDS') {
      if (!Array.isArray(value) || value.length === 0) {
        throw new Error(`config.json key DIFFICULTY_THRESHOLDS must be a non-empty array`);
      }
      if (value.some((n) => typeof n !== 'number' || !Number.isFinite(n))) {
        throw new Error(`config.json key DIFFICULTY_THRESHOLDS must contain only finite numbers`);
      }
      continue;
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new Error(`config.json key ${key} must be a finite number`);
    }
  }
}

export async function loadConfig() {
  const response = await fetch('config.json');
  if (!response.ok) {
    throw new Error(`Failed to load config.json: ${response.status}`);
  }
  const cfg = await response.json();
  validateConfig(cfg);
  _config = Object.freeze(cfg);
  _applyConfig(_config);
  return _config;
}
