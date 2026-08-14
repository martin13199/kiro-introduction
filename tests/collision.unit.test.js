import { describe, expect, test } from 'vitest';
import { circleVsRect } from '../js/collision.js';

describe('circleVsRect', () => {
  const rect = { left: 0, top: 0, right: 10, bottom: 10 };

  test('centre inside rect is a collision', () => {
    expect(circleVsRect(5, 5, 2, rect)).toBe(true);
  });

  test('centre outside by more than radius is not a collision', () => {
    expect(circleVsRect(20, 5, 2, rect)).toBe(false);
  });

  test('centre on a corner at exactly radius distance is not a collision', () => {
    expect(circleVsRect(-3, -4, 5, rect)).toBe(false);
  });

  test('zero-radius circle at the closest point is not a collision', () => {
    expect(circleVsRect(0, 0, 0, rect)).toBe(false);
  });
});
