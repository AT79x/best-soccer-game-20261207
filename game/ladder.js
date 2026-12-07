// SENJA FC — ladder & feats (campaign). One job: the 7-rung ladder, the 12
// feats, and what happens when a match ends (advance, replay, save).
import { FEATS, RUNGS } from './constants.js';
import { awardFeatCoins, matchCoins } from './coins.js';

export function rungName(career) {
  return RUNGS[career.rung - 1].name;
}

export function isFinalRung(career) {
  return career.rung >= RUNGS.length;
}

// Check every feat against the match + career; returns newly earned feats.
export function checkFeats(state) {
  const career = state.career;
  const earned = [];
  const s = state.score;
  const goalsFor = s.home;
  const goalsAgainst = s.away;
  const result = goalsFor > goalsAgainst ? 'win' : goalsFor === goalsAgainst ? 'draw' : 'loss';
  const scorerGoals = Math.max(0, ...Object.values(state.goalsByPlayer));

  const grant = (id) => {
    if (career.feats[id]) return;
    const feat = FEATS.find((f) => f.id === id);
    if (!feat) return;
    career.feats[id] = true;
    awardFeatCoins(career, feat);
    earned.push(feat);
  };

  if (result === 'win' && scorerGoals >= 3) grant('hattrick');
  if (result === 'win' && goalsAgainst === 0) grant('cleansheet');
  if (state.featFivePassGoal) grant('lima_umpan');
  if (state.featLongGoal) grant('gol_sendiri');
  if (state.tacklesWon >= 10) grant('tekel10');
  if (result === 'win' && state.wasDown02) grant('comeback');
  if (career.winStreak >= 3) grant('menang3');
  if (career.careerGoals >= 50) grant('gol50');
  if (state.rungIndex === 6 && result === 'win' && goalsFor === 7 && goalsAgainst === 0) grant('final70');
  if (career.careerTackles >= 100) grant('tekel100');
  if (state.rungIndex === 6 && result === 'win' && career.losses === 0) grant('juara_tanpa_kalah');
  if (state.penaltyPerfect) grant('penalti5');
  return earned;
}

// Finish a match: coins, feats, ladder advance, career counters, save payload.
export function finishMatch(state) {
  const career = state.career;
  const s = state.score;
  const result = s.home > s.away ? 'win' : s.home === s.away ? 'draw' : 'loss';
  const coins = matchCoins(result, s.home);
  career.coins += coins;
  career.careerGoals += s.home;
  if (result === 'win') {
    career.wins++;
    career.winStreak++;
    if (career.rung < RUNGS.length) {
      career.rung++;
      career.bestRung = Math.max(career.bestRung, career.rung);
    }
  } else if (result === 'loss') {
    career.losses++;
    career.winStreak = 0;
  } else {
    career.draws++;
  }
  const feats = checkFeats(state);
  state.result = { result, coins, feats, score: { ...s } };
  state.coinsEarned = coins + feats.reduce((sum, f) => sum + f.coins, 0);
  state.phase = 'fulltime';
  return state.result;
}

export function featById(id) {
  return FEATS.find((f) => f.id === id);
}

export function featsEarned(career) {
  return FEATS.filter((f) => career.feats[f.id]);
}
