import {
  FORMATION_ORDER,
  FORMATIONS,
  MATCH_RULES,
  PITCH_RECT,
  STAMINA_RULES,
  TEAM_DEFS,
  TEAM_IDS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  clamp,
} from './constants.js';
import { computePossessionSplit, getSimulatedClock } from './match.js';

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function createHudState() {
  return {
    buttons: [],
    hoverId: null,
  };
}

export function hitTestHudButton(hudState, x, y) {
  for (let i = hudState.buttons.length - 1; i >= 0; i--) {
    const b = hudState.buttons[i];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      return b;
    }
  }
  return null;
}

export function renderHud(ctx, match, hudState, isMuted, timeSec) {
  hudState.buttons = [];
  renderScoreboardAndClock(ctx, match, hudState, isMuted);
  renderBottomTelemetryBar(ctx, match);

  if (match.flashMessage && match.phase !== 'title' && match.phase !== 'fulltime') {
    renderSetPieceToast(ctx, match.flashMessage);
  }
  if (match.phase === 'goal' && match.goalBanner) {
    renderGoalBanner(ctx, match.goalBanner, timeSec);
  }
  if (match.phase === 'title') {
    renderTitleOverlay(ctx, match, hudState);
  } else if (match.phase === 'paused') {
    renderPauseOverlay(ctx, hudState);
  } else if (match.phase === 'fulltime') {
    renderFullTimeSummary(ctx, match, hudState);
  }
}

