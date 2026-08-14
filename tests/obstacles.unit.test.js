import { describe, expect, test } from 'vitest';
import {
  applyDifficulty,
  createObstacleManager,
  resetObstacles,
  updateObstacles,
} from '../js/obstacles.js';
import {
  DIFFICULTY_THRESHOLDS,
  GAP_SIZE,
  MAX_PIPE_SPEED,
  MIN_GAP_SIZE,
  PIPE_SPEED,
} from '../js/config.js';

describe('obstacles unit', () => {
  test('applyDifficulty below first threshold does nothing', () => {
    const manager = createObstacleManager();
    const changed = applyDifficulty(manager, DIFFICULTY_THRESHOLDS[0] - 1);
    expect(changed).toBe(false);
    expect(manager.currentPipeSpeed).toBe(PIPE_SPEED);
  });

  test('applyDifficulty at first threshold increments speed once', () => {
    const manager = createObstacleManager();
    const changed = applyDifficulty(manager, DIFFICULTY_THRESHOLDS[0]);
    expect(changed).toBe(true);
    expect(manager.nextDifficultyIndex).toBe(1);
  });

  test('repeated calls at the same score cross a threshold only once', () => {
    const manager = createObstacleManager();
    applyDifficulty(manager, DIFFICULTY_THRESHOLDS[0]);
    const again = applyDifficulty(manager, DIFFICULTY_THRESHOLDS[0]);
    expect(again).toBe(false);
    expect(manager.nextDifficultyIndex).toBe(1);
  });

  test('pipe speed and gap stay within caps', () => {
    const manager = createObstacleManager();
    applyDifficulty(manager, 10_000);
    expect(manager.currentPipeSpeed).toBeLessThanOrEqual(MAX_PIPE_SPEED);
    expect(manager.currentGapSize).toBeGreaterThanOrEqual(MIN_GAP_SIZE);
  });

  test('resetObstacles clears pipes and restores initial values', () => {
    const manager = createObstacleManager();
    updateObstacles(manager, 0.016);
    applyDifficulty(manager, DIFFICULTY_THRESHOLDS[0]);
    resetObstacles(manager);
    expect(manager.pipes).toHaveLength(0);
    expect(manager.currentPipeSpeed).toBe(PIPE_SPEED);
    expect(manager.currentGapSize).toBe(GAP_SIZE);
    expect(manager.nextDifficultyIndex).toBe(0);
  });
});
