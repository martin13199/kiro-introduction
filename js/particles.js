// particles.js — Particle_System: fixed pool, spawn/update without growing arrays
import { PARTICLE_LIFETIME, PARTICLE_SPEED } from './config.js';

export function createParticleSystem(poolSize) {
  const pool = [];
  for (let i = 0; i < poolSize; i++) {
    pool.push({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0,
      size: 0,
      color: '',
    });
  }
  return { pool };
}

export function spawnParticles(system, kiro, count) {
  for (let n = 0; n < count; n++) {
    let slot = null;
    for (let i = 0; i < system.pool.length; i++) {
      if (system.pool[i].life <= 0) {
        slot = system.pool[i];
        break;
      }
    }
    if (!slot) {
      return;
    }

    slot.x = kiro.x + (Math.random() - 0.5) * 8;
    slot.y = kiro.y + (Math.random() - 0.5) * 8;
    slot.vx = -PARTICLE_SPEED + (Math.random() - 0.5) * 40;
    slot.vy = kiro.vy * 0.3 + (Math.random() - 0.5) * 40;
    slot.life = PARTICLE_LIFETIME;
    slot.maxLife = PARTICLE_LIFETIME;
    slot.size = 2 + Math.random() * 3;
    slot.color = `hsl(${200 + (Math.random() * 60 | 0)}, 80%, 80%)`;
  }
}

export function updateParticles(system, dt) {
  const dtMs = dt * 1000;
  for (let i = 0; i < system.pool.length; i++) {
    const particle = system.pool[i];
    if (particle.life <= 0) {
      continue;
    }
    particle.life -= dtMs;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
  }
}

export function getActiveParticles(system) {
  return system.pool;
}

export function clearParticles(system) {
  for (let i = 0; i < system.pool.length; i++) {
    system.pool[i].life = 0;
  }
}
