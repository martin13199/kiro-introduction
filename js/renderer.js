// renderer.js — Renderer: canvas drawing, overlays, shake, popups, flash
import {
  KIRO_SPRITE_SIZE,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PIPE_CAP_HEIGHT,
  PIPE_CAP_WIDTH,
  PIPE_WIDTH,
  SCORE_BAR_HEIGHT,
  SCORE_POPUP_DURATION,
  SCREEN_SHAKE_DURATION,
  SCREEN_SHAKE_MAGNITUDE,
} from './config.js';

const PALETTE = {
  SKY: '#A8C8E8',
  SKY_STROKE: '#8AACCF',
  PANEL_DARK: '#1A1A2E',
  PANEL_GAME_OVER: '#0D0D1A',
  SCORE_BAR: '#1A1A1A',
  PIPE_BODY: '#2E8B2E',
  PIPE_CAP: '#1E6B1E',
  PIPE_OUTLINE: '#1A5A1A',
  PIPE_HIGHLIGHT: '#4AAF4A',
  TEXT_PRIMARY: '#F0F0F0',
  TEXT_MUTED: '#AAAAAA',
  TEXT_GOLD: '#FFD700',
  TEXT_RED: '#FF6666',
  TEXT_HINT: '#CCCCCC',
  BUTTON_GREEN: '#2E6B1E',
  BUTTON_GREEN_HOVER: '#3A8A28',
  BUTTON_GREEN_ACTIVE: '#1E4A14',
  BUTTON_BLUE: '#2E4A6B',
  BUTTON_TEXT_GREEN: '#AAFFAA',
  BUTTON_TEXT_BLUE: '#AADDFF',
  PANEL_BORDER: '#444466',
  CLOUD_FILL: '#FFFFFF',
  DIFF_FLASH: '#FFFF00',
};

const SPRITE_FRAME_SIZE = 32;
const BG_SEED = 42;
const BG_STROKE_COUNT = 120;

