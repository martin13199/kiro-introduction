import { beforeEach, describe, expect, test, vi } from 'vitest';
import fc from 'fast-check';
import { createScoreManager, getScore, incrementScore } from '../js/score.js';

function mockStorage() {
  let store = {};
  return {
    getItem: (key) => store[key] ?? null,
    setItem: (key, value) => {
      store[key] = String(value);
    },
    clear: () => {
      store = {};
    },
  };
}

describe('score properties', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', mockStorage());
  });

  // Feature: flappy-kiro, Property 6: Score is strictly monotonically non-decreasing during play
  test('getScore never decreases across incrementScore calls', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 80 }),
      (count) => {
        const manager = createScoreManager();
        let previous = getScore(manager);
        for (let i = 0; i < count; i++) {
          incrementScore(manager);
          const current = getScore(manager);
          if (current < previous) {
            return false;
          }
          previous = current;
        }
        return true;
      },
    ), { numRuns: 200 });
  });
});
