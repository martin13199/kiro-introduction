// game.js — top-level orchestrator: rAF loop, state machine, subsystem wiring
import { loadConfig, LOGICAL_HEIGHT, LOGICAL_WIDTH, MAX_DELTA_TIME, PARTICLES_PER_FRAME } from './config.js';
import { loadAssets } from './assets.js';
import {
  applyFlap,
  applyGravity,
  createKiroState,
  integratePosition,
  resetKiro,
  updateRotation,
} from './physics.js';
import { createInputHandler } from './input.js';
import {
  applyDifficulty,
  checkScoring,
  createObstacleManager,
  resetObstacles,
  updateObstacles,
} from './obstacles.js';
import { checkBoundaryCollision, checkPipeCollision } from './collision.js';
import {
  createScoreManager,
  getHighScore,
  getScore,
  incrementScore,
  resetScore,
} from './score.js';
import {
  createAudioManager,
  playGameOver,
  playJump,
  playScore,
  startMusic,
  stopMusic,
} from './audio.js';
import {
  clearParticles,
  createParticleSystem,
  spawnParticles,
  updateParticles,
} from './particles.js';
import { createCloudSystem, resetClouds, updateClouds } from './clouds.js';
import {
  addScorePopup,
  createRenderer,
  render,
  startScreenShake,
  triggerDifficultyFlash,
} from './renderer.js';
import {
  createAnimState,
  getSheetFrame,
  resetAnim,
  triggerDeathAnim,
  triggerFlapAnim,
  updateAnimation,
} from './animation.js';

export const GameState = Object.freeze({
  START: 'start',
  PLAYING: 'playing',
  GAME_OVER: 'game-over',
});

const ALLOWED_TRANSITIONS = Object.freeze({
  [GameState.START]: [GameState.PLAYING],
  [GameState.PLAYING]: [GameState.GAME_OVER],
  [GameState.GAME_OVER]: [GameState.START],
});

export function transition(state, event) {
  if (event === 'flap' && state === GameState.START) {
    return GameState.PLAYING;
  }
  if (event === 'collision' && state === GameState.PLAYING) {
    return GameState.GAME_OVER;
  }
  if (event === 'flap' && state === GameState.GAME_OVER) {
    return GameState.START;
  }
  return state;
}

let gameState = GameState.START;
let lastTimestamp = 0;
let rafId = null;

let canvas;
let renderer;
let kiro;
let anim;
let obstacleManager;
let scoreManager;
let audioManager;
let particleSystem;
let cloudSystem;
let assets;

export function isAllowedTransition(from, to) {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function capDeltaTime(rawDt) {
  return Math.min(rawDt, MAX_DELTA_TIME / 1000);
}

function onStateEnter(state) {
  switch (state) {
    case GameState.PLAYING:
      startMusic(audioManager);
      break;

    case GameState.GAME_OVER:
      stopMusic(audioManager);
      playGameOver(audioManager);
      startScreenShake(renderer);
      triggerDeathAnim(anim);
      break;

    case GameState.START:
      resetObstacles(obstacleManager);
      resetScore(scoreManager);
      resetKiro(kiro);
      clearParticles(particleSystem);
      resetAnim(anim);
      resetClouds(cloudSystem);
      break;

    default:
      break;
  }
}

function transitionTo(newState) {
  if (!isAllowedTransition(gameState, newState)) {
    console.warn(`Invalid transition: ${gameState} → ${newState}`);
    return;
  }
  gameState = newState;
  onStateEnter(newState);
}

function onFlap() {
  if (gameState === GameState.START) {
    transitionTo(GameState.PLAYING);
    applyFlap(kiro);
    triggerFlapAnim(anim);
    playJump(audioManager);
    return;
  }
  if (gameState === GameState.PLAYING) {
    applyFlap(kiro);
    triggerFlapAnim(anim);
    playJump(audioManager);
    return;
  }
  if (gameState === GameState.GAME_OVER) {
    transitionTo(GameState.START);
  }
}

function onScore() {
  incrementScore(scoreManager);
  playScore(audioManager);
  addScorePopup(renderer, kiro.x + 10, kiro.y - 30);
  const changed = applyDifficulty(obstacleManager, getScore(scoreManager));
  if (changed) {
    triggerDifficultyFlash(renderer);
  }
}

function buildRenderState(timestamp, dt) {
  return {
    gameState,
    kiro,
    anim,
    sheetFrame: getSheetFrame(anim),
    pipes: obstacleManager.pipes,
    particles: particleSystem.pool,
    clouds: {
      background: cloudSystem.background,
      foreground: cloudSystem.foreground,
    },
    score: getScore(scoreManager),
    highScore: getHighScore(scoreManager),
    isNewBest: scoreManager.isNewBest,
    assets,
    timestamp,
    dt,
  };
}

function update(dt) {
  updateAnimation(anim, dt);

  if (gameState !== GameState.PLAYING) {
    return;
  }

  applyGravity(kiro, dt);
  integratePosition(kiro, dt);
  updateRotation(kiro);
  updateObstacles(obstacleManager, dt);
  checkScoring(obstacleManager, kiro.x, onScore);
  updateClouds(cloudSystem, dt);
  spawnParticles(particleSystem, kiro, PARTICLES_PER_FRAME);
  updateParticles(particleSystem, dt);

  if (checkPipeCollision(kiro, obstacleManager.pipes) || checkBoundaryCollision(kiro)) {
    transitionTo(GameState.GAME_OVER);
  }
}

function gameLoop(timestamp) {
  const dt = capDeltaTime((timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;

  update(dt);
  render(renderer, buildRenderState(timestamp, dt));
  rafId = requestAnimationFrame(gameLoop);
}

function startLoop() {
  lastTimestamp = performance.now();
  rafId = requestAnimationFrame(gameLoop);
}

export async function init() {
  await loadConfig();
  assets = await loadAssets();

  canvas = document.getElementById('gameCanvas');
  if (!canvas) {
    throw new Error('Missing #gameCanvas element');
  }

  renderer = createRenderer(canvas);
  kiro = createKiroState(LOGICAL_WIDTH * 0.25, LOGICAL_HEIGHT * 0.45);
  anim = createAnimState();
  obstacleManager = createObstacleManager();
  scoreManager = createScoreManager();
  audioManager = createAudioManager(assets);
  particleSystem = createParticleSystem(100);
  cloudSystem = createCloudSystem();

  createInputHandler(onFlap, canvas);

  gameState = GameState.START;
  onStateEnter(GameState.START);
  startLoop();
}

if (typeof document !== 'undefined' && document.getElementById('gameCanvas')) {
  init().catch((error) => {
    console.error('Game failed to initialise:', error);
  });
}