function hexAlpha(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function seededRng(seed) {
  let s = seed;
  return function next() {
    s |= 0;
    s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = t + Math.imul(t ^ (t >>> 7), 61 | t) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRect(ctx, x, y, w, h, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawBackground(ctx) {
  ctx.fillStyle = PALETTE.SKY;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT - SCORE_BAR_HEIGHT);

  ctx.strokeStyle = PALETTE.SKY_STROKE;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.35;

  const rng = seededRng(BG_SEED);
  for (let i = 0; i < BG_STROKE_COUNT; i++) {
    const x = rng() * LOGICAL_WIDTH;
    const y = rng() * (LOGICAL_HEIGHT - SCORE_BAR_HEIGHT);
    const len = 8 + rng() * 18;
    const angle = -0.6 + rng() * 0.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  ctx.globalAlpha = 1.0;
}

function buildBackgroundCache() {
  const offscreen = document.createElement('canvas');
  offscreen.width = LOGICAL_WIDTH;
  offscreen.height = LOGICAL_HEIGHT - SCORE_BAR_HEIGHT;
  const offscreenCtx = offscreen.getContext('2d');
  drawBackground(offscreenCtx);
  return offscreen;
}

function buildScoreBarCache() {
  const offscreen = document.createElement('canvas');
  offscreen.width = LOGICAL_WIDTH;
  offscreen.height = SCORE_BAR_HEIGHT;
  const offscreenCtx = offscreen.getContext('2d');
  offscreenCtx.fillStyle = PALETTE.SCORE_BAR;
  offscreenCtx.fillRect(0, 0, LOGICAL_WIDTH, SCORE_BAR_HEIGHT);
  return offscreen;
}

function drawClouds(ctx, clouds) {
  if (!clouds) {
    return;
  }
  for (let i = 0; i < clouds.length; i++) {
    const cloud = clouds[i];
    ctx.fillStyle = hexAlpha(PALETTE.CLOUD_FILL, cloud.alpha);
    for (let b = 0; b < cloud.blobs.length; b++) {
      const blob = cloud.blobs[b];
      ctx.beginPath();
      ctx.ellipse(
        cloud.x + blob.dx,
        cloud.y + blob.dy,
        blob.rx,
        blob.ry,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }
}

function drawPipeSegment(ctx, x, top, bottom, facingDown) {
  ctx.fillStyle = PALETTE.PIPE_BODY;
  ctx.fillRect(x, top, PIPE_WIDTH, bottom - top);

  const capX = x - (PIPE_CAP_WIDTH - PIPE_WIDTH) / 2;
  const capY = facingDown ? top : bottom - PIPE_CAP_HEIGHT;
  ctx.fillStyle = PALETTE.PIPE_CAP;
  ctx.fillRect(capX, capY, PIPE_CAP_WIDTH, PIPE_CAP_HEIGHT);

  ctx.strokeStyle = PALETTE.PIPE_OUTLINE;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, top, PIPE_WIDTH, bottom - top);
  ctx.strokeRect(capX, capY, PIPE_CAP_WIDTH, PIPE_CAP_HEIGHT);

  ctx.strokeStyle = PALETTE.PIPE_HIGHLIGHT;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 4, top + 2);
  ctx.lineTo(x + 4, bottom - 2);
  ctx.stroke();
}

function drawPipes(ctx, pipes) {
  if (!pipes) {
    return;
  }
  const groundY = LOGICAL_HEIGHT - SCORE_BAR_HEIGHT;
  for (let i = 0; i < pipes.length; i++) {
    const pipe = pipes[i];
    const topBottom = pipe.gapY - pipe.gapSize / 2;
    const botTop = pipe.gapY + pipe.gapSize / 2;
    drawPipeSegment(ctx, pipe.x, 0, topBottom, true);
    drawPipeSegment(ctx, pipe.x, botTop, groundY, false);
  }
}

function drawFallbackKiro(ctx, kiro, sheetFrame) {
  const half = KIRO_SPRITE_SIZE / 2;
  const isDeath = sheetFrame >= 4;
  const isFlap = sheetFrame === 2 || sheetFrame === 3;
  const scaleX = sheetFrame === 1 ? 0.88 : isFlap ? 0.9 : 1;
  const scaleY = sheetFrame === 1 ? 1.08 : isFlap ? 1.12 : isDeath ? 0.85 : 1;

  ctx.beginPath();
  ctx.ellipse(0, 0, half * scaleX, half * scaleY, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#CCCCCC';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = isDeath ? '#AA2222' : '#1A1A1A';
  if (isDeath) {
    ctx.font = 'bold 10px "Courier New", Courier, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('x x', 0, -2);
  } else {
    const eyeH = isFlap ? 4 : 3;
    ctx.beginPath();
    ctx.ellipse(-5, -3, 2, eyeH, 0, 0, Math.PI * 2);
    ctx.ellipse(5, -3, 2, eyeH, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawKiro(ctx, kiro, sheetFrame, spriteSheet) {
  if (!kiro) {
    return;
  }
  const half = KIRO_SPRITE_SIZE / 2;

  ctx.save();
  ctx.translate(kiro.x, kiro.y);
  ctx.rotate(kiro.rotation * (Math.PI / 180));

  if (!spriteSheet) {
    drawFallbackKiro(ctx, kiro, sheetFrame);
    ctx.restore();
    return;
  }

  const sourceX = sheetFrame * SPRITE_FRAME_SIZE;
  ctx.drawImage(
    spriteSheet,
    sourceX,
    0,
    SPRITE_FRAME_SIZE,
    SPRITE_FRAME_SIZE,
    -half,
    -half,
    KIRO_SPRITE_SIZE,
    KIRO_SPRITE_SIZE,
  );
  ctx.restore();
}

function drawParticles(ctx, particles) {
  if (!particles) {
    return;
  }
  for (let i = 0; i < particles.length; i++) {
    const particle = particles[i];
    if (particle.life <= 0) {
      continue;
    }
    const alpha = particle.life / particle.maxLife;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fillStyle = particle.color.replace('hsl', 'hsla').replace(')', `, ${alpha})`);
    ctx.fill();
  }
}

function drawScoreBar(ctx, renderer, score, highScore, isNewBest, gameState) {
  ctx.drawImage(renderer._scoreBarCache, 0, LOGICAL_HEIGHT - SCORE_BAR_HEIGHT);

  const barY = LOGICAL_HEIGHT - SCORE_BAR_HEIGHT / 2;
  const left = `Score: ${score} | High: `;
  const right = String(highScore);

  ctx.font = 'bold 18px "Courier New", Courier, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const leftWidth = ctx.measureText(left).width;
  const totalWidth = leftWidth + ctx.measureText(right).width;
  const startX = (LOGICAL_WIDTH - totalWidth) / 2;

  ctx.fillStyle = PALETTE.TEXT_PRIMARY;
  ctx.fillText(left, startX, barY);
  ctx.fillStyle = (gameState === 'game-over' && isNewBest)
    ? PALETTE.TEXT_GOLD
    : PALETTE.TEXT_PRIMARY;
  ctx.fillText(right, startX + leftWidth, barY);

  ctx.textBaseline = 'alphabetic';
}

function drawButton(ctx, x, y, w, h, label, fillColour, textColour, isHover) {
  ctx.fillStyle = isHover && fillColour === PALETTE.BUTTON_GREEN
    ? PALETTE.BUTTON_GREEN_HOVER
    : fillColour;
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();

  if (isHover) {
    ctx.strokeStyle = textColour;
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, w, h, 4);
    ctx.stroke();
  }

  ctx.font = '16px "Courier New", Courier, monospace';
  ctx.fillStyle = textColour;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function drawStartOverlay(ctx, renderer, timestamp) {
  ctx.fillStyle = hexAlpha(PALETTE.PANEL_DARK, 0.75);
  roundRect(ctx, 90, 90, 300, 60, 6);
  ctx.fill();

  ctx.font = 'bold 28px "Courier New", Courier, monospace';
  ctx.fillStyle = PALETTE.TEXT_PRIMARY;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('* FLAPPY KIRO *', LOGICAL_WIDTH / 2, 120);

  ctx.fillStyle = hexAlpha(PALETTE.PANEL_DARK, 0.65);
  roundRect(ctx, 110, 350, 260, 100, 6);
  ctx.fill();

  drawButton(
    ctx, 150, 368, 180, 36, 'PLAY',
    PALETTE.BUTTON_GREEN, PALETTE.BUTTON_TEXT_GREEN, renderer._hoverPlay,
  );
  drawButton(
    ctx, 150, 414, 180, 36, 'HIGH SCORES',
    PALETTE.BUTTON_BLUE, PALETTE.BUTTON_TEXT_BLUE, renderer._hoverHigh,
  );

  const alpha = 0.4 + 0.4 * Math.abs(Math.sin(timestamp / 600));
  ctx.globalAlpha = alpha;
  ctx.font = '12px "Courier New", Courier, monospace';
  ctx.fillStyle = PALETTE.TEXT_HINT;
  ctx.textAlign = 'center';
  ctx.fillText('press SPACE or tap to begin', LOGICAL_WIDTH / 2, 570);
  ctx.globalAlpha = 1.0;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function drawGameOverOverlay(ctx, renderer, state, timestamp) {
  ctx.save();
  ctx.translate(0, renderer._overlayOffsetY);

  ctx.fillStyle = hexAlpha(PALETTE.PANEL_GAME_OVER, 0.82);
  roundRect(ctx, 80, 180, 320, 220, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.PANEL_BORDER;
  ctx.lineWidth = 2;
  roundRect(ctx, 80, 180, 320, 220, 8);
  ctx.stroke();

  ctx.font = 'bold 26px "Courier New", Courier, monospace';
  ctx.fillStyle = PALETTE.TEXT_RED;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GAME OVER', LOGICAL_WIDTH / 2, 222);

  ctx.strokeStyle = PALETTE.PANEL_BORDER;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(100, 240);
  ctx.lineTo(380, 240);
  ctx.stroke();

  ctx.font = '16px "Courier New", Courier, monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.TEXT_MUTED;
  ctx.fillText('Score', 110, 268);
  ctx.fillText('Best', 110, 294);

  ctx.textAlign = 'right';
  ctx.font = 'bold 16px "Courier New", Courier, monospace';
  ctx.fillStyle = PALETTE.TEXT_PRIMARY;
  ctx.fillText(String(state.score), 370, 268);
  ctx.fillStyle = state.isNewBest ? PALETTE.TEXT_GOLD : PALETTE.TEXT_PRIMARY;
  ctx.fillText(String(state.highScore), 370, 294);

  if (state.isNewBest) {
    ctx.font = '14px "Courier New", Courier, monospace';
    ctx.fillStyle = PALETTE.TEXT_GOLD;
    ctx.textAlign = 'center';
    ctx.fillText('* New Best! *', LOGICAL_WIDTH / 2, 320);
  }

  drawButton(
    ctx, 150, 350, 180, 36, 'PLAY AGAIN',
    PALETTE.BUTTON_GREEN, PALETTE.BUTTON_TEXT_GREEN, renderer._hoverAgain,
  );

  ctx.restore();

  const alpha = 0.4 + 0.4 * Math.abs(Math.sin(timestamp / 600));
  ctx.globalAlpha = alpha;
  ctx.font = '12px "Courier New", Courier, monospace';
  ctx.fillStyle = PALETTE.TEXT_HINT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('press SPACE or tap to retry', LOGICAL_WIDTH / 2, 570);
  ctx.globalAlpha = 1.0;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function drawPopups(ctx, renderer, dt) {
  const dtMs = dt * 1000;
  for (let i = renderer.popups.length - 1; i >= 0; i--) {
    const popup = renderer.popups[i];
    popup.life -= dtMs;
    if (popup.life <= 0) {
      renderer.popups[i] = renderer.popups[renderer.popups.length - 1];
      renderer.popups.pop();
      continue;
    }

    const alpha = popup.life / popup.maxLife;
    const offsetY = (1 - alpha) * 20;
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 16px "Courier New", Courier, monospace';
    ctx.fillStyle = PALETTE.TEXT_GOLD;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('+1', popup.x, popup.y - offsetY);
  }
  ctx.globalAlpha = 1.0;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function pointInRect(lx, ly, x, y, w, h) {
  return lx >= x && lx <= x + w && ly >= y && ly <= y + h;
}

export function resizeCanvas(renderer) {
  const scale = Math.min(
    window.innerWidth / LOGICAL_WIDTH,
    window.innerHeight / LOGICAL_HEIGHT,
  );
  renderer.canvas.style.width = `${LOGICAL_WIDTH * scale}px`;
  renderer.canvas.style.height = `${LOGICAL_HEIGHT * scale}px`;
  renderer._cachedRect = renderer.canvas.getBoundingClientRect();
}

export function createRenderer(canvas) {
  canvas.width = LOGICAL_WIDTH;
  canvas.height = LOGICAL_HEIGHT;

  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const renderer = {
    canvas,
    ctx,
    shakeRemaining: 0,
    popups: [],
    difficultyFlashAlpha: 0,
    _overlayOffsetY: 0,
    _bgCache: buildBackgroundCache(),
    _scoreBarCache: buildScoreBarCache(),
    _cachedRect: canvas.getBoundingClientRect(),
    _hoverPlay: false,
    _hoverHigh: false,
    _hoverAgain: false,
    _resizeAttached: false,
  };

  resizeCanvas(renderer);

  if (!renderer._resizeAttached) {
    window.addEventListener('resize', () => resizeCanvas(renderer));
    renderer._resizeAttached = true;
  }

  canvas.addEventListener('mousemove', (event) => {
    const rect = renderer._cachedRect;
    const lx = (event.clientX - rect.left) * (LOGICAL_WIDTH / rect.width);
    const ly = (event.clientY - rect.top) * (LOGICAL_HEIGHT / rect.height);
    renderer._hoverPlay = pointInRect(lx, ly, 150, 368, 180, 36);
    renderer._hoverHigh = pointInRect(lx, ly, 150, 414, 180, 36);
    renderer._hoverAgain = pointInRect(lx, ly, 150, 350, 180, 36);
  });

  return renderer;
}

export function startScreenShake(renderer) {
  renderer.shakeRemaining = SCREEN_SHAKE_DURATION;
  renderer._overlayOffsetY = 30;
}

export function addScorePopup(renderer, x, y) {
  renderer.popups.push({
    x,
    y,
    value: 1,
    life: SCORE_POPUP_DURATION,
    maxLife: SCORE_POPUP_DURATION,
  });
}

export function triggerDifficultyFlash(renderer) {
  renderer.difficultyFlashAlpha = 0.15;
}

export function render(renderer, state) {
  const ctx = renderer.ctx;
  const dt = state.dt || 0;
  const timestamp = state.timestamp || 0;

  if (renderer._overlayOffsetY > 0) {
    renderer._overlayOffsetY *= Math.pow(0.2, dt);
    if (renderer._overlayOffsetY < 0.5) {
      renderer._overlayOffsetY = 0;
    }
  }

  ctx.save();
  if (renderer.shakeRemaining > 0) {
    const progress = renderer.shakeRemaining / SCREEN_SHAKE_DURATION;
    const magnitude = SCREEN_SHAKE_MAGNITUDE * progress;
    ctx.translate(
      (Math.random() * 2 - 1) * magnitude,
      (Math.random() * 2 - 1) * magnitude,
    );
    renderer.shakeRemaining -= dt * 1000;
    if (renderer.shakeRemaining < 0) {
      renderer.shakeRemaining = 0;
    }
  }

  ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT - SCORE_BAR_HEIGHT);
  ctx.drawImage(renderer._bgCache, 0, 0);

  if (state.clouds) {
    drawClouds(ctx, state.clouds.background);
    drawClouds(ctx, state.clouds.foreground);
  }

  drawPipes(ctx, state.pipes);
  drawKiro(ctx, state.kiro, state.sheetFrame || 0, state.assets && state.assets.kiroSprite);
  drawParticles(ctx, state.particles);

  if (renderer.difficultyFlashAlpha > 0) {
    ctx.fillStyle = hexAlpha(PALETTE.DIFF_FLASH, renderer.difficultyFlashAlpha);
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT - SCORE_BAR_HEIGHT);
    renderer.difficultyFlashAlpha -= dt * 0.75;
    if (renderer.difficultyFlashAlpha < 0) {
      renderer.difficultyFlashAlpha = 0;
    }
  }

  drawPopups(ctx, renderer, dt);
  drawScoreBar(
    ctx,
    renderer,
    state.score,
    state.highScore,
    state.isNewBest,
    state.gameState,
  );

  if (state.gameState === 'start') {
    drawStartOverlay(ctx, renderer, timestamp);
  } else if (state.gameState === 'game-over') {
    drawGameOverOverlay(ctx, renderer, state, timestamp);
  }

  ctx.restore();
}
