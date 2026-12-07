// SENJA FC — Liga Gang Senja. Boot + screens + human input.
// The match simulation itself lives in match.js (pure, harness-tested); this
// file wires it to the canvas, the keyboard/mouse, the penalty training room
// and the deterministic screenshot staging (?shot=cover|goal|penalty|fulltime).
import { CENTER, GOAL, H, MATCH_SECONDS, PAL, PITCH, RUNGS, W } from './constants.js';
import { clamp } from './rng.js';
import { loadCareer, makeCareer, makeMatchState, playerById, saveCareer } from './state.js';
import { stepMatch } from './match.js';
import { attachInput, consumePressed, held, makeInput, wasPressed } from './input.js';
import { buyUpgrade } from './coins.js';
import { drawBackground, drawBall, drawConfetti, drawGoals, drawHud, drawPause, drawPitch, drawPlayers } from './render.js';
import { buttonHit, drawButton, drawFullTime, drawMenu, drawShop } from './screens.js';
import { kickSound, setMuted, startCrowdBed, whistle } from './audio.js';
import { spawnConfetti } from './crowd.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

let career = loadCareer();
let screen = 'menu'; // menu | shop | match | penalty | fulltime
let match = null;
let penalty = null;
let shopButtons = [];
let menuButtons = [];
let fullButtons = [];
let shotMode = null; // ?shot= staging name, or null
let shotSeed = 7;
let frozen = false; // staged screenshots stop the sim after setup
let lastTime = 0;
let shotChargeHeld = false;
let prevSpace = false;

let mutedFlag = false;

const input = makeInput();
attachInput(input, canvas);

const params = new URLSearchParams(location.search);
if (params.get('shot')) {
  shotMode = params.get('shot');
  shotSeed = Number(params.get('seed') || 7);
}

// ---------- penalty training room ----------
function makePenalty() {
  return {
    attempt: 0, // 0..4
    scored: 0,
    aim: 0, // -1..1 across the goal mouth
    power: 0,
    charging: false,
    phase: 'aim', // aim | power | flight | result
    ball: { x: CENTER.x, y: PITCH.y + PITCH.h - 120, z: 0, vx: 0, vy: 0, vz: 0 },
    gk: { x: PITCH.x + PITCH.w - 60, y: CENTER.y, dive: 0, dir: 0 },
    timer: 0,
    message: '',
    done: false,
  };
}

