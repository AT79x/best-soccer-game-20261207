// SENJA FC — Liga Gang Senja. Shared tuning numbers, palette, pitch geometry,
// ladder profiles, upgrades and feats. One job: the game's constants.
export const W = 1280;
export const H = 720;

// Pitch geometry (horizontal pitch, goals left and right).
export const PITCH = { x: 56, y: 96, w: 1168, h: 528 };
export const GOAL = { depth: 26, half: 76 }; // goal mouth half-height
export const CENTER = { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2 };

// Palette: dusk street football — indigo field, one warm amber accent.
export const PAL = {
  skyTop: '#1b1f4b',
  skyBot: '#2c2a5e',
  asphalt: '#3a3f66',
  asphaltDark: '#33375c',
  chalk: '#f4f1e4',
  amber: '#ffb02e',
  amberDark: '#e08a00',
  teal: '#1fb6a6',
  tealDark: '#0e8a7d',
  white: '#ffffff',
  ball: '#fdfdf4',
  hudBg: 'rgba(12,14,38,0.82)',
  hudLine: '#ffb02e',
  crowdLow: '#7c86b8',
  crowdHigh: '#ffb02e',
  red: '#ff5a5a',
  green: '#4ade80',
};

export const MATCH_SECONDS = 90; // 90 s of real time = 90' of match time
export const GOAL_PAUSE = 1.6; // seconds the game freezes on a goal
export const KICKOFF_PAUSE = 0.9;

// Passing (system 1)
export const PASS = {
  groundSpeed: 420,
  throughSpeed: 520,
  lobLandAhead: 180,
  baseAccuracy: 0.92, // fresh
  staminaLossPer10: 0.01, // -1% per 10 stamina lost
  pressedPenalty: 0.08, // -8% when a defender is within 40 px
  pressRadius: 40,
  interceptRadius: 16,
};

// Pressing & tackling (system 2)
export const TACKLE = {
  window: 0.35, // seconds the tackle is live
  successFresh: 0.70,
  successVsSprint: 0.40,
  beatenTime: 1.2, // failed tackle leaves you beaten
  pressSpeedMult: 1.15,
  markRefresh: 0.4, // seconds between man-mark re-assignments
};

// Shooting (system 3)
export const SHOT = {
  chargeTime: 0.8, // seconds to charge 0 -> 100
  speedMin: 380,
  speedMax: 720,
  coneFreshDeg: 6,
  coneTiredDeg: 14,
  gkSaveInBoxLow: 0.55,
  gkSaveInBoxFull: 0.25,
  gkSaveLong: 0.75,
  risePower: 60, // ball rises (arc + shadow) above this power
  boxDist: 260, // px from goal line that counts as "in the box"
};

// Stamina (system 4)
export const STAMINA = {
  max: 100,
  sprintDrain: 12, // per second
  walkRegen: 6,
  standRegen: 10,
  tiredBelow: 30,
  tiredSpeedMult: 0.75,
  tiredPassPenalty: 0.15,
  tiredShotCap: 70,
  tiredTacklePenalty: 0.20,
};

// Crowd & momentum (system 5)
export const CROWD = {
  goal: 35,
  bigSave: 15,
  fivePassMove: 10,
  conceded: -20,
  boostAt: 70, // at or above: home boost
  boostRegen: 0.15, // +15% stamina regen
  boostShotAcc: 0.05, // +5% shot accuracy
};

// Coins & upgrades (system 6)
export const COINS = { win: 60, draw: 25, goal: 10, featMin: 20, featMax: 50 };
export const UPGRADES = [
  { id: 'sepatu_kilat', name: 'Sepatu Kilat', cost: 80, desc: '+12% kecepatan lari' },
  { id: 'paru_baja', name: 'Paru-Paru Baja', cost: 100, desc: 'Stamina 130, drain -25%' },
  { id: 'umpan_sutra', name: 'Umpan Sutra', cost: 70, desc: '+10% akurasi umpan' },
  { id: 'tembakan_meriam', name: 'Tembakan Meriam', cost: 90, desc: '+15% kekuatan tembakan' },
  { id: 'sarung_tangan', name: 'Sarung Tangan', cost: 80, desc: 'Kiper +12% penyelamatan' },
  { id: 'taktik_pelatih', name: 'Taktik Pelatih', cost: 120, desc: 'Rekan menekan & menandai lebih pintar' },
  { id: 'kapten_lapangan', name: 'Kapten Lapangan', cost: 60, desc: 'Crowd mulai di 30' },
  { id: 'sepatu_emas', name: 'Sepatu Emas', cost: 150, desc: 'Chip shot terbuka (tahan T)' },
];

