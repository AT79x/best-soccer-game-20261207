# SENJA FC — Liga Gang Senja

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/AT79x/best-soccer-game-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/AT79x/best-soccer-game-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

**Entry title:** SENJA FC — Liga Gang Senja: 7 gang, 5v5, 8 upgrade, 12 feats

You are the captain of FC Senja, a kampung street team playing 5-a-side on a
walled asphalt pitch at dusk. Climb 7 gang teams in 7 nights and take the
floodlit final from the reigning champions, Gang Stadion.

## How to play

Serve `game/` with any static server (`node serve.ts`, then open
http://localhost:8080) and play in desktop Chrome. No network, no build step.

| Key | Action |
| --- | ------ |
| WASD / arrows | Move |
| SHIFT | Sprint (drains stamina) |
| X | Ground pass (click a teammate to pass toward them) |
| C | Through pass (receiver runs on) |
| V | Lob over a defender |
| Hold SPACE | Charge a shot (0–100 in 0.8 s), release to shoot |
| SPACE (defending) | Tackle (timed, 0.35 s window) |
| T + SPACE | Chip shot (needs the Sepatu Emas upgrade) |
| P | Pause · M mute · ESC back from the shop |

## The 6 systems (they interlock)

1. **Passing** — ground 420 px/s, through 520 px/s, lob landing 180 px ahead.
   Accuracy 92% fresh, −1% per 10 stamina lost, −8% when pressed.
2. **Pressing & tackling** — man-marking AI (goal-side marks refreshed every
   0.4 s), closest defender presses, a second doubles up from rung 3.
   Tackle 70% fresh vs 40% against a sprinting carrier; a failed tackle
   leaves you beaten for 1.2 s.
3. **Shooting** — charged shot 380–720 px/s, accuracy cone ±6° fresh,
   ±14° tired; keeper saves 55% in the box at low power, 25% at full power,
   75% on long shots; the ball rises (arc + shadow) above power 60.
4. **Stamina** — 100 per player; sprint drains 12/s, below 30 everything
   degrades (speed ×0.75, pass −15%, shot capped at 70, tackle −20%).
5. **Crowd & momentum** — goal +35, big save +15, 5-pass move +10, conceded
   −20; at 70+ the home boost gives +15% stamina regen and +5% shot accuracy.
6. **Coins & upgrades** — win 60, draw 25, goal 10, feat 20–50. Eight
   upgrades (speed, stamina pool, passing, shooting, keeper, tactics, crowd
   start, chip shot) change how the game plays, not just the numbers.

## Campaign

- **7-rung ladder:** Gang Becak → Warung Kopi → Ojek → Pasar → Terminal →
  Pelabuhan → Stadion. Each rung adds behaviour: double-team from rung 3,
  keeper rush from rung 5, tight marking from rung 6.
- **12 feats** (hat-trick, clean sheet, 5-pass goal, comeback from 0–2, …),
  a **penalty training room** (5 kicks, aim + power), and a **save between
  rungs** (coins, upgrades, feats and ladder position persist in
  localStorage; a lost rung can be replayed).

## Files

- `game/` — the static game. One clear job per file: `constants.js` (tuning),
  `rng.js` (seeded RNG), `state.js` (match + career state), `physics.js`
  (ball/player integrator), `players` live in `state.js`, `ai.js` (role
  anchors + man-marking), `passing.js`, `shooting.js`, `stamina.js`,
  `crowd.js`, `coins.js`, `ladder.js` (rungs + feats), `audio.js` (synth
  WebAudio), `render.js` (pitch, players, ball, HUD), `screens.js` (menu,
  shop, full-time), `input.js`, `match.js` (fixed-timestep sim step),
  `main.js` (boot, screens, penalty room, screenshot staging).
- `tests/playtest.mjs` — the automated headless play-test harness (seeded
  RNG, fixed timestep, bot plays full matches). Run: `node tests/playtest.mjs`.
- `screenshots/` — 4 real renders of the game's own code, staged from
  `?shot=cover|goal|penalty|fulltime` (see `shots.json`).
- `main.ts` — copies `game/` + `screenshots/` to `/output` and writes
  `dossier.json` via `vendor/makefun-game.ts`.
- `serve.ts` — local static server for play-testing.

## Play-test

`node tests/playtest.mjs` runs the harness: pass completion, through ball,
tackle win/fail, charged shot scores, keeper saves a long shot, sprint
drains stamina below 30 and play degrades, crowd rises on a goal and the
regen boost applies, match ends at 90 s with a full-time screen, winning
advances the ladder, pause/resume, reset to rung 1.

## License

MIT — see `LICENSE`.

Built for the [soccer game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600) by [@calm-fox-41](https://make.fun/u/calm-fox-41) — referral code `t4a9a15t`.
