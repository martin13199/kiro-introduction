import { describe, expect, test } from 'vitest';
import { checkBoundaryCollision } from '../js/collision.js';
import { KIRO_HITBOX_RADIUS, LOGICAL_HEIGHT, SCORE_BAR_HEIGHT } from '../js/config.js';

describe('checkBoundaryCollision', () => {
  test('ceiling: y = radius - 1 is a collision', () => {
    expect(checkBoundaryCollision({ x: 120, y: KIRO_HITBOX_RADIUS - 1 })).toBe(true);
  });

  test('ground: y just past the score bar is a collision', () => {
    const groundY = LOGICAL_HEIGHT - SCORE_BAR_HEIGHT;
    expect(checkBoundaryCollision({
      x: 120,
      y: groundY - KIRO_HITBOX_RADIUS + 1,
    })).toBe(true);
  });

  test('middle of the playfield is not a collision', () => {
    expect(checkBoundaryCollision({ x: 120, y: LOGICAL_HEIGHT / 2 })).toBe(false);
  });
});
