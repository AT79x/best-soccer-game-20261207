// SENJA FC — menu, full-time and penalty-room screens. One job: draw the
// non-match screens and expose their clickable buttons.
import { FEATS, H, PAL, RUNGS, UPGRADES, W } from './constants.js';

export function drawMenu(ctx, career, mouse) {
  ctx.fillStyle = '#1b1f4b';
  ctx.fillRect(0, 0, W, H);
  // Floodlight glow.
  const glow = ctx.createRadialGradient(W / 2, 90, 10, W / 2, 90, 480);
  glow.addColorStop(0, 'rgba(255,176,46,0.30)');
  glow.addColorStop(1, 'rgba(255,176,46,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = PAL.amber;
  ctx.font = 'bold 78px system-ui, sans-serif';
  ctx.fillText('SENJA FC', W / 2, 130);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('LIGA GANG SENJA', W / 2, 172);
  ctx.fillStyle = '#cfd3f2';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('5 lawan 5 di lapangan aspal saat senja — kalahkan 7 gang, rebut final.', W / 2, 206);
  ctx.fillText('Kapten FC Senja, 7 malam, 1 trofi.', W / 2, 234);

  // Ladder.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('TANGGA GANG', 90, 290);
  RUNGS.forEach((r, i) => {
    const y = 318 + i * 34;
    const done = i < career.rung - 1;
    const now = i === career.rung - 1;
    ctx.fillStyle = now ? PAL.amber : done ? PAL.green : '#4a4f7d';
    ctx.beginPath();
    ctx.arc(104, y - 6, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = done ? '#9aa0c8' : now ? '#ffffff' : '#cfd3f2';
    ctx.font = `${now ? 'bold ' : ''}18px system-ui, sans-serif`;
    ctx.fillText(`${i + 1}. ${r.name}  ${'★'.repeat(r.stars)}${done ? '  ✓' : now ? '  ← GANG BERIKUTNYA' : ''}`, 124, y);
  });

  // Buttons.
  const buttons = [];
  const bx = W / 2 + 40;
  buttons.push(drawButton(ctx, bx, 300, 300, 56, '▶  MAIN LAGA', PAL.amber, '#3a2500', mouse, 'play'));
  buttons.push(drawButton(ctx, bx, 372, 300, 56, '⚽  LATIHAN PENALTI', '#1fb6a6', '#04241f', mouse, 'penalty'));
  buttons.push(drawButton(ctx, bx, 444, 300, 56, '🛒  TOKO UPGRADE', '#ffffff', '#1b1f4b', mouse, 'shop'));
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd97a';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(`◉ ${career.coins} koin`, bx, 540);
  ctx.fillStyle = '#cfd3f2';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(`Feats: ${FEATS.filter((f) => career.feats[f.id]).length}/12   ·   Menang: ${career.wins}   ·   Kalah: ${career.losses}`, bx, 566);
  ctx.fillText('WASD gerak · SHIFT sprint · X umpan · C terobosan · V lob · tahan SPASI tembak', 90, 660);
  ctx.fillText('Klik rekan untuk mengumpan ke arahnya · P jeda · M suara', 90, 686);
  return buttons;
}

export function drawShop(ctx, career, mouse) {
  ctx.fillStyle = 'rgba(10,12,32,0.94)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = PAL.amber;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText('TOKO UPGRADE', W / 2, 80);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`Koin: ◉ ${career.coins}`, W / 2, 116);
  const buttons = [];
  UPGRADES.forEach((u, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 140 + col * 520;
    const y = 150 + row * 108;
    const owned = !!career.upgrades[u.id];
    const afford = career.coins >= u.cost;
    ctx.fillStyle = owned ? 'rgba(74,222,128,0.16)' : 'rgba(255,255,255,0.07)';
    ctx.fillRect(x, y, 500, 92);
    ctx.strokeStyle = owned ? PAL.green : afford ? PAL.amber : '#4a4f7d';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, 500, 92);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(u.name, x + 18, y + 32);
    ctx.fillStyle = '#cfd3f2';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(u.desc, x + 18, y + 58);
    ctx.textAlign = 'right';
    ctx.fillStyle = owned ? PAL.green : afford ? '#ffd97a' : '#8a8fb8';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(owned ? 'DIBELI ✓' : `◉ ${u.cost}`, x + 482, y + 40);
    if (!owned) buttons.push({ id: u.id, x, y, w: 500, h: 92 });
  });
  buttons.push(drawButton(ctx, W / 2 - 110, 620, 220, 48, '← KEMBALI', '#ffffff', '#1b1f4b', mouse, 'back'));
  return buttons;
}

export function drawFullTime(ctx, state, career, mouse) {
  const r = state.result;
  ctx.fillStyle = 'rgba(10,12,32,0.94)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  const win = r.result === 'win';
  const draw = r.result === 'draw';
  ctx.fillStyle = win ? PAL.green : draw ? PAL.amber : PAL.red;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(win ? 'MENANG!' : draw ? 'SERI' : 'KALAH', W / 2, 120);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(`SENJA ${r.score.home}–${r.score.away} ${state.rung.name.toUpperCase()}`, W / 2, 180);
  ctx.fillStyle = PAL.amber;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(win ? `GANG ${state.rungIndex + 1}/7 DILEWATI` : draw ? 'GANG BISA DIULANG' : 'COBA LAGI — GANG MENANTI', W / 2, 222);
  ctx.fillStyle = '#ffd97a';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`Koin laga: ◉ ${r.coins}   ·   Total koin: ◉ ${career.coins}`, W / 2, 272);
  // Feats earned.
  let y = 320;
  if (r.feats.length > 0) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('FEATS BARU:', W / 2, y);
    y += 30;
    for (const f of r.feats) {
      ctx.fillStyle = PAL.amber;
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(`★ ${f.name}  (+◉ ${f.coins})`, W / 2, y);
      y += 28;
    }
  }
  // Ladder strip.
  y = Math.max(y + 16, 420);
  ctx.fillStyle = '#cfd3f2';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('TANGGA GANG', W / 2, y);
  y += 26;
  RUNGS.forEach((rg, i) => {
    const done = i < career.rung - 1 || (win && i === state.rungIndex);
    ctx.fillStyle = done ? PAL.green : i === career.rung - 1 ? PAL.amber : '#4a4f7d';
    ctx.beginPath();
    ctx.arc(W / 2 - 210 + i * 70, y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(String(i + 1), W / 2 - 210 + i * 70, y + 4);
  });
  const buttons = [];
  buttons.push(drawButton(ctx, W / 2 - 320, y + 40, 300, 54, win ? '▶  GANG BERIKUTNYA' : '↻  ULANG GANG', PAL.amber, '#3a2500', mouse, 'next'));
  buttons.push(drawButton(ctx, W / 2 + 20, y + 40, 300, 54, '🏠  MENU UTAMA', '#ffffff', '#1b1f4b', mouse, 'menu'));
  return buttons;
}

export function drawButton(ctx, x, y, w, h, label, bg, fg, mouse, id) {
  const hover = mouse && mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  if (hover) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
  }
  ctx.fillStyle = fg;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  return { id, x, y, w, h };
}

export function buttonHit(buttons, mouse) {
  if (!mouse || !mouse.clicked) return null;
  for (const b of buttons) {
    if (mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h) return b.id;
  }
  return null;
}
