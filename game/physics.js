// SENJA FC — ball and player physics. One job: a tiny integrator — move the ball
// and the players, bounce off the walls, detect goals. No decisions here.
import { CENTER, GOAL, PITCH } from './constants.js';
import { clamp, dist } from './rng.js';

export const BALL_FRICTION = 0.55; // per second, ground ball
export const BALL_STOP = 12; // px/s below which the ball stops
export const PLAYER_RADIUS = 15;
export const BALL_RADIUS = 9;

export function stepBall(state, dt) {
  const b = state.ball;
  if (state.noTrapTimer > 0) state.noTrapTimer -= dt;
  if (b.owner) {
    // Dribbled ball: glued just ahead of the carrier.
    const carrier = state.players.find((p) => p.id === b.owner);
    if (!carrier) {
      b.owner = null;
    } else {
      const dir = Math.atan2(carrier.vy, carrier.vx);
      const moving = Math.hypot(carrier.vx, carrier.vy) > 20;
      const ahead = moving ? 20 : 16;
      const a = moving ? dir : -Math.PI / 2;
      b.x = carrier.x + Math.cos(a) * ahead;
      b.y = carrier.y + Math.sin(a) * ahead;
      b.z = 0;
      b.vx = 0; b.vy = 0; b.vz = 0;
    }
  } else {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (b.z > 0) {
      b.vz -= 900 * dt; // gravity on the arc
      if (b.z <= 0) { b.z = 0; b.vz = 0; }
    }
    const f = Math.max(0, 1 - BALL_FRICTION * dt);
    b.vx *= f;
    b.vy *= f;
    if (Math.hypot(b.vx, b.vy) < BALL_STOP && b.z === 0) { b.vx = 0; b.vy = 0; }
    // Walls: bounce off the pitch edges except inside the goal mouths.
    const inMouth = Math.abs(b.y - CENTER.y) < GOAL.half;
    if (b.x < PITCH.x) {
      if (inMouth && b.z < 30) {
        // goal — handled by the match step; let it travel into the net
      } else {
        b.x = PITCH.x; b.vx = Math.abs(b.vx) * 0.55;
      }
    }
    if (b.x > PITCH.x + PITCH.w) {
      if (inMouth && b.z < 30) {
        // goal
      } else {
        b.x = PITCH.x + PITCH.w; b.vx = -Math.abs(b.vx) * 0.55;
      }
    }
    if (b.y < PITCH.y) { b.y = PITCH.y; b.vy = Math.abs(b.vy) * 0.55; }
    if (b.y > PITCH.y + PITCH.h) { b.y = PITCH.y + PITCH.h; b.vy = -Math.abs(b.vy) * 0.55; }
    // Lob landing: when the arc ends, the ball stops where it lands.
    if (b.isLob && b.z === 0 && b.vz === 0 && b.lobTarget) {
      b.x = b.lobTarget.x; b.y = b.lobTarget.y;
      b.vx = 0; b.vy = 0;
      b.isLob = false; b.lobTarget = null;
    }
  }
  // Trail for the motion blur / pass readability.
  b.trail.push({ x: b.x, y: b.y, z: b.z });
  if (b.trail.length > 14) b.trail.shift();
}

export function movePlayer(state, p, dt) {
  const sp = p.speed * (p.sprinting ? 1.28 : 1);
  const mx = p.intent.mx;
  const my = p.intent.my;
  const len = Math.hypot(mx, my);
  p.moving = len > 0.05;
  if (p.beaten > 0) {
    // Beaten after a failed tackle: stumble, barely moves.
    p.vx *= 0.9; p.vy *= 0.9;
    p.x += p.vx * dt; p.y += p.vy * dt;
    return;
  }
  if (len > 0.05) {
    const nx = mx / len;
    const ny = my / len;
    const targetVx = nx * sp;
    const targetVy = ny * sp;
    const k = Math.min(1, 10 * dt);
    p.vx += (targetVx - p.vx) * k;
    p.vy += (targetVy - p.vy) * k;
  } else {
    p.vx *= Math.max(0, 1 - 8 * dt);
    p.vy *= Math.max(0, 1 - 8 * dt);
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  // Keep players on the pitch (goalkeepers may step into the goal area).
  p.x = clamp(p.x, PITCH.x - GOAL.depth, PITCH.x + PITCH.w + GOAL.depth);
  p.y = clamp(p.y, PITCH.y - 6, PITCH.y + PITCH.h + 6);
}

// A free ball within reach is trapped by the nearest player.
export function tryTrapBall(state) {
  const b = state.ball;
  if (b.owner || b.z > 26) return null;
  const speed = Math.hypot(b.vx, b.vy);
  let best = null;
  let bestD = 1e9;
  for (const p of state.players) {
    // The passer/shooter cannot re-trap their own ball for 0.3 s.
    if (state.noTrapTimer > 0 && p.id === state.noTrapId) continue;
    const d = dist(p.x, p.y, b.x, b.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best && bestD < 20 && (speed < 560 || best.role === 'GK')) {
    // A goalkeeper trapping a shot is a save: crowd +15, counted in the log.
    if (b.shotPower > 0 && best.role === 'GK') {
      const shooterHome = (b.lastTouch || '').startsWith('home');
      if ((shooterHome && best.team === 'away') || (!shooterHome && best.team === 'home')) {
        const last = state.shotLog[state.shotLog.length - 1];
        if (last) last.saved = true;
        state.saves++;
        state.crowd = Math.min(100, state.crowd + 15);
        state.events.push({ t: state.time, text: 'PENYELAMATAN HEBAT! Crowd +15' });
        b.shotPower = 0;
      }
    }
    b.owner = best.id;
    b.lastTouch = best.id;
    b.vx = 0; b.vy = 0; b.vz = 0; b.z = 0;
    b.isLob = false; b.lobTarget = null;
    return best;
  }
  return null;
}

export function checkGoal(state) {
  const b = state.ball;
  if (b.owner || b.z > 30) return null;
  if (Math.abs(b.y - CENTER.y) >= GOAL.half) return null;
  if (b.x <= PITCH.x - GOAL.depth + 4) return 'away'; // ball in Senja's goal: away scores
  if (b.x >= PITCH.x + PITCH.w + GOAL.depth - 4) return 'home';
  return null;
}
