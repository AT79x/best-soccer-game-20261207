// SENJA FC — render. One job: draw everything on the canvas. Readability first:
// big scoreboard, oversized white ball with trail + shadow, clear amber vs teal
// kits, stamina bars and crowd meter that read at 256 px.
import { CENTER, GOAL, H, PAL, PITCH, W } from './constants.js';
import { clamp } from './rng.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawBackground(ctx, state) {
  // Dusk sky.
  const sky = ctx.createLinearGradient(0, 0, 0, PITCH.y);
  sky.addColorStop(0, PAL.skyTop);
  sky.addColorStop(1, PAL.skyBot);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, PITCH.y);
  // Floodlight glow behind the pitch.
  const glow = ctx.createRadialGradient(W / 2, 60, 10, W / 2, 60, 420);
  glow.addColorStop(0, 'rgba(255,176,46,0.34)');
  glow.addColorStop(1, 'rgba(255,176,46,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, PITCH.y + 60);
  // Floodlight towers.
  ctx.fillStyle = '#23264a';
  for (const fx of [90, W - 90]) {
    ctx.fillRect(fx - 4, 18, 8, 78);
    ctx.fillStyle = '#ffd97a';
    ctx.fillRect(fx - 26, 8, 52, 14);
    ctx.fillStyle = '#23264a';
  }
  // Crowd silhouettes ringing the pitch (they wave on goals).
  drawCrowd(ctx, state);
  // Ground below the pitch.
  ctx.fillStyle = '#262a4d';
  ctx.fillRect(0, PITCH.y + PITCH.h, W, H - PITCH.y - PITCH.h);
}

function drawCrowd(ctx, state) {
  const wave = state && state.crowdWave ? state.crowdWave : 0;
  const t = state && state.crowdTime ? state.crowdTime : 0;
  ctx.fillStyle = '#1c1f42';
  ctx.fillRect(0, PITCH.y - 34, W, 34);
  ctx.fillRect(0, PITCH.y + PITCH.h, W, 26);
  for (let x = 8; x < W; x += 14) {
    const jump = wave > 0 ? Math.abs(Math.sin(x * 0.05 + t * 9)) * 12 * wave : 0;
    const h = 12 + ((x * 7) % 9);
    ctx.fillStyle = (x / 14) % 5 === 0 ? '#ffb02e' : '#3a3f7a';
    ctx.beginPath();
    ctx.arc(x, PITCH.y - 20 - jump, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x - 4, PITCH.y - 16 - jump, 8, h);
  }
  for (let x = 8; x < W; x += 18) {
    const jump = wave > 0 ? Math.abs(Math.sin(x * 0.04 + t * 9 + 2)) * 10 * wave : 0;
    ctx.fillStyle = (x / 18) % 4 === 0 ? '#ffb02e' : '#2e3260';
    ctx.beginPath();
    ctx.arc(x, PITCH.y + PITCH.h + 12 - jump, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x - 3, PITCH.y + PITCH.h + 14 - jump, 6, 10);
  }
}

export function drawPitch(ctx) {
  // Asphalt with a subtle two-tone mow pattern.
  ctx.fillStyle = PAL.asphalt;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.fillStyle = PAL.asphaltDark;
  for (let i = 0; i < 8; i += 2) {
    ctx.fillRect(PITCH.x + (i * PITCH.w) / 8, PITCH.y, PITCH.w / 8, PITCH.h);
  }
  ctx.strokeStyle = PAL.chalk;
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line + centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(CENTER.x, PITCH.y);
  ctx.lineTo(CENTER.x, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CENTER.x, CENTER.y, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PAL.chalk;
  ctx.beginPath();
  ctx.arc(CENTER.x, CENTER.y, 4, 0, Math.PI * 2);
  ctx.fill();
  // Boxes + penalty spots.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w - 190;
    ctx.strokeRect(x0, CENTER.y - 150, 190, 300);
    const x1 = side === 0 ? PITCH.x : PITCH.x + PITCH.w - 90;
    ctx.strokeRect(x1, CENTER.y - 84, 90, 168);
    const px = side === 0 ? PITCH.x + 130 : PITCH.x + PITCH.w - 130;
    ctx.beginPath();
    ctx.arc(px, CENTER.y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    const cx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const cyTop = PITCH.y;
    const cyBot = PITCH.y + PITCH.h;
    ctx.beginPath();
    ctx.arc(cx, cyTop, 16, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cyBot, 16, side === 0 ? -Math.PI / 2 : Math.PI, side === 0 ? 0 : Math.PI * 1.5);
    ctx.stroke();
  }
}

export function drawGoals(ctx, state) {
  for (const side of ['left', 'right']) {
    const gx = side === 'left' ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 'left' ? -1 : 1;
    const ripple = state && state.netSide === side ? state.netRipple : 0;
    // Net.
    ctx.fillStyle = 'rgba(244,241,228,0.16)';
    ctx.fillRect(gx + (dir < 0 ? -GOAL.depth : 0), CENTER.y - GOAL.half, GOAL.depth, GOAL.half * 2);
    ctx.strokeStyle = 'rgba(244,241,228,0.55)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = CENTER.y - GOAL.half + (i * GOAL.half * 2) / 4;
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx + dir * (GOAL.depth + ripple * 14), y);
      ctx.stroke();
    }
    for (let i = 0; i <= 3; i++) {
      const x = gx + dir * ((i * GOAL.depth) / 3 + ripple * 6);
      ctx.beginPath();
      ctx.moveTo(x, CENTER.y - GOAL.half);
      ctx.lineTo(x, CENTER.y + GOAL.half);
      ctx.stroke();
    }
    // Posts (thick, white, readable).
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(gx - 4, CENTER.y - GOAL.half - 6, 8, 12);
    ctx.fillRect(gx - 4, CENTER.y + GOAL.half - 6, 8, 12);
    ctx.fillRect(gx - 4, CENTER.y - GOAL.half - 6, 8, GOAL.half * 2 + 12);
    ctx.fillStyle = '#e8e4d2';
    ctx.fillRect(gx - 4, CENTER.y - GOAL.half - 6, 8, 4);
  }
}