// The 7-rung ladder: each rung adds a skill profile and a behaviour.
export const RUNGS = [
  { name: 'Gang Becak', stars: 1, speed: 0.85, marking: 0.40, passAcc: 0.75, shoot: 0.70, press: 0.30, gk: 0.80, note: 'Lambat, penjagaan longgar, kiper di garis.' },
  { name: 'Gang Warung Kopi', stars: 1, speed: 0.90, marking: 0.50, passAcc: 0.80, shoot: 0.75, press: 0.40, gk: 0.85, note: 'Lebih sering mengumpan, masih longgar.' },
  { name: 'Gang Ojek', stars: 2, speed: 1.00, marking: 0.60, passAcc: 0.85, shoot: 0.85, press: 0.50, gk: 0.90, doubleTeam: true, note: 'Winger cepat; bek kedua ikut menekan.' },
  { name: 'Gang Pasar', stars: 2, speed: 1.05, marking: 0.70, passAcc: 0.85, shoot: 0.85, press: 0.75, gk: 0.95, doubleTeam: true, note: 'Press keras, garis pertahanan tinggi.' },
  { name: 'Gang Terminal', stars: 3, speed: 1.10, marking: 0.75, passAcc: 0.90, shoot: 0.90, press: 0.70, gk: 1.00, doubleTeam: true, gkRush: true, note: 'Kiper keluar menghadang umpan terobosan.' },
  { name: 'Gang Pelabuhan', stars: 3, speed: 1.12, marking: 0.90, passAcc: 0.90, shoot: 0.95, press: 0.80, gk: 1.05, doubleTeam: true, gkRush: true, note: 'Tembakan jauh kuat, penjagaan ketat.' },
  { name: 'Gang Stadion', stars: 4, speed: 1.20, marking: 0.95, passAcc: 0.95, shoot: 0.95, press: 0.85, gk: 1.10, doubleTeam: true, gkRush: true, note: 'Sang juara. Semuanya: ganda, keluar, serangan balik.' },
];

// 12 feats (quests). Each: id, name, coins, and how it is checked (see ladder.js).
export const FEATS = [
  { id: 'hattrick', name: 'Hat-trick', desc: '3 gol satu pemain dalam satu laga', coins: 50 },
  { id: 'cleansheet', name: 'Clean Sheet', desc: 'Menang tanpa kebobolan', coins: 40 },
  { id: 'lima_umpan', name: 'Gol dari 5 Umpan', desc: 'Gol setelah 5 umpan beruntun', coins: 40 },
  { id: 'gol_sendiri', name: 'Gol dari Lapangan Sendiri', desc: 'Gol dari separuh lapangan sendiri', coins: 50 },
  { id: 'tekel10', name: '10 Tekel Satu Laga', desc: '10 tekel berhasil dalam satu laga', coins: 30 },
  { id: 'comeback', name: 'Comeback 0-2', desc: 'Menang setelah tertinggal 0-2', coins: 50 },
  { id: 'menang3', name: '3 Kemenangan Beruntun', desc: 'Menang 3 rung berturut-turut', coins: 40 },
  { id: 'gol50', name: '50 Gol Karier', desc: '50 gol sepanjang karier', coins: 50 },
  { id: 'final70', name: 'Menang Final 7-0', desc: 'Kalahkan Gang Stadion 7-0', coins: 50 },
  { id: 'tekel100', name: '100 Tekel Karier', desc: '100 tekel sepanjang karier', coins: 40 },
  { id: 'juara_tanpa_kalah', name: 'Juara Tanpa Kalah', desc: 'Menangi 7 rung tanpa sekali kalah', coins: 50 },
  { id: 'penalti5', name: 'Penalti Sempurna', desc: '5 penalti masuk di latihan', coins: 20 },
];

export const SAVE_KEY = 'senja-fc-save-v1';
