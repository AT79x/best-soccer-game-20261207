// SENJA FC — passing (system 1). One job: ground, through and lob passes, with
// the accuracy model from the brief (fresh 92%, stamina, press, upgrades).
import { PASS } from './constants.js';
import { angleTo, clamp, dist, jitter } from './rng.js';
import { passAccuracy } from './stamina.js';

export function nearestPressed(state, carrier) {
  const foes = state.players.filter((p) => p.team !== carrier.team);
  for (const f of foes) {
    if (dist(f.x, f.y, carrier.x, carrier.y) < PASS.pressRadius) return true;
  }
  return false;
}

export function bestPassTarget(state, carrier, preferForward) {
  const mates = state.players.filter((p) => p.team === carrier.team && p.id !== carrier.id);
  const goalX = carrier.team === 'home' ? 1224 : 56;
  let best = null;
  let bestScore = -1e9;
  for (const m of mates) {
    const d = dist(carrier.x, carrier.y, m.x, m.y);
    if (d < 40 || d > 560) continue;
    const forward = (m.x - carrier.x) * (carrier.team === 'home' ? 1 : -1);
    let score = (preferForward ? forward * 1.6 : 0) + (m.role === 'FW' ? 40 : 0) - d * 0.12;
    // Prefer a mate with space around them.
    let nearestFoe = 1e9;
    for (const f of state.players) {
      if (f.team === carrier.team) continue;
      nearestFoe = Math.min(nearestFoe, dist(f.x, f.y, m.x, m.y));
    }
    score += Math.min(60, nearestFoe);
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

function applyError(rng, angle, accuracy) {
  // A missed pass deviates: the worse the accuracy, the wider the cone.
  const miss = rng() > accuracy;
  if (!miss) return angle;
  const spread = (1 - accuracy) * 1.4 + 0.12; // radians
  return angle + jitter(rng) * spread;
}

export function doGroundPass(state, carrier, target) {
  const rng = state.rng;
  const pressed = nearestPressed(state, carrier);
  const acc = passAccuracy(state, carrier, pressed);
  const angle = applyError(rng, angleTo(carrier.x, carrier.y, target.x, target.y), acc);
  const d = dist(carrier.x, carrier.y, target.x, target.y);
  const speed = PASS.groundSpeed;
  state.ball.owner = null;
  state.ball.x = carrier.x; state.ball.y = carrier.y;
  state.ball.vx = Math.cos(angle) * speed;
  state.ball.vy = Math.sin(angle) * speed;
  state.ball.vz = 0; state.ball.z = 0;
  state.ball.lastTouch = carrier.id;
  state.ball.isLob = false;
  state.ball.shotPower = 0;
  state.ball.shotFromX = carrier.x;
  state.noTrapId = carrier.id;
  state.noTrapTimer = 0.3;
  state.stats.passes++;
  state.passLog.push({ type: 'ground', completed: null, from: carrier.id, to: target.id, point: { x: target.x, y: target.y } });
  return { target, speed };
}

export function doThroughPass(state, carrier, target) {
  const rng = state.rng;
  const pressed = nearestPressed(state, carrier);
  const acc = passAccuracy(state, carrier, pressed) - 0.04; // through balls are riskier
  // The receiver runs on: aim 120 px ahead of them toward the goal.
  const goalX = carrier.team === 'home' ? 1224 : 56;
  const runX = target.x + (goalX > carrier.x ? 120 : -120);
  const runY = target.y;
  const angle = applyError(rng, angleTo(carrier.x, carrier.y, runX, runY), Math.max(0.45, acc));
  state.ball.owner = null;
  state.ball.x = carrier.x; state.ball.y = carrier.y;
  state.ball.vx = Math.cos(angle) * PASS.throughSpeed;
  state.ball.vy = Math.sin(angle) * PASS.throughSpeed;
  state.ball.vz = 0; state.ball.z = 0;
  state.ball.lastTouch = carrier.id;
  state.ball.isLob = false;
  state.ball.shotPower = 0;
  state.ball.shotFromX = carrier.x;
  state.noTrapId = carrier.id;
  state.noTrapTimer = 0.3;
  state.stats.throughBalls++;
  state.stats.passes++;
  state.passLog.push({ type: 'through', completed: null, from: carrier.id, to: target.id, point: { x: runX, y: runY } });
  // The intended receiver sprints onto it.
  target.intent.mx = runX - target.x;
  target.intent.my = runY - target.y;
  target.intent.sprint = true;
  return { target, speed: PASS.throughSpeed };
}

export function doLob(state, carrier, target) {
  const rng = state.rng;
  const pressed = nearestPressed(state, carrier);
  const acc = passAccuracy(state, carrier, pressed) - 0.06;
  const goalDir = carrier.team === 'home' ? 1 : -1;
  const landX = clamp(target.x + goalDir * PASS.lobLandAhead, 70, 1210);
  const landY = clamp(target.y + jitter(rng) * 40, 110, 610);
  const angle = applyError(rng, angleTo(carrier.x, carrier.y, landX, landY), Math.max(0.45, acc));
  const d = dist(carrier.x, carrier.y, landX, landY);
  const speed = Math.min(640, Math.max(380, d * 1.4));
  state.ball.owner = null;
  state.ball.x = carrier.x; state.ball.y = carrier.y;
  state.ball.vx = Math.cos(angle) * speed;
  state.ball.vy = Math.sin(angle) * speed;
  state.ball.z = 0;
  state.ball.vz = 300; // arc up, gravity brings it down on the landing spot
  state.ball.lastTouch = carrier.id;
  state.ball.isLob = true;
  state.ball.lobTarget = { x: landX, y: landY };
  state.ball.shotPower = 0;
  state.ball.shotFromX = carrier.x;
  state.noTrapId = carrier.id;
  state.noTrapTimer = 0.3;
  state.stats.lobs++;
  state.stats.passes++;
  state.passLog.push({ type: 'lob', completed: null, from: carrier.id, to: target.id, point: { x: landX, y: landY } });
  return { target, speed };
}

// Called when a player traps a pass: completes the chain and the crowd rule.
export function onPassReceived(state, receiver) {
  const last = state.passLog[state.passLog.length - 1];
  if (last && last.completed === null) last.completed = receiver.id === last.to;
  if (state.passChainTeam === receiver.team) {
    state.passChain++;
  } else {
    state.passChain = 1;
    state.passChainTeam = receiver.team;
  }
  if (receiver.team === 'home' && state.passChain === 5) {
    // A completed 5-pass move lifts the crowd +10 (system 5).
    state.crowd = Math.min(100, state.crowd + 10);
    state.events.push({ t: state.time, text: '5 UMPAN BERUNTUN! Crowd +10' });
  }
  // Switch control to the receiver when Senja receives.
  if (receiver.team === 'home') state.controlledId = receiver.id;
}
