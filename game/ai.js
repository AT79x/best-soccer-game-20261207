// SENJA FC — team AI (system 2). One job: decide what every non-controlled
// player does. Role anchors + goal-side man-marking refreshed every 0.4 s,
// closest-only press, a second defender doubling up from rung 3, GK rush
// from rung 5. Nobody chases the ball straight: players hold their anchor
// and shift with the ball, so the shape never collapses.
import { CENTER, PITCH, TACKLE } from './constants.js';
import { angleTo, clamp, dist } from './rng.js';
import { anchorFor, ballCarrier, teamPlayers } from './state.js';
import { bestPassTarget, doGroundPass, doLob, doThroughPass } from './passing.js';
import { releaseShot } from './shooting.js';
import { isTired } from './stamina.js';

export function refreshMarks(state) {
  // Defenders each take ONE attacker, goal-side, refreshed every 0.4 s.
  for (const teamKey of ['home', 'away']) {
    const defs = teamPlayers(state, teamKey).filter((p) => p.role !== 'GK');
    const foes = teamPlayers(state, teamKey === 'home' ? 'away' : 'home');
    const taken = new Set();
    for (const d of defs) {
      let best = null;
      let bestD = 1e9;
      for (const f of foes) {
        if (taken.has(f.id)) continue;
        const dd = dist(d.x, d.y, f.x, f.y);
        if (dd < bestD) { bestD = dd; best = f; }
      }
      if (best) { d.mark = best.id; taken.add(best.id); }
    }
  }
}

function goalSidePoint(state, defender, marked) {
  // Stand between your mark and your own goal.
  const ownGoalX = defender.team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
  const dx = ownGoalX - marked.x;
  const dy = CENTER.y - marked.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: marked.x + (dx / len) * 34, y: marked.y + (dy / len) * 34 };
}

function moveToward(p, tx, ty, sprint) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const len = Math.hypot(dx, dy);
  if (len < 6) { p.intent.mx = 0; p.intent.my = 0; }
  else { p.intent.mx = dx / len; p.intent.my = dy / len; }
  p.intent.sprint = !!sprint && len > 40;
}

export function decidePlayer(state, p, dt) {
  const b = state.ball;
  const carrier = ballCarrier(state);
  const myTeam = p.team;
  const hasBall = carrier && carrier.id === p.id;
  const foeHasBall = carrier && carrier.team !== myTeam;
  const ballX = b.x;
  const ballY = b.y;
  const attackX = myTeam === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const ownGoalX = myTeam === 'home' ? PITCH.x : PITCH.x + PITCH.w;

  p.intent.action = null;

  if (p.role === 'GK') {
    decideKeeper(state, p, carrier, ballX, ballY);
    return;
  }

  if (hasBall) {
    decideWithBall(state, p, ballX, ballY, attackX);
    return;
  }

  // No one has the ball (loose ball). A pass in flight has a designated
  // receiver: they run onto the ball's predicted position (ahead of it for
  // a through ball), everyone else holds shape. A genuinely loose ball is
  // chased by the nearest player of each team.
  if (!carrier) {
    const lastPass = state.passLog[state.passLog.length - 1];
    const designated = lastPass && lastPass.completed === null
      ? state.players.find((q) => q.id === lastPass.to)
      : null;
    if (designated && designated.team === myTeam) {
      if (designated.id === p.id) {
        // Run onto where the ball will be, not where it is now.
        const px = clamp(ballX + state.ball.vx * 0.25, PITCH.x, PITCH.x + PITCH.w);
        const py = clamp(ballY + state.ball.vy * 0.25, PITCH.y, PITCH.y + PITCH.h);
        moveToward(p, px, py, true);
      } else {
        holdAnchor(state, p, ballX);
      }
      return;
    }
    const mates = teamPlayers(state, myTeam).filter((q) => q.role !== 'GK');
    let nearest = mates[0];
    for (const q of mates) if (dist(q.x, q.y, ballX, ballY) < dist(nearest.x, nearest.y, ballX, ballY)) nearest = q;
    if (nearest.id === p.id) moveToward(p, ballX, ballY, true);
    else holdAnchor(state, p, ballX);
    return;
  }

  if (foeHasBall) {
    decideDefending(state, p, carrier, ballX, ballY, ownGoalX);
    return;
  }

  // Teammate has the ball: support — hold your anchor, drift to space.
  holdAnchor(state, p, ballX);
  // A forward makes a run when a through ball is on.
  if (p.role === 'FW' && p.team === 'home') {
    const anchor = anchorFor(myTeam, p.idx, ballX);
    moveToward(p, anchor.x + (attackX - p.x) * 0.12, anchor.y, false);
  }
}

