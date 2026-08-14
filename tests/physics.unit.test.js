import { describe, expect, test } from 'vitest';
import {
  applyFlap,
  applyGravity,
  createKiroState,
  integratePosition,
  updateRotation,
} from '../js/physics.js';
import { FLAP_VELOCITY, GRAVITY, TERMINAL_VELOCITY } from '../js/config.js';

describe('physics unit', () => {
  test('applyGravity from rest equals GRAVITY * dt', () => {
    const kiro = createKiroState(0, 0);
    applyGravity(kiro, 0.016);
    expect(kiro.vy).toBeCloseTo(GRAVITY * 0.016);
  });

  test('applyGravity does not exceed TERMINAL_VELOCITY', () => {
    const kiro = createKiroState(0, 0);
    kiro.vy = TERMINAL_VELOCITY;
    applyGravity(kiro, 0.016);
    expect(kiro.vy).toBe(TERMINAL_VELOCITY);
  });

  test('applyFlap sets vy to FLAP_VELOCITY from any start', () => {
    const kiro = createKiroState(0, 0);
    kiro.vy = 999;
    applyFlap(kiro);
    expect(kiro.vy).toBe(FLAP_VELOCITY);
  });

  test('integratePosition changes y by vy * dt', () => {
    const kiro = createKiroState(0, 100);
    kiro.vy = 50;
    integratePosition(kiro, 0.02);
    expect(kiro.y).toBeCloseTo(101);
  });

  test('updateRotation maps terminal and flap velocities', () => {
    const kiro = createKiroState(0, 0);
    kiro.vy = TERMINAL_VELOCITY;
    updateRotation(kiro);
    expect(kiro.rotation).toBe(90);

    kiro.vy = FLAP_VELOCITY;
    updateRotation(kiro);
    expect(kiro.rotation).toBe(-30);
  });
});
