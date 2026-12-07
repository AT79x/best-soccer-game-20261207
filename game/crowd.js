// SENJA FC — crowd & momentum (system 5). One job: the 0–100 crowd meter,
// its events, and the home boost at 70+.
import { CROWD } from './constants.js';
import { clamp } from './rng.js';

export function addCrowd(state, delta) {
  state.crowd = clamp(state.crowd + delta, 0, 100);
}

export function onGoalFor(state, teamKey) {
  if (teamKey === 'home') {
    addCrowd(state, CROWD.goal); // +35
    state.crowdWave = 1;
  } else {
    addCrowd(state, CROWD.conceded); // -20
    state.crowdWave = 0.4;
  }
}

export function onBigSave(state) {
  addCrowd(state, CROWD.bigSave); // +15
}

export function homeBoostActive(state) {
  return state.crowd >= CROWD.boostAt;
}

// Confetti particles spawned on a Senja goal.
export function spawnConfetti(state, x, y) {
  const rng = state.rng;
  const colors = ['#ffb02e', '#ffffff', '#1fb6a6', '#ff5a5a', '#f4f1e4'];
  for (let i = 0; i < 90; i++) {
    state.confetti.push({
      x: x + (rng() - 0.5) * 160,
      y: y + (rng() - 0.5) * 60,
      vx: (rng() - 0.5) * 260,
      vy: -120 - rng() * 220,
      rot: rng() * Math.PI * 2,
      vr: (rng() - 0.5) * 12,
      color: colors[i % colors.length],
      life: 1.6 + rng() * 0.8,
      size: 4 + rng() * 5,
    });
  }
}

export function stepConfetti(state, dt) {
  for (const c of state.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 420 * dt;
    c.rot += c.vr * dt;
    c.life -= dt;
  }
  state.confetti = state.confetti.filter((c) => c.life > 0 && c.y < 740);
  if (state.crowdWave > 0) state.crowdWave = Math.max(0, state.crowdWave - dt * 0.45);
  if (state.netRipple > 0) state.netRipple = Math.max(0, state.netRipple - dt * 0.8);
}