function holdAnchor(state, p, ballX) {
  const anchor = anchorFor(p.team, p.idx, ballX);
  // Drift slightly toward the ball's lane so the shape breathes.
  const tx = anchor.x + (ballX - CENTER.x) * 0.08;
  const ty = anchor.y + (state.ball.y - CENTER.y) * 0.10;
  moveToward(p, tx, ty, false);
}

function decideKeeper(state, p, carrier, ballX, ballY) {
  const ownGoalX = p.team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
  const dir = p.team === 'home' ? 1 : -1;
  const rung = state.rung;
  const foeCarrier = carrier && carrier.team !== p.team;
  // GK rush (rung 5+): come out on a through ball / a close carrier.
  if (foeCarrier && rung.gkRush && dist(carrier.x, carrier.y, ownGoalX, CENTER.y) < 300) {
    moveToward(p, carrier.x, carrier.y, true);
    return;
  }
  // A shot flying at our goal: dive to its line, with a reaction error —
  // the keeper guesses the corner, so some shots still beat him and the
  // save dice (75% on long shots) gets its say.
  const b = state.ball;
  const shotAtUs = !b.owner && b.shotPower > 0 && Math.sign(b.vx) === -dir;
  if (shotAtUs) {
    if (p.diveError === null || p.diveError === undefined) {
      p.diveError = (state.rng() - 0.5) * 90;
    }
    moveToward(p, ownGoalX + dir * 14, b.y + p.diveError, true);
    p.intent.sprint = true;
    return;
  }
  p.diveError = null;
  // Otherwise stay on the line, tracking the ball's angle (wider than the
  // shot cone so the keeper covers the corners).
  const t = clamp((ballY - CENTER.y) / 220, -1, 1);
  const gx = ownGoalX + dir * 14;
  const gy = CENTER.y + t * 64;
  moveToward(p, gx, gy, false);
  // A keeper who catches a loose ball in the box clears it upfield.
  if (state.ball.owner === p.id) {
    const target = bestPassTarget(state, p, true);
    if (target) doGroundPass(state, p, target);
  }
}

function decideWithBall(state, p, ballX, ballY, attackX) {
  const rng = state.rng;
  const rung = state.rung;
  const goalDist = Math.abs(attackX - ballX);
  const inBox = goalDist < 260;
  const isAI = p.team === 'away';
  const skill = isAI ? rung : { passAcc: 0.92, shoot: 1, press: 0.5 };

  // Under pressure? A defender within 40 px forces a decision.
  let pressed = false;
  for (const f of state.players) {
    if (f.team === p.team) continue;
    if (dist(f.x, f.y, ballX, ballY) < 40) { pressed = true; break; }
  }

  if (isAI) {
    // Opponent brain: shoot in the box, pass when pressed, dribble otherwise.
    // One decision per cooldown so the AI does not spam a pass every tick.
    if (p.decideTimer <= 0) {
      if (inBox && rng() < 0.35 * skill.shoot) {
        p.shotCharge = 55 + rng() * 45;
        p.intent.action = 'shoot';
        p.decideTimer = 0.5 + rng() * 0.5;
        return;
      }
      if (pressed && rng() < 0.75) {
        const target = bestPassTarget(state, p, true);
        if (target) { p.intent.action = 'pass'; p.intent.passTarget = target; p.decideTimer = 0.5 + rng() * 0.5; return; }
      }
      // A long shot only from a central lane, and rarely: long shots are
      // low-percentage by design (the keeper saves 75% of them).
      if (goalDist < 380 && Math.abs(ballY - CENTER.y) < 150 && rng() < 0.06 * skill.shoot) {
        p.shotCharge = 70 + rng() * 30;
        p.intent.action = 'shoot';
        p.decideTimer = 0.5 + rng() * 0.5;
        return;
      }
    }
    // Dribble toward goal, slightly away from the nearest defender.
    let dx = attackX - ballX;
    let dy = (CENTER.y - ballY) * 0.35;
    let nearestFoe = null;
    let nd = 1e9;
    for (const f of state.players) {
      if (f.team === p.team) continue;
      const dd = dist(f.x, f.y, ballX, ballY);
      if (dd < nd) { nd = dd; nearestFoe = f; }
    }
    if (nearestFoe && nd < 90) {
      dx += (ballX - nearestFoe.x) * 0.8;
      dy += (ballY - nearestFoe.y) * 0.8;
    }
    const len = Math.hypot(dx, dy) || 1;
    p.intent.mx = dx / len; p.intent.my = dy / len;
    p.intent.sprint = nd < 60;
    return;
  }

  // Human-controlled Senja player with the ball: the human drives; AI only
  // nudges the off-ball teammates (handled elsewhere). Nothing to decide.
  p.intent.mx = 0; p.intent.my = 0;
}

