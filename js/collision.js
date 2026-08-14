// collision.js — Collision_Detector: Ghosty circle vs pipes and playfield bounds
import {
  KIRO_HITBOX_RADIUS,
  LOGICAL_HEIGHT,
  PIPE_WIDTH,
  SCORE_BAR_HEIGHT,
} from './config.js';

export function circleVsRect(cx, cy, radius, rect) {
  const closestX = cx < rect.left ? rect.left : cx > rect.right ? rect.right : cx;
  const closestY = cy < rect.top ? rect.top : cy > rect.bottom ? rect.bottom : cy;

  const dx = cx - closestX;
  const dy = cy - closestY;
  return (dx * dx + dy * dy) < (radius * radius);
}

export function checkPipeCollision(kiro, pipes) {
  const cx = kiro.x;
  const cy = kiro.y;
  const radius = KIRO_HITBOX_RADIUS;
  const groundY = LOGICAL_HEIGHT - SCORE_BAR_HEIGHT;

  for (const pipe of pipes) {
    if (cx + radius < pipe.x) {
      continue;
    }
    if (cx - radius > pipe.x + PIPE_WIDTH) {
      continue;
    }

    const pipeRight = pipe.x + pipe.width;
    const topBottom = pipe.gapY - pipe.gapSize / 2;
    if (circleVsRect(cx, cy, radius, {
      left: pipe.x,
      top: 0,
      right: pipeRight,
      bottom: topBottom,
    })) {
      return true;
    }

    const botTop = pipe.gapY + pipe.gapSize / 2;
    if (circleVsRect(cx, cy, radius, {
      left: pipe.x,
      top: botTop,
      right: pipeRight,
      bottom: groundY,
    })) {
      return true;
    }
  }

  return false;
}

export function checkBoundaryCollision(kiro) {
  const radius = KIRO_HITBOX_RADIUS;
  const groundY = LOGICAL_HEIGHT - SCORE_BAR_HEIGHT;

  if (kiro.y - radius < 0) {
    return true;
  }
  if (kiro.y + radius > groundY) {
    return true;
  }
  return false;
}
