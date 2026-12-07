// SENJA FC — stamina (system 4). One job: drain and regen, and the tired effects
// that make every other system worse below 30 stamina.
import { STAMINA, CROWD } from './constants.js';

export function staminaMax(career) {
  return career.upgrades.paru_baja ? 130 : STAMINA.max;
}

export function isTired(player) {
  return player.stamina < STAMINA.tiredBelow;
}

export function regenBoost(state) {
  // Crowd >= 70 restores +15% regen (system 5 feeds system 4).
  return state.crowd >= CROWD.boostAt ? 1 + CROWD.boostRegen : 1;
}

export function speedMultiplier(state, player) {
  let m = 1;
  if (isTired(player)) m *= STAMINA.tiredSpeedMult;
  return m;
}

export function updateStamina(state, player, dt) {
  const career = state.career;
  const max = staminaMax(career);
  let drainMult = career.upgrades.paru_baja ? 0.75 : 1;
  if (player.sprinting && player.moving) {
    player.stamina -= STAMINA.sprintDrain * drainMult * dt;
  } else if (player.moving) {
    player.stamina += STAMINA.walkRegen * regenBoost(state) * dt;
  } else {
    player.stamina += STAMINA.standRegen * regenBoost(state) * dt;
  }
  if (player.stamina > max) player.stamina = max;
  if (player.stamina < 0) player.stamina = 0;
}

// Pass accuracy for a player right now (system 1 reads system 4).
export function passAccuracy(state, player, pressed) {
  const career = state.career;
  let acc = 0.92;
  acc -= ((100 - player.stamina) / 10) * 0.01;
  if (pressed) acc -= 0.08;
  if (isTired(player)) acc -= STAMINA.tiredPassPenalty;
  if (career.upgrades.umpan_sutra) acc += 0.10;
  return Math.max(0.45, Math.min(0.99, acc));
}

// Shot power cap for a tired shooter (system 3 reads system 4).
export function shotPowerCap(player) {
  return isTired(player) ? STAMINA.tiredShotCap : 100;
}
