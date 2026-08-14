import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  createScoreManager,
  getHighScore,
  getScore,
  incrementScore,
  resetScore,
} from '../js/score.js';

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

describe('score unit', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', mockStorage());
  });

  test('incrementScore increases from 0 to 1', () => {
    const manager = createScoreManager();
    incrementScore(manager);
    expect(getScore(manager)).toBe(1);
  });

  test('incrementScore updates high score when beaten', () => {
    const manager = createScoreManager();
    incrementScore(manager);
    expect(getHighScore(manager)).toBe(1);
  });

  test('incrementScore does not lower an existing high score', () => {
    localStorage.setItem('flappyKiroHighScore', '10');
    const manager = createScoreManager();
    incrementScore(manager);
    expect(getHighScore(manager)).toBe(10);
  });

  test('resetScore returns current score to 0 and keeps high score', () => {
    const manager = createScoreManager();
    incrementScore(manager);
    incrementScore(manager);
    resetScore(manager);
    expect(getScore(manager)).toBe(0);
    expect(getHighScore(manager)).toBe(2);
  });
});
