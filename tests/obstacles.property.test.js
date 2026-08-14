import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import {
  applyDifficulty,
  createObstacleManager,
  updateObstacles,
} from '../js/obstacles.js';
import {
  LOGICAL_HEIGHT,
  MAX_PIPE_SPEED,
  MIN_GAP_SIZE,
  PIPE_CAP_HEIGHT,
  SCORE_BAR_HEIGHT,
} from '../js/config.js';

describe('obstacles properties', () => {
  // Feature: flappy-kiro, Property 8: Difficulty values bounded by caps
  test('speed and gap stay within caps after any threshold sequence', () => {
    fc.assert(fc.property(
      fc.array(fc.integer({ min: 0, max: 80 }), { minLength: 1, maxLength: 20 }),
      (scores) => {
        const manager = createObstacleManager();
        for (const score of scores) {
          applyDifficulty(manager, score);
        }
        return manager.currentPipeSpeed <= MAX_PIPE_SPEED
          && manager.currentGapSize >= MIN_GAP_SIZE;
      },
    ), { numRuns: 200 });
  });

  // Feature: flappy-kiro, Property 10: Pipe gap centre always within legal spawn range
  test('spawned gapY stays inside the legal vertical range', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 8 }),
      (steps) => {
        const manager = createObstacleManager();
        for (let i = 0; i < steps; i++) {
          updateObstacles(manager, 0.5);
        }
        return manager.pipes.every((pipe) => {
          const minGapY = PIPE_CAP_HEIGHT + pipe.gapSize / 2;
          const maxGapY = LOGICAL_HEIGHT - SCORE_BAR_HEIGHT - PIPE_CAP_HEIGHT - pipe.gapSize / 2;
          return pipe.gapY >= minGapY && pipe.gapY <= maxGapY;
        });
      },
    ), { numRuns: 200 });
  });
});
