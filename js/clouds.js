// clouds.js — Cloud_System: two parallax layers with wrap-around
import {
  CLOUD_COUNT_BACKGROUND,
  CLOUD_COUNT_FOREGROUND,
  CLOUD_SPEED_BACKGROUND,
  CLOUD_SPEED_FOREGROUND,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
} from './config.js';

function spawnCloud(layer, initialX) {
  const speed = layer === 'background'
    ? CLOUD_SPEED_BACKGROUND
    : CLOUD_SPEED_FOREGROUND;
  const blobCount = 3 + Math.floor(Math.random() * 3);
  const blobs = [];
  for (let i = 0; i < blobCount; i++) {
    blobs.push({
      dx: (Math.random() - 0.5) * 50,
      dy: (Math.random() - 0.5) * 18,
      rx: 18 + Math.random() * 28,
      ry: 10 + Math.random() * 14,
    });
  }

  return {
    x: initialX ?? LOGICAL_WIDTH + Math.random() * 120,
    y: 20 + Math.random() * (LOGICAL_HEIGHT * 0.55),
    layer,
    speed,
    alpha: 0.3 + Math.random() * 0.3,
    blobs,
  };
}

function fillLayer(layer, count) {
  const clouds = [];
  for (let i = 0; i < count; i++) {
    clouds.push(spawnCloud(layer, (i / count) * LOGICAL_WIDTH));
  }
  return clouds;
}

export function createCloudSystem() {
  return {
    background: fillLayer('background', CLOUD_COUNT_BACKGROUND),
    foreground: fillLayer('foreground', CLOUD_COUNT_FOREGROUND),
  };
}

function updateLayer(clouds, dt) {
  for (let i = 0; i < clouds.length; i++) {
    const cloud = clouds[i];
    cloud.x -= cloud.speed * dt;

    let maxBlobRight = 0;
    for (let b = 0; b < cloud.blobs.length; b++) {
      const extent = cloud.blobs[b].dx + cloud.blobs[b].rx;
      if (extent > maxBlobRight) {
        maxBlobRight = extent;
      }
    }

    if (cloud.x + maxBlobRight < 0) {
      const fresh = spawnCloud(cloud.layer);
      cloud.x = fresh.x;
      cloud.y = fresh.y;
      cloud.alpha = fresh.alpha;
      cloud.blobs = fresh.blobs;
    }
  }
}

export function updateClouds(system, dt) {
  updateLayer(system.background, dt);
  updateLayer(system.foreground, dt);
}

export function resetClouds(system) {
  const fresh = createCloudSystem();
  system.background = fresh.background;
  system.foreground = fresh.foreground;
}
