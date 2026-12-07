// SENJA FC — match step. One job: advance one fixed tick of a match (dt = 1/60).
// Pure logic, no DOM: the headless harness imports this and drives it with a bot.
// Screens (menu, penalty room) live in main.js; this file only runs matches.
import { CENTER, GOAL, MATCH_SECONDS, PITCH } from './constants.js';
import { clamp } from './rng.js';
import { ballCarrier, goalLineX, playerById, resetPositions, teamPlayers } from './state.js';
import { checkGoal, movePlayer, stepBall, tryTrapBall } from './physics.js';
import { decidePlayer, refreshMarks, tryTackle } from './ai.js';
import { doGroundPass, doLob, doThroughPass, onPassReceived, bestPassTarget } from './passing.js';
import { chargeShot, releaseShot, resolveShotAtGoal } from './shooting.js';
import { updateStamina } from './stamina.js';
import { onGoalFor, spawnConfetti, stepConfetti } from './crowd.js';
import { finishMatch } from './ladder.js';
import { goalCheer, kickSound, passSound, tackleSound, whistle } from './audio.js';

const DT = 1 / 60;

// human: { mx, my, sprint, pass, through, lob, shootHeld, shootReleased, tackle, chip }
// shootHeld: charging this tick; shootReleased: release the shot this tick.
export function stepMatch(state, human, dt = DT) {
  if (state.phase === 'fulltime') return;
  if (state.paused) return; // pause freezes the sim (P key toggles match.paused)
  state.crowdTime = (state.crowdTime || 0) + dt;

  // Timers.
  for (const p of state.players) {
    if (p.beaten > 0) p.beaten -= dt;
    if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
    if (p.tackleTimer > 0) p.tackleTimer -= dt;
    if (p.decideTimer > 0) p.decideTimer -= dt;
  }
  if (state.banner) {
    state.banner.timer -= dt;
    if (state.banner.timer <= 0) state.banner = null;
  }
  if (state.toast) {
    state.toast.timer -= dt;
    if (state.toast.timer <= 0) state.toast = null;
  }

  if (state.phase === 'goal') {
    state.phaseTimer -= dt;
    stepConfetti(state, dt);
    if (state.phaseTimer <= 0) {
      const conceded = state.lastGoalTeam === 'away';
      resetPositions(state, conceded ? 'home' : 'away');
      state.phase = 'kickoff';
      state.phaseTimer = 0.9;
    }
    return;
  }

  if (state.phase === 'kickoff') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) state.phase = 'play';
    return;
  }

  // --- play phase ---
  state.time += dt;
  state.markTimer -= dt;
  if (state.markTimer <= 0) {
    refreshMarks(state);
    state.markTimer = 0.4;
  }

  const carrier = ballCarrier(state);
  const controlled = playerById(state, state.controlledId);

  // Decide every player.
  for (const p of state.players) {
    if (p.id === state.controlledId) continue;
    decidePlayer(state, p, dt);
  }

  // The controlled player follows the human.
  if (controlled) {
    controlled.intent.mx = human.mx || 0;
    controlled.intent.my = human.my || 0;
    controlled.intent.sprint = !!human.sprint;
    controlled.intent.action = null;
    controlled.intent.passTarget = human.passTarget || null;
    controlled.intent.chip = !!human.chip;
    if (human.tackle) controlled.intent.action = 'tackle';
    else if (human.pass) controlled.intent.action = 'pass';
    else if (human.through) controlled.intent.action = 'through';
    else if (human.lob) controlled.intent.action = 'lob';
    else if (human.shootReleased) controlled.intent.action = 'shoot';
  }

  // Apply AI intents that are actions (pass / shoot / tackle).
  for (const p of state.players) {
    if (p.id === state.controlledId) continue;
    applyAction(state, p);
  }
  // Apply the human's action.
  if (controlled) applyAction(state, controlled, human);

  // Charge the shot while Space is held by the carrier.
  if (controlled && carrier && carrier.id === controlled.id && human.shootHeld) {
    chargeShot(state, controlled, dt);
  }

  // Move everyone (tired players are slower — stamina feeds movement).
  for (const p of state.players) {
    const baseSpeed = p.speed;
    p.speed = baseSpeed * (p.stamina < 30 ? 0.75 : 1);
    p.sprinting = p.intent.sprint && p.moving;
    movePlayer(state, p, dt);
    p.speed = baseSpeed;
    updateStamina(state, p, dt);
  }

  stepBall(state, dt);

  // Trap: a free ball is picked up (capture the previous touch first).
  const prevTouch = state.ball.lastTouch;
  const trapped = tryTrapBall(state);
  if (trapped) {
    if (prevTouch && prevTouch !== trapped.id) {
      const prev = playerById(state, prevTouch);
      if (prev && prev.team === trapped.team) onPassReceived(state, trapped);
      else {
        state.passChain = 0; state.passChainTeam = null;
        // An intercepted pass is over: it no longer designates a receiver.
        const last = state.passLog[state.passLog.length - 1];
        if (last && last.completed === null) last.completed = false;
      }
    }
    if (trapped.team === 'home') state.controlledId = trapped.id;
  }

  // A shot reaching the goal line resolves as save / goal / miss.
  const shooter = carrier;
  if (!state.ball.owner && state.ball.shotPower > 0) {
    const nearGoal = state.ball.x < PITCH.x + 60 || state.ball.x > PITCH.x + PITCH.w - 60;
    if (nearGoal && Math.abs(state.ball.y - CENTER.y) < GOAL.half + 30) {
      const goalX = state.ball.x < CENTER.x ? PITCH.x : PITCH.x + PITCH.w;
      if ((goalX === PITCH.x && state.ball.x <= PITCH.x + 4) || (goalX === PITCH.x + PITCH.w && state.ball.x >= PITCH.x + PITCH.w - 4)) {
        const outcome = resolveShotAtGoal(state, shooter || { team: state.ball.lastTouch?.startsWith('home') ? 'home' : 'away', x: state.ball.shotFromX });
        if (outcome === 'goal') {
          const scoringTeam = state.ball.lastTouch?.startsWith('home') ? 'home' : 'away';
          handleGoal(state, scoringTeam);
          return;
        }
        if (outcome === 'saved') {
          state.ball.shotPower = 0;
        } else {
          state.ball.shotPower = 0; // wide: ball bounces off the wall
        }
      }
    }
  }

  // Plain goal crossing (a dribbled or passed ball over the line).
  const goalTeam = checkGoal(state);
  if (goalTeam) {
    handleGoal(state, goalTeam);
    return;
  }

  // Ball out of play behind a goal (not in the mouth): kickoff-style reset.
  if ((state.ball.x <= PITCH.x - GOAL.depth || state.ball.x >= PITCH.x + PITCH.w + GOAL.depth) && !state.ball.owner) {
    resetPositions(state, state.ball.x < CENTER.x ? 'away' : 'home');
    state.phase = 'kickoff';
    state.phaseTimer = 0.6;
    return;
  }

  // Full time at 90 s.
  if (state.time >= MATCH_SECONDS) {
    state.time = MATCH_SECONDS;
    finishMatch(state);
    whistle(3);
  }
}