function stepPenalty(dt) {
  const p = penalty;
  if (!p || p.done) return;
  if (p.phase === 'aim') {
    // Aim arrow sweeps with the mouse / arrow keys.
    const target = clamp((input.mouse.x - (PITCH.x + PITCH.w - 60)) / 120, -1, 1);
    if (input.mouse.x > 0) p.aim = target;
    if (held(input, 'ArrowLeft', 'a')) p.aim = clamp(p.aim - dt * 1.6, -1, 1);
    if (held(input, 'ArrowRight', 'd')) p.aim = clamp(p.aim + dt * 1.6, -1, 1);
    if (wasPressed(input, ' ', 'Enter')) {
      p.phase = 'power';
      p.charging = true;
      p.power = 0;
    }
  } else if (p.phase === 'power') {
    p.power = Math.min(100, p.power + (100 / 0.8) * dt);
    if (!held(input, ' ') || p.power >= 100) {
      // Release: shoot!
      p.charging = false;
      p.phase = 'flight';
      const goalX = PITCH.x + PITCH.w;
      const aimY = CENTER.y + p.aim * 60;
      const dx = goalX - p.ball.x;
      const dy = aimY - p.ball.y;
      const len = Math.hypot(dx, dy);
      const speed = 420 + p.power * 3;
      p.ball.vx = (dx / len) * speed;
      p.ball.vy = (dy / len) * speed;
      p.ball.vz = p.power > 60 ? 240 : 0;
      // The keeper dives at a random side; a well-placed powerful shot beats him.
      p.gk.dir = Math.random() < 0.5 ? -1 : 1;
      p.gk.dive = 1;
      kickSound(p.power);
    }
  } else if (p.phase === 'flight') {
    p.ball.x += p.ball.vx * dt;
    p.ball.y += p.ball.vy * dt;
    p.ball.z += p.ball.vz * dt;
    if (p.ball.z > 0) {
      p.ball.vz -= 900 * dt;
      if (p.ball.z <= 0) { p.ball.z = 0; p.ball.vz = 0; }
    }
    p.gk.x += p.gk.dir * 260 * dt;
    p.gk.y = CENTER.y + p.gk.dir * 40 * p.gk.dive;
    if (p.ball.x >= PITCH.x + PITCH.w - 4) {
      const inMouth = Math.abs(p.ball.y - CENTER.y) < GOAL.half;
      const gkReach = Math.abs(p.ball.y - p.gk.y) < 42;
      const saved = inMouth && gkReach && Math.random() < 0.45;
      if (inMouth && !saved) {
        p.scored++;
        p.message = 'GOL! ⚽';
        goalCheer();
      } else if (saved) {
        p.message = 'DITANGKAP KIPER!';
      } else {
        p.message = 'MELESET!';
      }
      p.phase = 'result';
      p.timer = 1.4;
    }
  } else if (p.phase === 'result') {
    p.timer -= dt;
    if (p.timer <= 0) {
      p.attempt++;
      if (p.attempt >= 5) {
        p.done = true;
        if (p.scored === 5) {
          career.penaltyPerfect = true;
          career.feats.penalti5 = true;
          career.coins += 20;
          saveCareer(career);
        }
      } else {
        p.ball = { x: CENTER.x, y: PITCH.y + PITCH.h - 120, z: 0, vx: 0, vy: 0, vz: 0 };
        p.gk = { x: PITCH.x + PITCH.w - 60, y: CENTER.y, dive: 0, dir: 0 };
        p.aim = 0; p.power = 0; p.phase = 'aim'; p.message = '';
      }
    }
  }
}

