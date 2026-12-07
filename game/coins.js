// SENJA FC — coins & upgrades (system 6). One job: earn coins from matches and
// feats, and buy the 8 upgrades that change how the other systems play.
import { COINS, UPGRADES } from './constants.js';

export function upgradeOwned(career, id) {
  return !!career.upgrades[id];
}

export function upgradeCost(id) {
  const u = UPGRADES.find((x) => x.id === id);
  return u ? u.cost : 0;
}

export function buyUpgrade(career, id) {
  const u = UPGRADES.find((x) => x.id === id);
  if (!u) return { ok: false, reason: 'upgrade tidak dikenal' };
  if (career.upgrades[id]) return { ok: false, reason: 'sudah dibeli' };
  if (career.coins < u.cost) return { ok: false, reason: 'koin tidak cukup' };
  career.coins -= u.cost;
  career.upgrades[id] = true;
  return { ok: true, upgrade: u };
}

// Coins from a finished match: win 60 / draw 25, +10 per goal scored.
export function matchCoins(result, goalsFor) {
  let coins = 0;
  if (result === 'win') coins += COINS.win;
  else if (result === 'draw') coins += COINS.draw;
  coins += goalsFor * COINS.goal;
  return coins;
}

export function awardFeatCoins(career, feat) {
  career.coins += feat.coins;
  return feat.coins;
}
