// SENJA FC — game state. One job: create and hold the plain data of a match and
// of the career (coins, upgrades, feats, ladder), plus localStorage save/load.
// No rendering, no input, no DOM here — the harness imports this in Node.
import { CENTER, GOAL, MATCH_SECONDS, PITCH, RUNGS, SAVE_KEY } from './constants.js';
import { makeRng } from './rng.js';

export const TEAMS = {
  home: { key: 'home', name: 'SENJA FC', short: 'SENJA', attack: +1 },
  away: { key: 'away', name: '', short: '', attack: -1 },
};

const ROLES = ['GK', 'DF', 'DF', 'FW', 'FW'];
// Home anchors (attacking +x) as fractions of the pitch; away mirrors them.
const ANCHORS = [
  { x: 0.06, y: 0.50 }, // GK
  { x: 0.28, y: 0.22 }, // DF
  { x: 0.28, y: 0.78 }, // DF
  { x: 0.58, y: 0.30 }, // FW
  { x: 0.58, y: 0.70 }, // FW
];

export function anchorFor(teamKey, roleIndex, ballX) {
  const a = ANCHORS[roleIndex];
  const px = PITCH.x + a.x * PITCH.w;
  const py = PITCH.y + a.y * PITCH.h;
  if (teamKey === 'home') {
    // Role anchor shifts with the ball: the team leans toward the play.
    const lean = (ballX - CENTER.x) * 0.22;
    return { x: px + lean, y: py };
  }
  const mx = PITCH.x + PITCH.w - a.x * PITCH.w;
  const lean = (ballX - CENTER.x) * 0.22;
  return { x: mx + lean, y: py };
}

export function makePlayer(teamKey, idx, rungProfile) {
  const role = ROLES[idx];
  const base = role === 'GK' ? 175 : role === 'DF' ? 205 : 225;
  const prof = teamKey === 'away' ? rungProfile : null;
  const speed = base * (prof ? prof.speed : 1);
  return {
    id: `${teamKey}${idx}`,
    team: teamKey,
    role,
    idx,
    x: 0, y: 0, vx: 0, vy: 0,
    speed,
    stamina: 100,
    sprinting: false,
    moving: false,
    home: { x: 0, y: 0 },
    mark: null, // player id this defender man-marks
    intent: { mx: 0, my: 0, sprint: false, action: null },
    beaten: 0, // seconds left of "beaten" after a failed tackle
    tackleTimer: 0, // seconds left of a live tackle
    tackleCooldown: 0,
    diveError: null, // keeper's guessed corner offset for the current shot
    decideTimer: 0, // seconds until the AI may make another pass/shoot decision
    shotCharge: 0,
    isControlled: false,
  };
}

export function makeCareer() {
  return {
    rung: 1, // 1..7
    coins: 0,
    upgrades: {}, // id -> true
    feats: {}, // id -> true
    careerGoals: 0,
    careerTackles: 0,
    winStreak: 0,
    losses: 0,
    wins: 0,
    draws: 0,
    bestRung: 1,
  };
}

export function loadCareer() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return makeCareer();
    const parsed = JSON.parse(raw);
    return { ...makeCareer(), ...parsed, upgrades: parsed.upgrades || {}, feats: parsed.feats || {} };
  } catch {
    return makeCareer();
  }
}

export function saveCareer(career) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(career));
  } catch {
    // Hosted pages may block storage; the game still plays.
  }
}

export function resetCareer() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch { /* ignore */ }
  return makeCareer();
}