function decideDefending(state, p, carrier, ballX, ballY, ownGoalX) {
  const rung = state.rung;
  const isAI = p.team === 'away';
  const mates = teamPlayers(state, p.team).filter((q) => q.role !== 'GK');
  // Closest defender presses the carrier.
  let closest = mates[0];
  for (const q of mates) {
    if (dist(q.x, q.y, ballX, ballY) < dist(closest.x, closest.y, ballX, ballY)) closest = q;
  }
  const pressSkill = isAI ? rung.press : (state.career.upgrades.taktik_pelatih ? 0.8 : 0.55);
  if (closest.id === p.id) {
    // Press at 1.15x speed; tackle when close and fresh enough.
    const d = dist(p.x, p.y, ballX, ballY);
    moveToward(p, ballX, ballY, true);
    if (d < 30 && p.tackleCooldown <= 0 && rngPress(state, pressSkill)) {
      p.intent.action = 'tackle';
    }
    return;
  }
  // Second defender doubles up from rung 3 (or with Taktik Pelatih for Senja).
  const doubleUp = (isAI && rung.doubleTeam) || (!isAI && state.career.upgrades.taktik_pelatih);
  if (doubleUp) {
    let second = null;
    let sd = 1e9;
    for (const q of mates) {
      if (q.id === closest.id) continue;
      const dd = dist(q.x, q.y, ballX, ballY);
      if (dd < sd) { sd = dd; second = q; }
    }
    if (second && second.id === p.id && sd < 320) {
      moveToward(p, ballX + (ownGoalX - ballX) * 0.12, ballY, true);
      return;
    }
  }
  // Everyone else: hold your goal-side mark.
  const marked = p.mark ? state.players.find((q) => q.id === p.mark) : null;
  if (marked) {
    const gp = goalSidePoint(state, p, marked);
    moveToward(p, gp.x, gp.y, false);
  } else {
    holdAnchor(state, p, ballX);
  }
}

function rngPress(state, skill) {
  // A presser's tackle attempt is gated by skill so the AI does not spam.
  return state.rng() < skill * 0.55;
}

// Attempt a tackle: timed 0.35 s window, success 70% fresh vs 40% when the
// carrier sprints; a failed tackle leaves you beaten for 1.2 s.
export function tryTackle(state, tackler) {
  const carrier = ballCarrier(state);
  if (!carrier || carrier.team === tackler.team) return false;
  const rng = state.rng;
  const d = dist(tackler.x, tackler.y, carrier.x, carrier.y);
  if (d > 34) return false;
  if (tackler.tackleCooldown > 0 || tackler.beaten > 0) return false;
  tackler.tackleTimer = TACKLE.window;
  tackler.tackleCooldown = 0.9;
  let chance = TACKLE.successFresh;
  if (carrier.sprinting) chance = TACKLE.successVsSprint;
  if (isTired(tackler)) chance -= 0.20;
  const won = rng() < chance;
  state.stats.tackles++;
  state.tackleLog.push({ won, by: tackler.id });
  if (won) {
    state.ball.owner = tackler.id;
    state.ball.lastTouch = tackler.id;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0; state.ball.z = 0;
    state.tacklesWon++;
    state.career.careerTackles++;
    if (tackler.team === 'home') {
      state.controlledId = tackler.id;
      state.events.push({ t: state.time, text: 'TEKEL BERSIH!' });
    }
    return true;
  }
  tackler.beaten = TACKLE.beatenTime;
  state.tacklesLost++;
  return false;
}

export { doGroundPass, doThroughPass, doLob, releaseShot };
