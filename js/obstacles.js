// obstacles.js — Obstacle_Manager: wall (pipe) spawn, scroll, difficulty, bounds
import {
  DIFFICULTY_THRESHOLDS,
  GAP_SIZE,
  GAP_SIZE_DECREMENT,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  MAX_PIPE_SPEED,
  MIN_GAP_SIZE,
  PIPE_CAP_HEIGHT,
  PIPE_SPACING,
  PIPE_SPEED,
  PIPE_SPEED_INCREMENT,
  PIPE_WIDTH,
  SCORE_BAR_HEIGHT,
} from './config.js';

export function createObstacleManager() {
  return {
    pipes: [],
    currentPipeSpeed: PIPE_SPEED,
    currentGapSize: GAP_SIZE,
    nextDifficultyIndex: 0,
  };
}

function spawnPipe(manager) {
  const halfGap = manager.currentGapSize / 2;
  const minGapY = PIPE_CAP_HEIGHT + halfGap;
  const maxGapY = (LOGICAL_HEIGHT - SCORE_BAR_HEIGHT) - PIPE_CAP_HEIGHT - halfGap;
  const gapY = minGapY + Math.random() * (maxGapY - minGapY);

  manager.pipes.push({
    x: LOGICAL_WIDTH,
    gapY,
    gapSize: manager.currentGapSize,
    width: PIPE_WIDTH,
    scored: false,
  });
}

export function getPipeCollisionBounds(pipe) {
  const groundY = LOGICAL_HEIGHT - SCORE_BAR_HEIGHT;
  return {
    top: {
      left: pipe.x,
      top: 0,
      right: pipe.x + pipe.width,
      bottom: pipe.gapY - pipe.gapSize / 2,
    },
    bottom: {
      left: pipe.x,
      top: pipe.gapY + pipe.gapSize / 2,
      right: pipe.x + pipe.width,
      bottom: groundY,
    },
  };
}

export function updateObstacles(manager, dt) {
  const pipes = manager.pipes;
  const dx = manager.currentPipeSpeed * dt;

  for (let i = 0; i < pipes.length; i++) {
    pipes[i].x -= dx;
  }

  for (let i = pipes.length - 1; i >= 0; i--) {
    if (pipes[i].x + PIPE_WIDTH <= 0) {
      pipes[i] = pipes[pipes.length - 1];
      pipes.pop();
    }
  }

  let rightmostX = -Infinity;
  for (let i = 0; i < pipes.length; i++) {
    if (pipes[i].x > rightmostX) {
      rightmostX = pipes[i].x;
    }
  }

  if (LOGICAL_WIDTH - rightmostX >= PIPE_SPACING) {
    spawnPipe(manager);
  }
}

export function checkScoring(manager, kiroX, onScore) {
  const pipes = manager.pipes;
  for (let i = 0; i < pipes.length; i++) {
    const pipe = pipes[i];
    if (!pipe.scored && kiroX > pipe.x + pipe.width / 2) {
      pipe.scored = true;
      onScore();
    }
  }
}

export function applyDifficulty(manager, score) {
  let changed = false;
  while (
    manager.nextDifficultyIndex < DIFFICULTY_THRESHOLDS.length &&
    score >= DIFFICULTY_THRESHOLDS[manager.nextDifficultyIndex]
  ) {
    manager.currentPipeSpeed = Math.min(
      manager.currentPipeSpeed + PIPE_SPEED_INCREMENT,
      MAX_PIPE_SPEED,
    );
    manager.currentGapSize = Math.max(
      manager.currentGapSize - GAP_SIZE_DECREMENT,
      MIN_GAP_SIZE,
    );
    manager.nextDifficultyIndex++;
    changed = true;
  }
  return changed;
}

export function resetObstacles(manager) {
  manager.pipes.length = 0;
  manager.currentPipeSpeed = PIPE_SPEED;
  manager.currentGapSize = GAP_SIZE;
  manager.nextDifficultyIndex = 0;
}
