import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { checkBoundaryCollision, circleVsRect } from '../js/collision.js';
import { KIRO_HITBOX_RADIUS, LOGICAL_HEIGHT, SCORE_BAR_HEIGHT } from '../js/config.js';

describe('collision properties', () => {
  // Feature: flappy-kiro, Property 4: Circle-vs-rectangle collision boundary correctness
  test('collision is true iff distance to closest point is strictly less than radius', () => {
    fc.assert(fc.property(
      fc.record({
        left: fc.integer({ min: -200, max: 200 }),
        top: fc.integer({ min: -200, max: 200 }),
        width: fc.integer({ min: 1, max: 200 }),
        height: fc.integer({ min: 1, max: 200 }),
      }),
      fc.integer({ min: -400, max: 400 }),
      fc.integer({ min: -400, max: 400 }),
      fc.integer({ min: 1, max: 80 }),
      (box, cx, cy, radius) => {
        const rect = {
          left: box.left,
          top: box.top,
          right: box.left + box.width,
          bottom: box.top + box.height,
        };
        const closestX = cx < rect.left ? rect.left : cx > rect.right ? rect.right : cx;
        const closestY = cy < rect.top ? rect.top : cy > rect.bottom ? rect.bottom : cy;
        const distSq = (cx - closestX) ** 2 + (cy - closestY) ** 2;
        const hit = circleVsRect(cx, cy, radius, rect);
        if (distSq < radius * radius) {
          return hit === true;
        }
        return hit === false;
      },
    ), { numRuns: 200 });
  });

  // Feature: flappy-kiro, Property 5: Boundary collision detects all out-of-bounds positions
  test('boundary collision matches ceiling and ground inequalities', () => {
    const groundY = LOGICAL_HEIGHT - SCORE_BAR_HEIGHT;
    fc.assert(fc.property(
      fc.float({ min: Math.fround(-100), max: Math.fround(LOGICAL_HEIGHT + 100), noNaN: true }),
      (y) => {
        const expected = y - KIRO_HITBOX_RADIUS < 0 || y + KIRO_HITBOX_RADIUS > groundY;
        return checkBoundaryCollision({ x: 120, y }) === expected;
      },
    ), { numRuns: 200 });
  });
});