export function renderScoreboardAndClock(ctx, match, hudState, isMuted) {
  const clock = getSimulatedClock(match);
  const w = 448;
  const h = 50;
  const x = (WORLD_WIDTH - w) * 0.5;
  const y = 10;

  ctx.save();

  // Main broadcast scoreboard bar
  ctx.fillStyle = 'rgba(9, 17, 32, 0.94)';
  drawRoundedRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Left Solaris color accent strip
  ctx.fillStyle = TEAM_DEFS.solaris.primary;
  drawRoundedRect(ctx, x + 5, y + 6, 6, h - 12, 3);
  ctx.fill();

  // Right Verdant color accent strip
  ctx.fillStyle = TEAM_DEFS.verdant.primary;
  drawRoundedRect(ctx, x + w - 11, y + 6, 6, h - 12, 3);
  ctx.fill();

  // Center clock plate
  const cw = 114;
  const cx = x + (w - cw) * 0.5;
  ctx.fillStyle = '#152540';
  drawRoundedRect(ctx, cx, y + 4, cw, h - 8, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 190, 46, 0.42)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Team names & bold broadcast scores
  ctx.textBaseline = 'middle';
  ctx.font = '900 15px system-ui, "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff5d1';
  ctx.fillText('SOLARIS', x + 20, y + 19);
  ctx.font = '700 10px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = '#ffbe2e';
  ctx.fillText('SOL · HOME', x + 20, y + 36);

  ctx.font = '900 15px system-ui, "Segoe UI", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#defaff';
  ctx.fillText('VERDANT', x + w - 20, y + 19);
  ctx.font = '700 10px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = '#23dcff';
  ctx.fillText('AWAY · VER', x + w - 20, y + 36);

  // Big clear score digits
  ctx.font = '900 28px system-ui, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffbe2e';
  ctx.fillText(String(match.score.solaris), cx - 26, y + 27);
  ctx.fillStyle = '#23dcff';
  ctx.fillText(String(match.score.verdant), cx + cw + 26, y + 27);

  // Match clock & half badge
  ctx.font = '900 19px ui-monospace, "Cascadia Mono", Consolas, monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(clock.label, WORLD_WIDTH * 0.5, y + 20);
  ctx.font = '800 9.5px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = match.phase === 'fulltime' ? '#ffbe2e' : '#8fb7e8';
  ctx.fillText(clock.half, WORLD_WIDTH * 0.5, y + 37);

  // Top-left compact formation badge
  const form = FORMATIONS[match.formationId] ?? FORMATIONS.diamond;
  ctx.fillStyle = 'rgba(9, 17, 32, 0.86)';
  drawRoundedRect(ctx, 18, 14, 152, 34, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 190, 46, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = '800 9px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = '#9db5d1';
  ctx.fillText('TACTIC [1-3]', 28, 25);
  ctx.font = '900 11.5px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = '#ffdf7a';
  ctx.fillText(form.label, 28, 39);

  // Top-right compact interactive buttons: Sound + Pause
  drawMiniTopButton(ctx, hudState, 'toggle-mute', WORLD_WIDTH - 178, 14, 76, 34, isMuted ? 'MUTED' : 'AUDIO');
  if (match.phase === 'playing' || match.phase === 'paused') {
    drawMiniTopButton(
      ctx,
      hudState,
      'toggle-pause',
      WORLD_WIDTH - 94,
      14,
      76,
      34,
      match.phase === 'paused' ? 'RESUME' : 'PAUSE',
    );
  }

  ctx.restore();
}

function drawMiniTopButton(ctx, hudState, id, x, y, w, h, label) {
  const hovered = hudState.hoverId === id;
  hudState.buttons.push({ id, x, y, w, h });
  ctx.fillStyle = hovered ? 'rgba(30, 52, 84, 0.95)' : 'rgba(9, 17, 32, 0.86)';
  drawRoundedRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = hovered ? '#ffbe2e' : 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 11px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = '#eef5ff';
  ctx.fillText(label, x + w * 0.5, y + h * 0.52);
}

function renderBottomTelemetryBar(ctx, match) {
  const barY = 746;
  const barH = 44;
  ctx.save();

  // Left card: Active player stamina & shot power charge meter
  const active = match.players.find((p) => p.id === match.activePlayerId);
  ctx.fillStyle = 'rgba(9, 17, 32, 0.9)';
  drawRoundedRect(ctx, 18, barY, 344, barH, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  if (active) {
    ctx.fillStyle = '#ffbe2e';
    drawRoundedRect(ctx, 27, barY + 8, 28, 28, 6);
    ctx.fill();
    ctx.font = '900 15px system-ui, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0d172a';
    ctx.fillText(String(active.number), 41, barY + 23);

    ctx.textAlign = 'left';
    ctx.font = '900 11.5px system-ui, "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${active.name} · ${active.role}`, 64, barY + 15);

    // Stamina meter bar
    const stamFrac = clamp(active.stamina / STAMINA_RULES.max, 0, 1);
    ctx.font = '700 9px system-ui, "Segoe UI", sans-serif';
    ctx.fillStyle = '#9bb2ce';
    ctx.fillText('STAMINA', 64, barY + 32);
    ctx.fillStyle = '#1b2c47';
    drawRoundedRect(ctx, 114, barY + 27, 96, 8, 4);
    ctx.fill();
    ctx.fillStyle = stamFrac < 0.25 ? '#ef4444' : active.sprinting ? '#fbbf24' : '#34d399';
    drawRoundedRect(ctx, 114, barY + 27, 96 * stamFrac, 8, 4);
    ctx.fill();

    // Shot Power & Loft Charge gauge (shows live charge or fading peak strike telemetry)
    const displayCharge = match.isChargingShot
      ? match.shotCharge
      : match.shotPowerEcho > 0.02
        ? match.shotPowerEcho
        : 0;
    renderShotChargeMeter(
      ctx,
      224,
      barY + 9,
      126,
      26,
      displayCharge,
      match.isChargingShot || match.shotPowerEcho > 0.02,
    );
  }

  // Center card: Live Tactical Radar
  renderTacticalRadar(ctx, match, (WORLD_WIDTH - 156) * 0.5, barY - 2, 156, 48);

  // Right card: Crisp desktop control strip
  ctx.fillStyle = 'rgba(9, 17, 32, 0.9)';
  drawRoundedRect(ctx, WORLD_WIDTH - 456, barY, 438, barH, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  const hints = [
    ['WASD', 'Move'],
    ['LMB / J', 'Pass'],
    ['RMB / K', 'Loft Shot'],
    ['SHIFT', 'Sprint'],
    ['SPACE', 'Press'],
  ];
  let hx = WORLD_WIDTH - 444;
  ctx.textBaseline = 'middle';
  for (const [key, desc] of hints) {
    ctx.font = '800 9.5px system-ui, "Segoe UI", sans-serif';
    const kw = ctx.measureText(key).width + 10;
    ctx.fillStyle = '#1c3152';
    drawRoundedRect(ctx, hx, barY + 12, kw, 20, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 190, 46, 0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe182';
    ctx.fillText(key, hx + kw * 0.5, barY + 22.5);

    hx += kw + 5;
    ctx.textAlign = 'left';
    ctx.font = '700 10px system-ui, "Segoe UI", sans-serif';
    ctx.fillStyle = '#d4e2f4';
    ctx.fillText(desc, hx, barY + 22.5);
    hx += ctx.measureText(desc).width + 11;
  }

  ctx.restore();
}

export function renderShotChargeMeter(ctx, x, y, w, h, charge, isCharging) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '800 9px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = isCharging ? '#ffbe2e' : '#9bb2ce';
  ctx.fillText(isCharging ? 'SHOT LOFT & CURL' : 'SHOT POWER', x, y + 6);

  const trackY = y + 15;
  ctx.fillStyle = '#1b2c47';
  drawRoundedRect(ctx, x, trackY, w, 9, 4.5);
  ctx.fill();

  const fillW = w * clamp(charge, 0, 1);
  if (fillW > 1) {
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#38bdf8');
    grad.addColorStop(0.55, '#facc15');
    grad.addColorStop(1, '#f97316');
    ctx.fillStyle = grad;
    drawRoundedRect(ctx, x, trackY, fillW, 9, 4.5);
    ctx.fill();
  }

  // Optimal sweet-spot tick mark at 72%
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillRect(x + w * 0.72, trackY - 1, 1.8, 11);
  ctx.restore();
}

export function renderTacticalRadar(ctx, match, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(9, 17, 32, 0.92)';
  drawRoundedRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const pad = 6;
  const rx = x + pad;
  const ry = y + pad;
  const rw = w - pad * 2;
  const rh = h - pad * 2;

  ctx.fillStyle = '#185e33';
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 0.9;
  ctx.strokeRect(rx, ry, rw, rh);
  ctx.beginPath();
  ctx.moveTo(rx + rw * 0.5, ry);
  ctx.lineTo(rx + rw * 0.5, ry + rh);
  ctx.stroke();

  const toRadarX = (px) => rx + clamp((px - PITCH_RECT.left) / PITCH_RECT.width, 0, 1) * rw;
  const toRadarY = (py) => ry + clamp((py - PITCH_RECT.top) / PITCH_RECT.height, 0, 1) * rh;

  for (const p of match.players) {
    ctx.fillStyle = p.teamId === TEAM_IDS.SOLARIS ? '#ffbe2e' : '#23dcff';
    ctx.beginPath();
    ctx.arc(toRadarX(p.x), toRadarY(p.y), p.id === match.activePlayerId ? 3.5 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(toRadarX(match.ball.x), toRadarY(match.ball.y), 2.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function renderSetPieceToast(ctx, flash) {
  const w = 216;
  const h = 30;
  const x = (WORLD_WIDTH - w) * 0.5;
  const y = 72;
  const accent = flash.teamId === TEAM_IDS.SOLARIS ? '#ffbe2e' : '#23dcff';

  ctx.save();
  ctx.fillStyle = 'rgba(9, 17, 32, 0.88)';
  drawRoundedRect(ctx, x, y, w, h, 15);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.font = '900 12px system-ui, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(flash.text, WORLD_WIDTH * 0.5, y + h * 0.53);
  ctx.restore();
}

export function renderGoalBanner(ctx, banner, timeSec) {
  const isSolaris = banner.teamId === TEAM_IDS.SOLARIS;
  const accent = isSolaris ? '#ffbe2e' : '#23dcff';
  const w = 548;
  const h = 84;
  const x = (WORLD_WIDTH - w) * 0.5;
  const y = 594;
  const pulse = 1 + Math.sin(timeSec * 14) * 0.014;

  ctx.save();
  ctx.translate(WORLD_WIDTH * 0.5, y + h * 0.5);
  ctx.scale(pulse, pulse);
  ctx.translate(-WORLD_WIDTH * 0.5, -(y + h * 0.5));

  // Dramatic broadcast card
  ctx.fillStyle = 'rgba(8, 16, 30, 0.94)';
  drawRoundedRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Left vibrant GOAL! crest pill
  ctx.fillStyle = accent;
  drawRoundedRect(ctx, x + 10, y + 10, 148, h - 20, 10);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 34px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = '#09111e';
  ctx.fillText('GOAL!', x + 84, y + h * 0.52);

  // Team & Scorer metadata
  ctx.textAlign = 'left';
  ctx.font = '900 22px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(banner.teamName, x + 178, y + 31);

  ctx.font = '800 14px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = accent;
  ctx.fillText(
    `${banner.minute}'  #${banner.scorerNumber} ${banner.scorerName}  ·  ${banner.styleLabel}  ${banner.speedKmh} KM/H`,
    x + 178,
    y + 57,
  );

  ctx.restore();
}

export function renderTitleOverlay(ctx, match, hudState) {
  // Positioned cleanly in upper-center so BOTH teams at kickoff, center spot ball, and both goals remain unobstructed!
  const w = 516;
  const h = 252;
  const x = (WORLD_WIDTH - w) * 0.5;
  const y = 98;

  ctx.save();
  ctx.fillStyle = 'rgba(7, 15, 29, 0.90)';
  drawRoundedRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 190, 46, 0.72)';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Top gold-to-cyan championship accent bar
  const topGrad = ctx.createLinearGradient(x, y, x + w, y);
  topGrad.addColorStop(0, '#ffbe2e');
  topGrad.addColorStop(0.5, '#fff0b3');
  topGrad.addColorStop(1, '#23dcff');
  ctx.fillStyle = topGrad;
  drawRoundedRect(ctx, x + 28, y + 11, w - 56, 3.5, 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 34px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('SOLARIS PITCH', WORLD_WIDTH * 0.5, y + 42);

  ctx.font = '700 12px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = '#9ec5e8';
  ctx.fillText('5V5 TACTICAL STADIUM SOCCER  ·  SOLARIS FC vs VERDANT ATHLETIC', WORLD_WIDTH * 0.5, y + 68);

  // Formation selector row
  ctx.font = '800 10px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = '#cbd9eb';
  ctx.fillText('SELECT TACTICAL FORMATION', WORLD_WIDTH * 0.5, y + 92);

  const btnW = 148;
  const btnH = 42;
  const gap = 12;
  const startX = WORLD_WIDTH * 0.5 - (btnW * 3 + gap * 2) * 0.5;
  FORMATION_ORDER.forEach((fid, idx) => {
    const f = FORMATIONS[fid];
    const bx = startX + idx * (btnW + gap);
    const by = y + 104;
    const selected = match.formationId === fid;
    const id = `formation:${fid}`;
    const hovered = hudState.hoverId === id;
    hudState.buttons.push({ id, x: bx, y: by, w: btnW, h: btnH });

    ctx.fillStyle = selected
      ? 'rgba(255, 190, 46, 0.24)'
      : hovered
        ? 'rgba(30, 50, 82, 0.92)'
        : 'rgba(17, 30, 52, 0.88)';
    drawRoundedRect(ctx, bx, by, btnW, btnH, 9);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffbe2e' : 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = selected ? 2.2 : 1.1;
    ctx.stroke();

    ctx.font = '900 11.5px system-ui, "Segoe UI", sans-serif';
    ctx.fillStyle = selected ? '#ffdf75' : '#edf4ff';
    ctx.fillText(f.label, bx + btnW * 0.5, by + 15);
    ctx.font = '600 9.2px system-ui, "Segoe UI", sans-serif';
    ctx.fillStyle = '#9cb4d1';
    ctx.fillText(f.subtitle, bx + btnW * 0.5, by + 30);
  });

  // Match length pills
  const durY = y + 156;
  const durW = 124;
  const durGap = 14;
  const durStart = WORLD_WIDTH * 0.5 - (durW * 2 + durGap) * 0.5;
  MATCH_RULES.durationOptions.forEach((sec, idx) => {
    const bx = durStart + idx * (durW + durGap);
    const selected = match.durationSec === sec;
    const id = `duration:${sec}`;
    hudState.buttons.push({ id, x: bx, y: durY, w: durW, h: 26 });

    ctx.fillStyle = selected ? 'rgba(35, 220, 255, 0.24)' : 'rgba(17, 30, 52, 0.85)';
    drawRoundedRect(ctx, bx, durY, durW, 26, 13);
    ctx.fill();
    ctx.strokeStyle = selected ? '#23dcff' : 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = selected ? 1.8 : 1;
    ctx.stroke();

    ctx.font = '800 10.5px system-ui, "Segoe UI", sans-serif';
    ctx.fillStyle = selected ? '#aef6ff' : '#c6d6eb';
    ctx.fillText(sec === 90 ? '90s QUICK CUP' : '120s FULL MATCH', bx + durW * 0.5, durY + 13.5);
  });

  // Bold primary KICK OFF button
  const kickW = 248;
  const kickH = 44;
  const kickX = (WORLD_WIDTH - kickW) * 0.5;
  const kickY = y + 194;
  const kickHover = hudState.hoverId === 'start-match';
  hudState.buttons.push({ id: 'start-match', x: kickX, y: kickY, w: kickW, h: kickH });

  const btnGrad = ctx.createLinearGradient(kickX, kickY, kickX + kickW, kickY + kickH);
  btnGrad.addColorStop(0, kickHover ? '#ffd35c' : '#ffbe2e');
  btnGrad.addColorStop(1, kickHover ? '#ffad29' : '#f59e0b');
  ctx.fillStyle = btnGrad;
  drawRoundedRect(ctx, kickX, kickY, kickW, kickH, 11);
  ctx.fill();

  ctx.font = '900 17px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = '#09111e';
  ctx.fillText('KICK OFF  ▸', WORLD_WIDTH * 0.5, kickY + kickH * 0.52);

  ctx.restore();
}

export function renderPauseOverlay(ctx, hudState) {
  const w = 340;
  const h = 196;
  const x = (WORLD_WIDTH - w) * 0.5;
  const y = (WORLD_HEIGHT - h) * 0.5;

  ctx.save();
  ctx.fillStyle = 'rgba(7, 15, 29, 0.92)';
  drawRoundedRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 190, 46, 0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 28px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('MATCH PAUSED', WORLD_WIDTH * 0.5, y + 46);

  const buttons = [
    { id: 'toggle-pause', label: 'RESUME MATCH', primary: true, by: y + 84 },
    { id: 'restart-match', label: 'RESTART KICKOFF', primary: false, by: y + 136 },
  ];
  for (const b of buttons) {
    const bw = 224;
    const bh = 40;
    const bx = (WORLD_WIDTH - bw) * 0.5;
    hudState.buttons.push({ id: b.id, x: bx, y: b.by, w: bw, h: bh });
    ctx.fillStyle = b.primary ? '#ffbe2e' : 'rgba(24, 42, 70, 0.95)';
    drawRoundedRect(ctx, bx, b.by, bw, bh, 10);
    ctx.fill();
    if (!b.primary) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.font = '900 14px system-ui, "Segoe UI", sans-serif';
    ctx.fillStyle = b.primary ? '#09111e' : '#edf4ff';
    ctx.fillText(b.label, WORLD_WIDTH * 0.5, b.by + bh * 0.52);
  }
  ctx.restore();
}

export function renderFullTimeSummary(ctx, match, hudState) {
  const w = 610;
  const h = 474;
  const x = (WORLD_WIDTH - w) * 0.5;
  const y = (WORLD_HEIGHT - h) * 0.5 - 6;

  const solScore = match.score.solaris;
  const verScore = match.score.verdant;
  const verdict =
    solScore > verScore
      ? 'SOLARIS FC VICTORY!'
      : solScore < verScore
        ? 'VERDANT ATHLETIC WIN'
        : 'FULL-TIME DRAW';
  const verdictColor = solScore > verScore ? '#ffbe2e' : solScore < verScore ? '#23dcff' : '#e2e8f0';

  ctx.save();
  ctx.fillStyle = 'rgba(8, 16, 30, 0.93)';
  drawRoundedRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = verdictColor;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 12px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = '#9bb8d9';
  ctx.fillText('FULL TIME  ·  90:00', WORLD_WIDTH * 0.5, y + 26);

  ctx.font = '900 28px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = verdictColor;
  ctx.fillText(verdict, WORLD_WIDTH * 0.5, y + 56);

  // Scoreboard crest block
  ctx.fillStyle = 'rgba(18, 33, 58, 0.9)';
  drawRoundedRect(ctx, x + 28, y + 80, w - 56, 72, 12);
  ctx.fill();

  ctx.font = '900 18px system-ui, "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffbe2e';
  ctx.fillText('SOLARIS FC', x + 48, y + 116);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#23dcff';
  ctx.fillText('VERDANT ATHLETIC', x + w - 48, y + 116);

  ctx.textAlign = 'center';
  ctx.font = '900 42px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${solScore}  —  ${verScore}`, WORLD_WIDTH * 0.5, y + 118);

  // Scorers strip
  const solGoals = match.goalLog.filter((g) => g.teamId === TEAM_IDS.SOLARIS);
  const verGoals = match.goalLog.filter((g) => g.teamId === TEAM_IDS.VERDANT);
  ctx.font = '700 11.5px system-ui, "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe596';
  const solLine =
    solGoals.length > 0
      ? solGoals.map((g) => `${g.minute}' #${g.scorerNumber} ${g.scorerName}`).join('  ·  ')
      : 'No goals';
  ctx.fillText(solLine, x + 32, y + 170);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#a3f4ff';
  const verLine =
    verGoals.length > 0
      ? verGoals.map((g) => `${g.minute}' #${g.scorerNumber} ${g.scorerName}`).join('  ·  ')
      : 'No goals';
  ctx.fillText(verLine, x + w - 32, y + 170);

  // Side-by-side comparative match statistics bars
  const poss = computePossessionSplit(match);
  const sol = match.stats.solaris;
  const ver = match.stats.verdant;
  const solPassPct = sol.passesAttempted > 0 ? Math.round((sol.passesCompleted / sol.passesAttempted) * 100) : 0;
  const verPassPct = ver.passesAttempted > 0 ? Math.round((ver.passesCompleted / ver.passesAttempted) * 100) : 0;

  const rows = [
    { label: 'POSSESSION', leftVal: `${poss.solaris}%`, rightVal: `${poss.verdant}%`, leftN: poss.solaris, rightN: poss.verdant },
    { label: 'SHOTS', leftVal: String(sol.shots), rightVal: String(ver.shots), leftN: sol.shots, rightN: ver.shots },
    { label: 'ON TARGET', leftVal: String(sol.shotsOnTarget), rightVal: String(ver.shotsOnTarget), leftN: sol.shotsOnTarget, rightN: ver.shotsOnTarget },
    { label: 'PASS ACCURACY', leftVal: `${solPassPct}%`, rightVal: `${verPassPct}%`, leftN: solPassPct, rightN: verPassPct },
    { label: 'PRESS RECOVERIES', leftVal: String(sol.pressRecoveries), rightVal: String(ver.pressRecoveries), leftN: sol.pressRecoveries, rightN: ver.pressRecoveries },
  ];

  let ry = y + 200;
  const barW = w - 120;
  const barX = x + 60;
  for (const row of rows) {
    ctx.font = '800 12px system-ui, "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffdf78';
    ctx.fillText(row.leftVal, barX, ry);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#c9d8eb';
    ctx.fillText(row.label, WORLD_WIDTH * 0.5, ry);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#79eeff';
    ctx.fillText(row.rightVal, barX + barW, ry);

    const total = Math.max(1, row.leftN + row.rightN);
    const leftShare = row.leftN + row.rightN === 0 ? 0.5 : row.leftN / total;
    const trackY = ry + 11;
    ctx.fillStyle = '#1b2d4a';
    drawRoundedRect(ctx, barX, trackY, barW, 8, 4);
    ctx.fill();

    ctx.fillStyle = '#ffbe2e';
    drawRoundedRect(ctx, barX, trackY, Math.max(8, barW * leftShare - 2), 8, 4);
    ctx.fill();

    ctx.fillStyle = '#23dcff';
    const rightStart = barX + barW * leftShare + 2;
    drawRoundedRect(ctx, rightStart, trackY, Math.max(8, barX + barW - rightStart), 8, 4);
    ctx.fill();

    ry += 40;
  }

  // PLAY AGAIN primary CTA
  const ctaW = 248;
  const ctaH = 46;
  const ctaX = (WORLD_WIDTH - ctaW) * 0.5;
  const ctaY = y + h - 62;
  const hovered = hudState.hoverId === 'play-again';
  hudState.buttons.push({ id: 'play-again', x: ctaX, y: ctaY, w: ctaW, h: ctaH });

  ctx.fillStyle = hovered ? '#ffd45e' : '#ffbe2e';
  drawRoundedRect(ctx, ctaX, ctaY, ctaW, ctaH, 12);
  ctx.fill();

  ctx.font = '900 17px system-ui, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#09111e';
  ctx.fillText('PLAY AGAIN  ↻', WORLD_WIDTH * 0.5, ctaY + ctaH * 0.52);

  ctx.restore();
}