function applyAction(state, p, human) {
  const action = p.intent.action;
  if (!action) return;
  p.intent.action = null;
  const carrier = ballCarrier(state);
  if (action === 'tackle') {
    if (!carrier || carrier.team === p.team) return;
    const won = tryTackle(state, p);
    if (won) tackleSound();
    return;
  }
  // Pass / shoot need the ball.
  if (!carrier || carrier.id !== p.id) return;
  if (action === 'pass') {
    const target = p.intent.passTarget || bestPassTarget(state, p, true);
    if (target) { doGroundPass(state, p, target); passSound(); }
  } else if (action === 'through') {
    const target = p.intent.passTarget || bestPassTarget(state, p, true);
    if (target) { doThroughPass(state, p, target); passSound(); }
  } else if (action === 'lob') {
    const target = p.intent.passTarget || bestPassTarget(state, p, true);
    if (target) { doLob(state, p, target); passSound(); }
  } else if (action === 'shoot') {
    const chip = human ? !!human.chip : p.intent.chip;
    const res = releaseShot(state, p, chip);
    kickSound(res.power);
  }
}

function handleGoal(state, teamKey) {
  const b = state.ball;
  state.score[teamKey]++;
  state.lastGoalTeam = teamKey;
  const scorerId = b.lastTouch;
  const scorer = scorerId ? playerById(state, scorerId) : null;
  if (teamKey === 'home') {
    state.coinsEarned += 10;
    if (scorer) {
      state.goalsByPlayer[scorer.id] = (state.goalsByPlayer[scorer.id] || 0) + 1;
      // Feat: goal from your own half.
      if (b.shotFromX < CENTER.x) state.featLongGoal = true;
      // Feat: goal after a 5-pass move.
      if (state.passChain >= 5) state.featFivePassGoal = true;
    }
    state.banner = { text: 'GOOOL!', sub: `SENJA ${state.score.home}–${state.score.away} ${state.rung.name.toUpperCase()}`, timer: 1.6 };
    if (state.passChain >= 5) {
      state.toast = { text: '★ FEAT: Gol dari 5 Umpan Beruntun!', timer: 2.4 };
    }
    state.netSide = 'right';
    state.netRipple = 1;
    spawnConfetti(state, PITCH.x + PITCH.w - 40, CENTER.y);
    goalCheer();
  } else {
    state.banner = { text: 'GOL LAWAN', sub: `${state.rung.name.toUpperCase()} ${state.score.away}–${state.score.home} SENJA`, timer: 1.6 };
    state.netSide = 'left';
    state.netRipple = 1;
    if (state.score.home === 0 && state.score.away === 2) state.wasDown02 = true;
  }
  onGoalFor(state, teamKey);
  state.ball.shotPower = 0;
  state.phase = 'goal';
  state.phaseTimer = 1.6;
}

export { DT };
