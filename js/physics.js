// physics.js — Physics_Engine: gravity, flap, delta-time integration for Ghosty (Kiro)
import {
  FLAP_VELOCITY,
  GRAVITY,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  TERMINAL_VELOCITY,
} from './config.js';

export function createKiroState(x, y) {
  return {
    x,
    y,
    vy: 0,
    rotation: 0,
  };
}

export function applyGravity(kiro, dt) {
  kiro.vy += GRAVITY * dt;
  if (kiro.vy > TERMINAL_VELOCITY) {
    kiro.vy = TERMINAL_VELOCITY;
  }
}

export function applyFlap(kiro) {
  // Override — not additive. Consistent jump height regardless of fall speed.
  kiro.vy = FLAP_VELOCITY;
}

export function integratePosition(kiro, dt) {
  kiro.y += kiro.vy * dt;
}

export function updateRotation(kiro) {
  kiro.rotation = Math.max(-30, Math.min(90, (kiro.vy / TERMINAL_VELOCITY) * 90));
}

export function resetKiro(kiro) {
  kiro.x = LOGICAL_WIDTH * 0.25;
  kiro.y = LOGICAL_HEIGHT * 0.45;
  kiro.vy = 0;
  kiro.rotation = 0;
}
