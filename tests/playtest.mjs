// SENJA FC — automated play-test harness. Seeded RNG, fixed timestep, a bot
// plays full matches so every system fires without a human. Run:
//   node tests/playtest.mjs
// Exit 0 when every case passes, 1 otherwise. Fix bugs in the game code,
// never by weakening a test.
import { makeRng, dist } from '../game/rng.js';
import { makeCareer, makeMatchState, playerById, resetCareer, ballCarrier } from '../game/state.js';
import { stepMatch } from '../game/match.js';
import { doGroundPass, doThroughPass } from '../game/passing.js';
import { tryTackle } from '../game/ai.js';
import { releaseShot } from '../game/shooting.js';
import { updateStamina, speedMultiplier, passAccuracy } from '../game/stamina.js';
import { regenBoost } from '../game/stamina.js';
import { MATCH_SECONDS } from '../game/constants.js';

const DT = 1 / 60;
const results = [];
let failures = 0;

function check(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

function freshCareer() {
  return makeCareer();
}

function freshMatch(career, seed = 42) {
  return makeMatchState(career, { seed });
}

// --- the bot: move toward the ball, pass when pressed, shoot in the box ---
function makeBot() {
  return {
    chargeTicks: 0,
    lastPassTick: -999,
    tick: 0,
    input(state) {
      this.tick++;
      const me = playerById(state, state.controlledId);
      if (!me) return { mx: 0, my: 0 };
      const carrier = ballCarrier(state);
      const b = state.ball;
      const goalX = 1224;
      const to = (tx, ty, sprint) => {
        const dx = tx - me.x;
        const dy = ty - me.y;
        const len = Math.hypot(dx, dy) || 1;
        return { mx: dx / len, my: dy / len, sprint: !!sprint };
      };
      if (carrier && carrier.id === me.id) {
        const dGoal = Math.abs(goalX - me.x);
        const pressed = state.players.some(
          (p) => p.team !== 'home' && dist(p.x, p.y, me.x, me.y) < 45,
        );
        if (dGoal < 240) {
          // In the box: charge, then release.
          if (this.chargeTicks < 30) {
            this.chargeTicks++;
            return { mx: 0, my: 0, shootHeld: true };
          }
          this.chargeTicks = 0;
          return { mx: 0, my: 0, shootReleased: true };
        }
        // One pass per 0.5 s at most: a pass decision, not a per-tick spam.
        if (pressed && this.tick - this.lastPassTick > 30) {
          this.lastPassTick = this.tick;
          return { ...to(goalX, 360, false), pass: true };
        }
        return to(goalX + (me.y < 360 ? -40 : 40), 360, dGoal > 300);
      }
      if (carrier && carrier.team !== 'home') {
        const d = dist(me.x, me.y, carrier.x, carrier.y);
        const base = to(carrier.x, carrier.y, d > 60);
        return { ...base, tackle: d < 30 };
      }
      return to(b.x, b.y, true);
    },
  };
}

function stepUntil(state, bot, cond, maxSeconds) {
  const maxTicks = Math.floor(maxSeconds * 60);
  for (let i = 0; i < maxTicks; i++) {
    stepMatch(state, bot ? bot.input(state) : { mx: 0, my: 0 }, DT);
    if (cond(state)) return i + 1;
    if (state.phase === 'fulltime') return -1;
  }
  return -1;
}

// 1. A ground pass completes to a teammate.
{
  const career = freshCareer();
  const s = freshMatch(career, 11);
  s.phase = 'play';
  const carrier = playerById(s, 'home3');
  const target = playerById(s, 'home4');
  carrier.x = 300; carrier.y = 150;
  target.x = 480; target.y = 150;
  s.ball.owner = 'home3';
  // Park the away team by their own goal so the lane is clean: this case
  // tests the pass mechanic, not the press.
  for (const p of s.players) {
    if (p.team === 'away' && p.role !== 'GK') { p.x = 1150; p.y = 150 + p.idx * 90; }
  }
  doGroundPass(s, carrier, target);
  const ticks = stepUntil(s, null, (st) => st.ball.owner === 'home4', 3);
  check(
    'pass completes to a teammate',
    ticks > 0 && s.passLog[0].completed === true,
    `trapped after ${ticks} ticks, passLog completed=${s.passLog[0]?.completed}`,
  );
}

// 2. A through ball beats the defensive line.
{
  const career = freshCareer();
  const s = freshMatch(career, 12);
  s.phase = 'play';
  const carrier = playerById(s, 'home3');
  const target = playerById(s, 'home4');
  // Centre lane: the away DFs sit at y 212 / 508, so the lane is open.
  carrier.x = 700; carrier.y = 360;
  target.x = 950; target.y = 360;
  s.ball.owner = 'home3';
  const deepestDefX = Math.max(
    ...s.players.filter((p) => p.team === 'away' && p.role !== 'GK').map((p) => p.x),
  );
  doThroughPass(s, carrier, target);
  let maxX = 0;
  let trappedBy = null;
  const ticks = stepUntil(s, null, (st) => {
    maxX = Math.max(maxX, st.ball.x);
    if (st.ball.owner) { trappedBy = st.ball.owner; return true; }
    return st.ball.x > 1150;
  }, 3);
  check(
    'through ball beats the line',
    maxX > deepestDefX + 30,
    `max ball x=${Math.round(maxX)} vs deepest defender x=${Math.round(deepestDefX)}, trapped by ${trappedBy ?? 'none'} after ${ticks} ticks`,
  );
}

// 3. Tackle wins the ball; a failed tackle leaves you beaten.
{
  const career = freshCareer();
  let wins = 0;
  let trials = 0;
  let beatenSeen = false;
  for (let i = 0; i < 200; i++) {
    const s = freshMatch(career, 100 + i);
    s.phase = 'play';
    const carrier = playerById(s, 'away3');
    const tackler = playerById(s, 'home2');
    carrier.x = 600; carrier.y = 360;
    tackler.x = 622; tackler.y = 360;
    carrier.sprinting = false;
    s.ball.owner = 'away3';
    s.rng = makeRng(5000 + i);
    const won = tryTackle(s, tackler);
    trials++;
    if (won) wins++;
    else if (tackler.beaten > 0) beatenSeen = true;
  }
  const rate = wins / trials;
  check(
    'tackle wins the ball (fresh, ~70%)',
    rate > 0.5 && rate < 0.9,
    `win rate ${(rate * 100).toFixed(0)}% over ${trials} trials`,
  );
  check(
    'failed tackle leaves you beaten 1.2 s',
    beatenSeen,
    'at least one failed tackle set beaten > 0',
  );
  // Against a sprinting carrier the success rate drops (~40%).
  let sprintWins = 0;
  for (let i = 0; i < 200; i++) {
    const s = freshMatch(career, 200 + i);
    s.phase = 'play';
    const carrier = playerById(s, 'away3');
    const tackler = playerById(s, 'home2');
    carrier.x = 600; carrier.y = 360;
    tackler.x = 622; tackler.y = 360;
    carrier.sprinting = true;
    s.ball.owner = 'away3';
    s.rng = makeRng(9000 + i);
    if (tryTackle(s, tackler)) sprintWins++;
  }
  const sprintRate = sprintWins / 200;
  check(
    'tackle vs sprinting carrier is harder (~40%)',
    sprintRate < rate && sprintRate > 0.15 && sprintRate < 0.65,
    `sprint win rate ${(sprintRate * 100).toFixed(0)}% vs fresh ${(rate * 100).toFixed(0)}%`,
  );
}

// 4a. A charged shot scores.
{
  const career = freshCareer();
  let goals = 0;
  let saves = 0;
  for (let i = 0; i < 20; i++) {
    const s = freshMatch(career, 300 + i);
    s.phase = 'play';
    const shooter = playerById(s, 'home3');
    shooter.x = 1080; shooter.y = 360;
    s.ball.owner = 'home3';
    shooter.shotCharge = 100;
    releaseShot(s, shooter, false);
    stepUntil(s, null, (st) => st.phase === 'goal' || st.ball.owner !== null || st.shotLog[0]?.saved, 3);
    if (s.shotLog[0]?.scored) goals++;
    if (s.shotLog[0]?.saved) saves++;
  }
  check(
    'charged shot scores (full power in the box)',
    goals >= 5,
    `${goals}/20 trials scored, ${saves} saved`,
  );
}

// 4b. The keeper saves a long shot.
{
  const career = freshCareer();
  let saves = 0;
  let goals = 0;
  for (let i = 0; i < 20; i++) {
    const s = freshMatch(career, 400 + i);
    s.phase = 'play';
    const shooter = playerById(s, 'home3');
    shooter.x = 700; shooter.y = 360;
    s.ball.owner = 'home3';
    shooter.shotCharge = 30;
    releaseShot(s, shooter, false);
    stepUntil(s, null, (st) => st.ball.owner !== null || st.shotLog[0]?.saved || st.phase === 'goal', 4);
    if (s.shotLog[0]?.saved) saves++;
    if (s.shotLog[0]?.scored) goals++;
  }
  check(
    'keeper saves a long shot (75% long-shot save)',
    saves >= 5,
    `${saves}/20 saved, ${goals} scored`,
  );
}

// 5. Sprint drains stamina below 30 and play degrades.
{
  const career = freshCareer();
  const s = freshMatch(career, 55);
  s.phase = 'play';
  const p = playerById(s, 'home3');
  p.sprinting = true;
  p.moving = true;
  const accFresh = passAccuracy(s, p, false);
  // Unit: sprint 6 s straight.
  for (let i = 0; i < 360; i++) updateStamina(s, p, DT);
  const below30 = p.stamina < 30;
  const speedMult = speedMultiplier(s, p);
  const accTired = passAccuracy(s, p, false);
  check(
    'sprint drains stamina below 30',
    below30,
    `stamina after 6 s sprint = ${p.stamina.toFixed(1)}`,
  );
  check(
    'tired play degrades (speed x0.75, worse passing)',
    speedMult === 0.75 && accTired < accFresh,
    `speed mult ${speedMult}, pass acc ${accFresh.toFixed(2)} -> ${accTired.toFixed(2)}`,
  );
  // Sim: a sprinting carrier in a live match loses stamina.
  const s2 = freshMatch(career, 56);
  s2.phase = 'play';
  const bot = makeBot();
  const before = Math.min(...s2.players.filter((q) => q.team === 'home').map((q) => q.stamina));
  for (let i = 0; i < 360; i++) stepMatch(s2, { mx: 1, my: 0, sprint: true }, DT);
  const after = Math.min(...s2.players.filter((q) => q.team === 'home').map((q) => q.stamina));
  check(
    'sprint drains stamina in a live match',
    after < before,
    `min home stamina ${before.toFixed(0)} -> ${after.toFixed(0)}`,
  );
}

// 6. Crowd rises on a goal and the regen boost applies.
{
  const career = freshCareer();
  const s = freshMatch(career, 66);
  s.phase = 'play';
  s.crowd = 65;
  const before = s.crowd;
  // Force a goal: ball in the top corner of the mouth, flying in.
  s.ball.owner = null;
  s.ball.x = 1180; s.ball.y = 290; s.ball.z = 0;
  s.ball.vx = 400; s.ball.vy = 0;
  s.ball.lastTouch = 'home3';
  const ticks = stepUntil(s, null, (st) => st.phase === 'goal', 2);
  const rose = s.crowd === before + 35;
  const boost = regenBoost(s);
  check(
    'crowd rises +35 on a goal',
    ticks > 0 && rose,
    `crowd ${before} -> ${s.crowd} after ${ticks} ticks`,
  );
  check(
    'crowd >= 70 gives +15% regen boost',
    s.crowd >= 70 && boost === 1.15,
    `crowd ${s.crowd}, regen multiplier ${boost}`,
  );
}

// 7. A full bot match ends at 90 s with a full-time screen.
{
  const career = freshCareer();
  const s = freshMatch(career, 77);
  const bot = makeBot();
  let ticks = 0;
  let nan = false;
  while (s.phase !== 'fulltime' && ticks < 60 * 220) {
    stepMatch(s, bot.input(s), DT);
    ticks++;
    for (const p of s.players) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) nan = true;
    }
    if (!Number.isFinite(s.ball.x) || !Number.isFinite(s.ball.y)) nan = true;
  }
  check(
    'match ends at 90 s with a full-time screen',
    s.phase === 'fulltime' && s.time === MATCH_SECONDS && s.result !== null,
    `ended after ${ticks} ticks (${(ticks / 60).toFixed(1)} s sim), score ${s.score.home}-${s.score.away}, result=${s.result?.result}`,
  );
  check(
    'bot match produces real play (passes, shots, no NaN)',
    s.stats.passes > 3 && s.stats.passes < 400 && s.stats.shots > 0 && !nan,
    `passes=${s.stats.passes}, through=${s.stats.throughBalls}, shots=${s.stats.shots}, tackles=${s.stats.tackles}`,
  );
}

