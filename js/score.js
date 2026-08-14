// score.js — Score_Manager: scoring and localStorage high-score persistence

const HIGH_SCORE_KEY = 'flappyKiroHighScore';

function readHighScore() {
  try {
    return parseInt(localStorage.getItem(HIGH_SCORE_KEY) ?? '0', 10) || 0;
  } catch (error) {
    console.error('Could not read high score from localStorage:', error);
    return 0;
  }
}

function writeHighScore(value) {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(value));
  } catch (error) {
    console.error('Could not save high score to localStorage:', error);
  }
}

export function createScoreManager() {
  return {
    score: 0,
    highScore: readHighScore(),
    isNewBest: false,
  };
}

export function incrementScore(manager) {
  manager.score++;
  if (manager.score > manager.highScore) {
    manager.highScore = manager.score;
    manager.isNewBest = true;
    writeHighScore(manager.highScore);
  }
}

export function resetScore(manager) {
  manager.score = 0;
  manager.isNewBest = false;
}

export function getScore(manager) {
  return manager.score;
}

export function getHighScore(manager) {
  return manager.highScore;
}
