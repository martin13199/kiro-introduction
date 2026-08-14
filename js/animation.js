// animation.js — Ghosty sprite animation state machine (idle / flap / death)

const ANIM_FRAMES = {
  idle: { frames: [0, 1], fps: 6, loop: true, freezeOnLast: false },
  flap: { frames: [2, 3], fps: 16, loop: false, freezeOnLast: false },
  death: { frames: [4, 5], fps: 10, loop: false, freezeOnLast: true },
};

export function createAnimState() {
  return {
    state: 'idle',
    currentFrame: 0,
    frameTimer: 0,
  };
}

export function getSheetFrame(anim) {
  const definition = ANIM_FRAMES[anim.state];
  return definition.frames[anim.currentFrame];
}

export function updateAnimation(anim, dt) {
  const definition = ANIM_FRAMES[anim.state];
  const msPerFrame = 1000 / definition.fps;

  anim.frameTimer += dt * 1000;

  if (anim.frameTimer >= msPerFrame) {
    anim.frameTimer -= msPerFrame;
    anim.currentFrame++;

    if (anim.currentFrame >= definition.frames.length) {
      if (definition.loop) {
        anim.currentFrame = 0;
      } else if (definition.freezeOnLast) {
        anim.currentFrame = definition.frames.length - 1;
      } else {
        anim.currentFrame = 0;
        anim.frameTimer = 0;
        anim.state = 'idle';
      }
    }
  }
}

export function triggerFlapAnim(anim) {
  if (anim.state === 'death') {
    return;
  }
  anim.state = 'flap';
  anim.currentFrame = 0;
  anim.frameTimer = 0;
}

export function triggerDeathAnim(anim) {
  anim.state = 'death';
  anim.currentFrame = 0;
  anim.frameTimer = 0;
}

export function resetAnim(anim) {
  anim.state = 'idle';
  anim.currentFrame = 0;
  anim.frameTimer = 0;
}
