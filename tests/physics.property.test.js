import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { applyFlap, applyGravity, createKiroState, integratePosition } from '../js/physics.js';
import { capDeltaTime } from '../js/game.js';
import {
  FLAP_VELOCITY,
  MAX_DELTA_TIME,
  TERMINAL_VELOCITY,
} from '../js/config.js';

const dtArb = fc.float({ min: Math.fround(0.001), max: Math.fround(MAX_DELTA_TIME / 1000), noNaN: true });

describe('physics properties', () => {
  // Feature: flappy-kiro, Property 1: terminal velocity is an absolute upper bound
  test('vy never exceeds TERMINAL_VELOCITY after any sequence of gravity steps', () => {
    fc.assert(fc.property(
      fc.float({ min: Math.fround(-2000), max: Math.fround(2000), noNaN: true }),
      fc.array(dtArb, { minLength: 1, maxLength: 100 }),
      (initialVy, dtSequence) => {
        const kiro = createKiroState(0, 320);
        kiro.vy = initialVy;
        for (const dt of dtSequence) {
          applyGravity(kiro, dt);
        }
        return kiro.vy <= TERMINAL_VELOCITY;
      },
    ), { numRuns: 200 });
  });

  // Feature: flappy-kiro, Property 2: No teleportation
  test('new_y equals old_y + vy * dt within floating-point epsilon', () => {
    fc.assert(fc.property(
      fc.float({ min: Math.fround(-1000), max: Math.fround(1000), noNaN: true }),
      fc.float({ min: Math.fround(-2000), max: Math.fround(2000), noNaN: true }),
      dtArb,
      (y, vy, dt) => {
        const kiro = createKiroState(120, y);
        kiro.vy = vy;
        integratePosition(kiro, dt);
        return Math.abs(kiro.y - (y + vy * dt)) < 1e-6;
      },
    ), { numRuns: 200 });
  });

  // Feature: flappy-kiro, Property 3: Flap unconditionally overrides velocity
  test('after applyFlap, vy is exactly FLAP_VELOCITY', () => {
    fc.assert(fc.property(
      fc.float({ min: Math.fround(-5000), max: Math.fround(5000), noNaN: true }),
      (vy) => {
        const kiro = createKiroState(0, 0);
        kiro.vy = vy;
        applyFlap(kiro);
        return kiro.vy === FLAP_VELOCITY;
      },
    ), { numRuns: 200 });
  });

  // Feature: flappy-kiro, Property 11: Delta-time cap prevents large physics steps
  test('capped dt never exceeds MAX_DELTA_TIME / 1000', () => {
    fc.assert(fc.property(
      fc.float({ min: Math.fround(0), max: Math.fround(10), noNaN: true }),
      (rawDt) => capDeltaTime(rawDt) <= MAX_DELTA_TIME / 1000 + Number.EPSILON,
    ), { numRuns: 200 });
  });
});
