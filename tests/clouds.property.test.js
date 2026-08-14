import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { createCloudSystem, updateClouds } from '../js/clouds.js';
import {
  CLOUD_SPEED_BACKGROUND,
  CLOUD_SPEED_FOREGROUND,
  LOGICAL_WIDTH,
  PIPE_SPEED,
} from '../js/config.js';

describe('cloud properties', () => {
  // Feature: flappy-kiro, Property 9: Cloud speed ordering invariants
  test('background is slower than foreground which is slower than initial pipe speed', () => {
    expect(CLOUD_SPEED_BACKGROUND).toBeLessThan(CLOUD_SPEED_FOREGROUND);
    expect(CLOUD_SPEED_FOREGROUND).toBeLessThan(PIPE_SPEED);
  });

  test('off-screen clouds wrap back to the right of the canvas', () => {
    fc.assert(fc.property(
      fc.integer({ min: 20, max: 80 }),
      (steps) => {
        const system = createCloudSystem();
        for (let i = 0; i < steps; i++) {
          updateClouds(system, 0.5);
        }
        const all = system.background.concat(system.foreground);
        return all.every((cloud) => {
          let maxBlobRight = 0;
          for (const blob of cloud.blobs) {
            const extent = blob.dx + blob.rx;
            if (extent > maxBlobRight) {
              maxBlobRight = extent;
            }
          }
          return cloud.x + maxBlobRight >= 0 || cloud.x >= LOGICAL_WIDTH;
        });
      },
    ), { numRuns: 200 });
  });
});