function drawPenalty() {
  const p = penalty;
  drawBackground(ctx, { crowdWave: 0, crowdTime: performance.now() / 1000 });
  drawPitch(ctx);
  drawGoals(ctx, { netSide: null, netRipple: 0 });
  // Title bar.
  ctx.fillStyle = PAL.hudBg;
  ctx.fillRect(8, 8, W - 16, 64);
  ctx.fillStyle = PAL.amber;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LATIHAN PENALTI', 26, 36);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`GOL ${p.scored}/${p.attempt}  ·  PERCOBAAN ${Math.min(p.attempt + 1, 5)}/5`, W - 26, 36);
  ctx.fillStyle = '#cfd3f2';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Gerakkan mouse / ← → untuk membidik · SPASI tahan untuk tenaga, lepas untuk menendang', W - 26, 60);
  // Shooter + keeper.
  drawPlayerFigure(ctx, p.ball.x - 40, p.ball.y, PAL.amber, '9');
  drawPlayerFigure(ctx, p.gk.x, p.gk.y, PAL.teal, '1');
  // Aim arrow.
  if (p.phase === 'aim' || p.phase === 'power') {
    const aimY = CENTER.y + p.aim * 60;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(p.ball.x, p.ball.y);
    ctx.lineTo(PITCH.x + PITCH.w - 10, aimY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = PAL.amber;
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w - 10, aimY, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3a2500';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // Power bar.
  if (p.phase === 'power' || p.phase === 'flight') {
    const bw = 260;
    const bx = W / 2 - bw / 2;
    const by = H - 90;
    ctx.fillStyle = 'rgba(12,14,38,0.85)';
    ctx.fillRect(bx - 10, by - 26, bw + 20, 62);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TENAGA TEMBAKAN', W / 2, by - 8);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(bx, by, bw, 16);
    const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    grad.addColorStop(0, '#4ade80');
    grad.addColorStop(0.6, '#ffb02e');
    grad.addColorStop(1, '#ff5a5a');
    ctx.fillStyle = grad;
    ctx.fillRect(bx, by, bw * (p.power / 100), 16);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(`${Math.round(p.power)}`, W / 2, by + 34);
  }
  // Ball.
  ctx.fillStyle = '#fdfdf4';
  ctx.beginPath();
  ctx.arc(p.ball.x, p.ball.y - p.ball.z * 0.55, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PAL.amber;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Result message.
  if (p.phase === 'result') {
    ctx.fillStyle = 'rgba(12,14,38,0.85)';
    ctx.fillRect(W / 2 - 200, 240, 400, 80);
    ctx.fillStyle = PAL.amber;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.message, W / 2, 292);
  }
  if (p.done) {
    ctx.fillStyle = 'rgba(10,12,32,0.88)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = PAL.amber;
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`LATIHAN SELESAI — ${p.scored}/5`, W / 2, 300);
    ctx.fillStyle = '#ffffff';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText(p.scored === 5 ? '★ FEAT: Penalti Sempurna! +◉ 20' : 'Latihan lagi untuk 5/5 — feat Penalti Sempurna menanti.', W / 2, 344);
    drawButton(ctx, W / 2 - 140, 400, 280, 54, '🏠  MENU UTAMA', PAL.amber, '#3a2500', input.mouse, 'menu');
  }
  ctx.textAlign = 'left';
}

function drawPlayerFigure(ctx, x, y, color, num) {
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(x, y + 13, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = color === PAL.amber ? '#3a2500' : '#04241f';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(num, x, y + 0.5);
  ctx.textBaseline = 'alphabetic';
}

// ---------- human input -> match intent ----------
function readHumanInput() {
  const carrier = match ? match.ball.owner : null;
  const controlledIsCarrier = carrier && carrier === match.controlledId;
  let mx = 0;
  let my = 0;
  if (held(input, 'ArrowLeft', 'a')) mx -= 1;
  if (held(input, 'ArrowRight', 'd')) mx += 1;
  if (held(input, 'ArrowUp', 'w')) my -= 1;
  if (held(input, 'ArrowDown', 's')) my += 1;
  const len = Math.hypot(mx, my) || 1;
  const space = held(input, ' ');
  const spacePressed = wasPressed(input, ' ');
  const human = {
    mx: mx / len, my: my / len,
    sprint: held(input, 'Shift'),
    pass: wasPressed(input, 'x'),
    through: wasPressed(input, 'c'),
    lob: wasPressed(input, 'v'),
    shootHeld: false,
    shootReleased: false,
    tackle: false,
    chip: held(input, 't') && !!career.upgrades.sepatu_emas,
  };
  // Mouse click: pass toward the clicked point (nearest mate in that direction).
  if (input.mouse.clicked && match && controlledIsCarrier) {
    const c = playerById(match, match.controlledId);
    const target = bestPassTargetMouse(match, c);
    if (target) {
      human.pass = true;
      human.passTarget = target;
    }
  }
  if (controlledIsCarrier) {
    human.shootHeld = space;
    human.shootReleased = prevSpace && !space; // released this tick
    // A quick tap (press + release within a tick) also shoots at low power.
    if (spacePressed && !prevSpace) human.shootTap = true;
  } else {
    human.tackle = spacePressed;
  }
  prevSpace = space;
  return human;
}

function bestPassTargetMouse(state, carrier) {
  const mates = state.players.filter((p) => p.team === carrier.team && p.id !== carrier.id);
  const clickAngle = Math.atan2(input.mouse.y - carrier.y, input.mouse.x - carrier.x);
  let best = null;
  let bestScore = -1e9;
  for (const m of mates) {
    const a = Math.atan2(m.y - carrier.y, m.x - carrier.x);
    let diff = Math.abs(a - clickAngle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    const d = Math.hypot(m.x - carrier.x, m.y - carrier.y);
    const score = -diff * 200 - d * 0.1;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

// ---------- screenshot staging ----------
function stageShot(name) {
  frozen = false;
  if (name === 'cover') {
    career = { ...makeCareer(), coins: 120, rung: 4 };
    match = makeMatchState(career, { rung: 4, seed: shotSeed });
    match.score = { home: 2, away: 1 };
    match.time = 67;
    match.crowd = 55;
    match.phase = 'play';
    match.coinsEarned = 40;
    match.passChain = 3;
    // Mid-match attacking third: carrier dribbles, a through pass in flight.
    const carrier = playerById(match, 'home3');
    const receiver = playerById(match, 'home4');
    carrier.x = 880; carrier.y = 330;
    receiver.x = 1080; receiver.y = 300;
    receiver.intent = { mx: 1, my: -0.2, sprint: true, action: null };
    const df = playerById(match, 'away2');
    df.x = 960; df.y = 350; df.beaten = 0.8;
    match.ball.owner = null;
    match.ball.x = 950; match.ball.y = 322; match.ball.z = 0;
    match.ball.vx = 520; match.ball.vy = -40;
    match.ball.lastTouch = 'home3';
    match.ball.trail = [];
    for (let i = 0; i < 14; i++) {
      match.ball.trail.push({ x: 950 - i * 9, y: 322 + i * 1.2, z: 0 });
    }
    match.controlledId = 'home4';
    match.events = [
      { t: 63, text: 'UMPAN TEROBOSAN! Receiver berlari menyongsong bola' },
      { t: 65, text: 'Bek Gang Pasar tertinggal — ruang terbuka!' },
    ];
    match.crowdTime = 3.2;
    // Hand-placed frame: freeze immediately so the staged through ball stays in flight.
    frozen = true;
  } else if (name === 'goal') {
    career = { ...makeCareer(), coins: 150, rung: 4 };
    match = makeMatchState(career, { rung: 4, seed: shotSeed });
    match.score = { home: 3, away: 1 };
    match.time = 68;
    match.crowd = 92;
    match.phase = 'goal';
    match.phaseTimer = 1.2;
    match.coinsEarned = 50;
    match.passChain = 5;
    match.crowdWave = 0.9;
    match.netSide = 'right';
    match.netRipple = 1;
    match.banner = { text: 'GOOOL!', sub: 'SENJA 3–1 G. PASAR', timer: 1.6 };
    match.toast = { text: '★ FEAT: Gol dari 5 Umpan Beruntun!', timer: 2.4 };
    match.ball.owner = null;
    match.ball.x = PITCH.x + PITCH.w + 12;
    match.ball.y = CENTER.y - 12;
    match.ball.z = 0;
    match.ball.vx = 120; match.ball.vy = 0;
    match.ball.trail = [];
    for (let i = 0; i < 14; i++) match.ball.trail.push({ x: PITCH.x + PITCH.w + 12 - i * 12, y: CENTER.y - 12, z: 0 });
    const gk = playerById(match, 'away0');
    gk.x = PITCH.x + PITCH.w - 90; gk.y = CENTER.y + 60;
    const scorer = playerById(match, 'home4');
    scorer.x = 1060; scorer.y = 330;
    match.crowdTime = 1.1;
    // Confetti burst, stepped so it spreads (goal phase only animates confetti).
    spawnConfetti(match, PITCH.x + PITCH.w - 40, CENTER.y);
    for (let i = 0; i < 24; i++) stepMatch(match, { mx: 0, my: 0 }, 1 / 60);
    frozen = true;
  } else if (name === 'penalty') {
    screen = 'penalty';
    penalty = makePenalty();
    penalty.phase = 'power';
    penalty.power = 72;
    penalty.aim = 0.55;
    penalty.attempt = 2;
    penalty.scored = 2;
    frozen = true;
  } else if (name === 'fulltime') {
    career = { ...makeCareer(), coins: 210, rung: 5, wins: 4, winStreak: 3 };
    career.feats.hattrick = true;
    career.feats.lima_umpan = true;
    match = makeMatchState(career, { rung: 4, seed: shotSeed });
    match.score = { home: 3, away: 1 };
    match.time = MATCH_SECONDS;
    match.result = { result: 'win', coins: 90, feats: [
      { id: 'hattrick', name: 'Hat-trick', coins: 50 },
      { id: 'lima_umpan', name: 'Gol dari 5 Umpan', coins: 40 },
    ], score: { home: 3, away: 1 } };
    match.coinsEarned = 90;
    match.phase = 'fulltime';
    screen = 'fulltime';
    frozen = true;
  }
}

// ---------- main loop ----------
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - lastTime) / 1000 || 1 / 60);
  lastTime = t;

  // Global keys.
  if (wasPressed(input, 'm')) { mutedFlag = !mutedFlag; setMuted(mutedFlag); }
  if (wasPressed(input, 'p') && screen === 'match' && match) {
    match.paused = !match.paused;
  }
  if (wasPressed(input, 'Escape') && screen === 'shop') screen = 'menu';

  if (screen === 'menu') {
    menuButtons = drawMenu(ctx, career, input.mouse);
    const hit = buttonHit(menuButtons, input.mouse);
    if (hit === 'play' || wasPressed(input, 'Enter')) {
      startMatch();
    } else if (hit === 'penalty') {
      screen = 'penalty';
      penalty = makePenalty();
    } else if (hit === 'shop') {
      screen = 'shop';
    }
  } else if (screen === 'shop') {
    shopButtons = drawShop(ctx, career, input.mouse);
    const hit = buttonHit(shopButtons, input.mouse);
    if (hit === 'back') screen = 'menu';
    else if (hit) {
      const res = buyUpgrade(career, hit);
      if (res.ok) saveCareer(career);
    }
  } else if (screen === 'match' && match) {
    if (!match.paused && !frozen) {
      const human = readHumanInput();
      stepMatch(match, human, dt);
      if (match.phase === 'fulltime') {
        saveCareer(career);
        screen = 'fulltime';
      }
    }
    drawBackground(ctx, match);
    drawPitch(ctx);
    drawGoals(ctx, match);
    drawPlayers(ctx, match);
    drawBall(ctx, match);
    drawConfetti(ctx, match);
    drawHud(ctx, match, career);
    if (match.paused) drawPause(ctx);
  } else if (screen === 'penalty' && penalty) {
    if (!frozen) stepPenalty(dt);
    drawPenalty();
    if (penalty.done) {
      const hit = buttonHit([{ id: 'menu', x: W / 2 - 140, y: 400, w: 280, h: 54 }], input.mouse);
      if (hit === 'menu') screen = 'menu';
    }
  } else if (screen === 'fulltime' && match) {
    drawBackground(ctx, match);
    drawPitch(ctx);
    drawGoals(ctx, match);
    drawPlayers(ctx, match);
    drawBall(ctx, match);
    fullButtons = drawFullTime(ctx, match, career, input.mouse);
    const hit = buttonHit(fullButtons, input.mouse);
    if (hit === 'next') {
      startMatch();
    } else if (hit === 'menu') {
      screen = 'menu';
    }
  }
  consumePressed(input);
}

function startMatch() {
  match = makeMatchState(career, {});
  match.phase = 'kickoff';
  match.phaseTimer = 0.9;
  screen = 'match';
  startCrowdBed();
  whistle(1);
}

// ---------- boot ----------
if (shotMode) {
  stageShot(shotMode);
  if (shotMode === 'penalty' || shotMode === 'fulltime') {
    // Staged screens render on the first frame.
  } else {
    screen = 'match';
  }
}
requestAnimationFrame(frame);
