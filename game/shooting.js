// SENJA FC — shooting (system 3). One job: charged shots, the goalkeeper save
// model, and the chip shot (Sepatu Emas upgrade). The ball rises on power > 60.
import { SHOT } from './constants.js';
import { angleTo, clamp, dist, jitter } from './rng.js';
import { shotPowerCap } from './stamina.js';

export function chargeShot(state, shooter, dt) {
  const cap = shotPowerCap(shooter);
  shooter.shotCharge = Math.min(cap, shooter.shotCharge + (100 / SHOT.chargeTime) * dt);
  return shooter.shotCharge;
}

export function releaseShot(state, shooter, chip = false) {
  const rng = state.rng;
  const power = shooter.shotCharge;
  shooter.shotCharge = 0;
  const career = state.career;
  const goalX = shooter.team === 'home' ? 1224 : 56;
  const goalY = 360;
  const dGoal = dist(shooter.x, shooter.y, goalX, goalY);
  const inBox = dGoal < SHOT.boxDist;
  // Accuracy cone: fresh ±6°, tired ±14°, crowd boost tightens it.
  const tired = shooter.stamina < 30;
  let cone = (tired ? SHOT.coneTiredDeg : SHOT.coneFreshDeg) * (Math.PI / 180);
  if (state.crowd >= 70) cone *= 0.92; // crowd boost: +5% shot accuracy
  const aimY = goalY + jitter(rng) * 90; // pick a spot in the mouth
  let angle = angleTo(shooter.x, shooter.y, goalX, aimY) + jitter(rng) * cone;
  let speed = SHOT.speedMin + (power / 100) * (SHOT.speedMax - SHOT.speedMin);
  if (career.upgrades.tembakan_meriam) speed *= 1.15;
  if (chip) {
    // Chip shot: slower, high arc, over a rushing keeper.
    speed *= 0.62;
    angle = angleTo(shooter.x, shooter.y, goalX, aimY);
  }
  state.ball.owner = null;
  state.ball.x = shooter.x; state.ball.y = shooter.y;
  state.ball.vx = Math.cos(angle) * speed;
  state.ball.vy = Math.sin(angle) * speed;
  state.ball.z = 0;
  state.ball.vz = power > SHOT.risePower || chip ? 260 + power * 1.6 : 0;
  state.ball.lastTouch = shooter.id;
  state.ball.isLob = false;
  state.ball.shotPower = power;
  state.ball.shotFromX = shooter.x;
  state.noTrapId = shooter.id;
  state.noTrapTimer = 0.3;
  state.shots++;
  state.stats.shots++;
  state.stats.shotsOnTarget++;
  state.shotLog.push({ power, scored: null, saved: null, long: !inBox, chip, fromX: shooter.x });
  return { power, speed, inBox };
}

// The goalkeeper's save chance against a shot, per the brief's numbers.
export function gkSaveChance(state, shooter, power, inBox) {
  const gk = state.players.find((p) => p.team !== shooter.team && p.role === 'GK');
  const rung = state.rung;
  let base;
  if (!inBox) base = SHOT.gkSaveLong; // 75% on long shots
  else if (power >= 80) base = SHOT.gkSaveInBoxFull; // 25% at full power
  else base = SHOT.gkSaveInBoxLow; // 55% inside the box at low power
  let chance = base * (rung.gk / 1.0);
  // Sarung Tangan upgrade: our keeper saves 12% more.
  if (shooter.team === 'away' && state.career.upgrades.sarung_tangan) chance += 0.12;
  // A tired keeper (low stamina) is worse.
  if (gk && gk.stamina < 30) chance -= 0.10;
  return clamp(chance, 0.05, 0.95);
}

// Resolve a shot that reaches the goal line: save or goal.
// Returns 'goal' | 'saved' | 'miss' (wide of the mouth).
export function resolveShotAtGoal(state, shooter) {
  const rng = state.rng;
  const b = state.ball;
  const power = b.shotPower;
  const inBox = dist(b.shotFromX, 0, shooter.team === 'home' ? 1224 : 56, 0) < SHOT.boxDist;
  // Wide? The aim error is already in the ball's path; check the mouth.
  if (Math.abs(b.y - 360) >= 76) return 'miss';
  const chance = gkSaveChance(state, shooter, power, inBox);
  const saved = rng() < chance;
  const last = state.shotLog[state.shotLog.length - 1];
  if (saved) {
    if (last) last.saved = true;
    state.saves++;
    // A big save lifts the crowd +15.
    state.crowd = Math.min(100, state.crowd + 15);
    state.events.push({ t: state.time, text: 'PENYELAMATAN HEBAT! Crowd +15' });
    // The keeper parries: ball bounces back out, loose.
    b.vx = -b.vx * 0.35;
    b.vy = (rng() - 0.5) * 300;
    b.vz = 0; b.z = 0;
    b.x = shooter.team === 'home' ? 1180 : 100;
    return 'saved';
  }
  if (last) last.scored = true;
  return 'goal';
}