function kitColor(teamKey) {
  return teamKey === 'home' ? PAL.amber : PAL.teal;
}

function kitDark(teamKey) {
  return teamKey === 'home' ? PAL.amberDark : PAL.tealDark;
}

export function drawPlayers(ctx, state) {
  const sorted = [...state.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) {
    const controlled = p.id === state.controlledId;
    const tired = p.stamina < 30;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 13, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled-player ring + arrow (predictable switching).
    if (controlled) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 21, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 30);
      ctx.lineTo(p.x - 7, p.y - 40);
      ctx.lineTo(p.x + 7, p.y - 40);
      ctx.closePath();
      ctx.fill();
    }
    // Body: big clear circle, kit colour, dark ring.
    ctx.fillStyle = kitColor(p.team);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = kitDark(p.team);
    ctx.lineWidth = 3;
    ctx.stroke();
    // Facing tick.
    const fx = Math.cos(Math.atan2(p.vy, p.vx) || 0);
    const fy = Math.sin(Math.atan2(p.vy, p.vx) || 0);
    if (p.moving) {
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + fx * 12, p.y + fy * 12);
      ctx.stroke();
    }
    // Number.
    ctx.fillStyle = p.team === 'home' ? '#3a2500' : '#04241f';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.idx + 1), p.x, p.y + 0.5);
    // Beaten marker.
    if (p.beaten > 0) {
      ctx.fillStyle = '#ff5a5a';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText('✕', p.x, p.y - 26);
    }
    // Stamina bar above the controlled player and any tired player.
    if (controlled || tired) {
      const w = 34;
      const frac = clamp(p.stamina / 100, 0, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - w / 2, p.y - 26, w, 6);
      ctx.fillStyle = frac < 0.3 ? PAL.red : frac < 0.6 ? PAL.amber : PAL.green;
      ctx.fillRect(p.x - w / 2, p.y - 26, w * frac, 6);
    }
    // Shot charge ring while charging.
    if (p.shotCharge > 0) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 24, -Math.PI / 2, -Math.PI / 2 + (p.shotCharge / 100) * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText(Math.round(p.shotCharge), p.x, p.y - 34);
    }
  }
}