// 8. Winning advances the ladder.
{
  const career = freshCareer();
  const s = freshMatch(career, 88);
  s.phase = 'play';
  s.score = { home: 3, away: 0 };
  s.time = 89.5;
  stepUntil(s, null, (st) => st.phase === 'fulltime', 5);
  check(
    'winning advances the ladder',
    s.phase === 'fulltime' && career.rung === 2 && s.result.result === 'win',
    `rung 1 -> ${career.rung}, coins earned ${s.result?.coins}`,
  );
}

// 9. Pause freezes the match; resume continues it.
{
  const career = freshCareer();
  const s = freshMatch(career, 99);
  s.phase = 'play';
  stepMatch(s, { mx: 0, my: 0 }, DT);
  const t0 = s.time;
  s.paused = true;
  for (let i = 0; i < 120; i++) stepMatch(s, { mx: 1, my: 0 }, DT);
  const frozen = s.time === t0;
  s.paused = false;
  for (let i = 0; i < 60; i++) stepMatch(s, { mx: 0, my: 0 }, DT);
  check(
    'pause/resume',
    frozen && s.time > t0,
    `time ${t0.toFixed(2)} -> ${s.time.toFixed(2)} (frozen while paused: ${frozen})`,
  );
}

// 10. Reset returns to rung 1.
{
  const c = resetCareer();
  check('reset to rung 1', c.rung === 1 && c.coins === 0 && Object.keys(c.upgrades).length === 0, `rung=${c.rung}`);
}

console.log(`\n${results.filter((r) => r.ok).length}/${results.length} cases passed`);
if (failures > 0) {
  console.error(`${failures} case(s) FAILED`);
  process.exit(1);
}