export function makeMatchState(career, opts = {}) {
  const rungIndex = (opts.rung ?? career.rung) - 1;
  const rung = RUNGS[rungIndex];
  const rng = makeRng(opts.seed ?? (1234 + rungIndex * 7919));
  const state = {
    kind: 'match',
    seed: opts.seed ?? (1234 + rungIndex * 7919),
    rng,
    rungIndex,
    rung,
    career,
    time: 0, // seconds elapsed (0..90)
    score: { home: 0, away: 0 },
    phase: 'kickoff', // kickoff | play | goal | fulltime | paused(handled by flag)
    phaseTimer: KICKOFF_PAUSE_VALUE,
    paused: false,
    ball: {
      x: CENTER.x, y: CENTER.y, z: 0,
      vx: 0, vy: 0, vz: 0,
      owner: null, // player id or null when free
      trail: [],
      lastTouch: null,
      shotPower: 0,
      shotFromX: 0,
      isLob: false,
      lobTarget: null,
    },
    players: [],
    controlledId: 'home3',
    passChain: 0, // consecutive completed passes by Senja this move
    passChainTeam: null,
    noTrapId: null, // the passer/shooter cannot re-trap their own ball for 0.3 s
    noTrapTimer: 0,
    crowd: career.upgrades.kapten_lapangan ? 30 : 10,
    coinsEarned: 0,
    goalsByPlayer: {}, // player id -> goals this match
    tacklesWon: 0,
    tacklesLost: 0,
    shots: 0,
    saves: 0,
    concededAt0_2: false,
    wasDown02: false,
    events: [], // {t, text} feed for the HUD
    banner: null, // {text, sub, timer}
    toast: null, // {text, timer}
    confetti: [],
    crowdWave: 0, // 0..1 wave energy
    netRipple: 0, // 0..1 net deformation
    netSide: null, // 'left' | 'right'
    markTimer: 0, // man-mark refresh countdown
    stats: { passes: 0, throughBalls: 0, lobs: 0, tackles: 0, shots: 0, shotsOnTarget: 0 },
    result: null, // {win|draw|loss, coins, feats:[]}
    featFivePassGoal: false,
    featLongGoal: false,
    wasDown02: false,
    penaltyPerfect: false,
    lastGoalTeam: null,
    crowdTime: 0,
    shotLog: [], // for the harness: every shot {power, scored, saved, long}
    passLog: [], // for the harness: every pass {type, completed}
    tackleLog: [], // for the harness: every tackle {won}
  };
  for (let i = 0; i < 5; i++) {
    state.players.push(makePlayer('home', i, rung));
    state.players.push(makePlayer('away', i, rung));
  }
  TEAMS.away.name = rung.name;
  TEAMS.away.short = rung.name.toUpperCase().replace('GANG ', 'G.');
  resetPositions(state);
  return state;
}

export const KICKOFF_PAUSE_VALUE = 0.9;

export function resetPositions(state, kickoffTeam = 'home') {
  const { players } = state;
  for (const p of players) {
    const a = anchorFor(p.team, p.idx, CENTER.x);
    p.home = a;
    p.x = a.x;
    p.y = a.y;
    p.vx = 0; p.vy = 0;
    p.stamina = Math.max(p.stamina, 55);
    p.beaten = 0; p.tackleTimer = 0; p.tackleCooldown = 0; p.shotCharge = 0;
    p.mark = null;
    p.intent = { mx: 0, my: 0, sprint: false, action: null };
  }
  // Kickoff: the kicking team's FWs stand by the centre spot.
  const fw1 = players.find((p) => p.team === kickoffTeam && p.idx === 3);
  const fw2 = players.find((p) => p.team === kickoffTeam && p.idx === 4);
  fw1.x = CENTER.x - 26; fw1.y = CENTER.y - 14;
  fw2.x = CENTER.x - 26; fw2.y = CENTER.y + 14;
  const other = players.find((p) => p.team !== kickoffTeam && p.idx === 3);
  other.x = CENTER.x + 60; other.y = CENTER.y - 30;
  state.ball.x = CENTER.x; state.ball.y = CENTER.y; state.ball.z = 0;
  state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0;
  state.ball.owner = fw1.id;
  state.ball.lastTouch = fw1.id;
  state.ball.trail = [];
  state.ball.isLob = false;
  state.ball.lobTarget = null;
  state.passChain = 0;
  state.passChainTeam = null;
  state.controlledId = kickoffTeam === 'home' ? fw1.id : state.controlledId;
}

export function playerById(state, id) {
  return state.players.find((p) => p.id === id) || null;
}

export function teamPlayers(state, teamKey) {
  return state.players.filter((p) => p.team === teamKey);
}

export function ballCarrier(state) {
  return state.ball.owner ? playerById(state, state.ball.owner) : null;
}

export function goalLineX(teamKey) {
  // The goal the team defends: home defends left, away defends right.
  return teamKey === 'home' ? PITCH.x : PITCH.x + PITCH.w;
}

export function attackGoalX(teamKey) {
  return teamKey === 'home' ? PITCH.x + PITCH.w : PITCH.x;
}

export function goalCenterY() {
  return CENTER.y;
}

export function insideGoalMouth(y) {
  return Math.abs(y - CENTER.y) < GOAL.half;
}