export function drawBall(ctx, state) {
  const b = state.ball;
  // Trail: the pass that travels, readable at speed.
  for (let i = 0; i < b.trail.length; i++) {
    const t = b.trail[i];
    const f = i / b.trail.length;
    ctx.fillStyle = `rgba(255,255,255,${(f * 0.45).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y - (t.z || 0) * 0.5, 3 + f * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Shadow (offset by height: the shot that rises).
  const shScale = 1 - clamp(b.z / 260, 0, 0.6);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 10, 10 * shScale, 4 * shScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // Ball: oversized white with black patches, amber rim so it never vanishes.
  const by = b.y - b.z * 0.55;
  ctx.fillStyle = PAL.ball;
  ctx.beginPath();
  ctx.arc(b.x, by, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PAL.amber;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#22223a';
  ctx.beginPath();
  ctx.arc(b.x - 3, by - 2, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(b.x + 4, by + 3, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

export function drawConfetti(ctx, state) {
  for (const c of state.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
}

export function drawHud(ctx, state, career) {
  // Top bar.
  ctx.fillStyle = PAL.hudBg;
  roundRect(ctx, 8, 8, W - 16, 76, 12);
  ctx.fill();
  ctx.strokeStyle = PAL.hudLine;
  ctx.lineWidth = 2;
  roundRect(ctx, 8, 8, W - 16, 76, 12);
  ctx.stroke();

  // Title + ladder strip (left).
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PAL.amber;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('SENJA FC', 26, 36);
  ctx.fillStyle = '#cfd3f2';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(`GANG ${state.rungIndex + 1}/7 — ${state.rung.name.toUpperCase()}`, 26, 60);
  // Ladder pips.
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = i < state.rungIndex ? PAL.green : i === state.rungIndex ? PAL.amber : '#4a4f7d';
    ctx.beginPath();
    ctx.arc(30 + i * 20, 72, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scoreboard (centre): big, tabular, readable at thumbnail size.
  const cx = W / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  const rungShort = state.rung.name.replace('Gang ', 'G.');
  ctx.fillText(`SENJA ${state.score.home}–${state.score.away} ${rungShort}`, cx, 44);
  ctx.fillStyle = PAL.amber;
  ctx.font = 'bold 20px system-ui, sans-serif';
  const minute = Math.min(90, Math.floor(state.time));
  ctx.fillText(`${minute}'`, cx, 70);

  // Coins + crowd (right).
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd97a';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`◉ ${career.coins + state.coinsEarned}`, W - 26, 36);
  ctx.fillStyle = '#cfd3f2';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('KOIN', W - 26, 56);
  // Crowd meter.
  const cw = 150;
  const cx0 = W - 26 - cw;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, cx0, 64, cw, 10, 5);
  ctx.fill();
  const frac = clamp(state.crowd / 100, 0, 1);
  ctx.fillStyle = state.crowd >= 70 ? PAL.amber : PAL.crowdLow;
  roundRect(ctx, cx0, 64, cw * frac, 10, 5);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`CROWD ${Math.round(state.crowd)}${state.crowd >= 70 ? '  ★ BOOST' : ''}`, cx0, 62);

  // Pass chain + stamina strip (bottom left).
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(12,14,38,0.82)';
  roundRect(ctx, 8, H - 56, 330, 48, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  const controlled = state.players.find((p) => p.id === state.controlledId);
  ctx.fillText(`STAMINA ${controlled ? Math.round(controlled.stamina) : '—'}`, 22, H - 36);
  if (controlled) {
    const sw = 150;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(150, H - 48, sw, 10);
    ctx.fillStyle = controlled.stamina < 30 ? PAL.red : PAL.green;
    ctx.fillRect(150, H - 48, sw * clamp(controlled.stamina / 100, 0, 1), 10);
  }
  ctx.fillStyle = PAL.amber;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(state.passChain >= 2 ? `UMPAN BERUNTUN ×${state.passChain}` : 'UMPAN ×0', 22, H - 16);

  // Controls hint (bottom right).
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(207,211,242,0.9)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('WASD gerak · SHIFT sprint · X umpan · C terobosan · V lob · tahan SPASI tembak · P jeda', W - 16, H - 16);

  // Event feed (left, under the top bar) with a dark pill so the crowd
  // strip behind it never clips or muddies the text.
  const feed = state.events.slice(-3);
  if (feed.length > 0) {
    ctx.fillStyle = 'rgba(12,14,38,0.72)';
    roundRect(ctx, 12, 100, 520, 18 + feed.length * 20, 8);
    ctx.fill();
  }
  ctx.textAlign = 'left';
  ctx.font = 'bold 14px system-ui, sans-serif';
  feed.forEach((e, i) => {
    ctx.fillStyle = `rgba(255,255,255,${0.95 - i * 0.25})`;
    ctx.fillText(e.text, 22, 126 + i * 20);
  });

  // Goal banner.
  if (state.banner && state.banner.timer > 0) {
    const a = clamp(state.banner.timer, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(12,14,38,0.85)';
    roundRect(ctx, W / 2 - 260, 240, 520, 110, 16);
    ctx.fill();
    ctx.strokeStyle = PAL.amber;
    ctx.lineWidth = 3;
    roundRect(ctx, W / 2 - 260, 240, 520, 110, 16);
    ctx.stroke();
    ctx.fillStyle = PAL.amber;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(state.banner.text, W / 2, 310);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(state.banner.sub || '', W / 2, 338);
    ctx.restore();
  }
  // Feat toast.
  if (state.toast && state.toast.timer > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(state.toast.timer, 0, 1);
    ctx.fillStyle = 'rgba(255,176,46,0.95)';
    roundRect(ctx, W / 2 - 190, 96, 380, 34, 17);
    ctx.fill();
    ctx.fillStyle = '#3a2500';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.toast.text, W / 2, 119);
    ctx.restore();
  }
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(10,12,32,0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText('JEDA', W / 2, H / 2 - 10);
  ctx.fillStyle = PAL.amber;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Tekan P untuk lanjut', W / 2, H / 2 + 30);
}
