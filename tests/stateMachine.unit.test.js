import { describe, expect, test } from 'vitest';
import { GameState, transition } from '../js/game.js';

describe('state machine', () => {
  // Feature: flappy-kiro, Property 7: State machine only permits defined transitions
  test('valid transitions', () => {
    expect(transition(GameState.START, 'flap')).toBe(GameState.PLAYING);
    expect(transition(GameState.PLAYING, 'collision')).toBe(GameState.GAME_OVER);
    expect(transition(GameState.GAME_OVER, 'flap')).toBe(GameState.START);
  });

  test('invalid pairs leave state unchanged', () => {
    expect(transition(GameState.START, 'collision')).toBe(GameState.START);
    expect(transition(GameState.GAME_OVER, 'collision')).toBe(GameState.GAME_OVER);
    expect(transition(GameState.PLAYING, 'flap')).toBe(GameState.PLAYING);
  });
});
