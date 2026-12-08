import {
  BALL_PHYSICS,
  GOAL_CONFIG,
  PITCH_RECT,
  PLAYER_PHYSICS,
  STAMINA_RULES,
  TEAM_DEFS,
  TEAM_IDS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  clamp,
  createSeededRng,
} from './constants.js';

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

export function createPitchRenderer() {
  // Pre-render mowed turf + subtle organic grass blades & pitch markings once for silky 60fps
  const pitchCache = document.createElement('canvas');
  pitchCache.width = WORLD_WIDTH;
  pitchCache.height = WORLD_HEIGHT;
  const pctx = pitchCache.getContext('2d');

  buildStaticStadiumBackdrop(pctx);

  return {
    pitchCache,
    renderFrame(ctx, match, crowd, pointer, timeSec) {
      ctx.save();
      if (match.cameraShake > 0.1) {
        const shakeX = Math.sin(timeSec * 62) * match.cameraShake * 0.45;
        const shakeY = Math.cos(timeSec * 53) * match.cameraShake * 0.45;
        ctx.translate(shakeX, shakeY);
      }

      renderStadiumPitch(ctx, pitchCache);
      renderPerimeterHoardings(ctx, crowd, timeSec);
      renderCrowdStands(ctx, crowd, timeSec);
      renderMarkedAreas(ctx, timeSec);
      renderGoalsUnderLayer(ctx, match.netState, timeSec);
      renderTacticalPitchOverlays(ctx, match, pointer, timeSec);
      renderPlayersAndKits(ctx, match, timeSec);
      renderBallAndArc(ctx, match.ball, timeSec);
      renderGoalsAndNets(ctx, match.netState, timeSec);
      renderGoalCelebrationFx(ctx, crowd);
      renderFloodlightAtmosphere(ctx);

      ctx.restore();
    },
  };
}

function buildStaticStadiumBackdrop(ctx) {
  // Deep architectural stadium concrete bowl
  const bowlGrad = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
  bowlGrad.addColorStop(0, '#0f1b2e');
  bowlGrad.addColorStop(0.5, '#132339');
  bowlGrad.addColorStop(1, '#0c1626');
  ctx.fillStyle = bowlGrad;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  // Tiered seating deck steps on all 4 sides
  ctx.fillStyle = '#182a42';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(76, 8 + i * 17, WORLD_WIDTH - 152, 13);
    ctx.fillRect(76, 714 + i * 18, WORLD_WIDTH - 152, 14);
  }
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(10 + i * 20, 86, 15, WORLD_HEIGHT - 172);
    ctx.fillRect(WORLD_WIDTH - 65 + i * 20, 86, 15, WORLD_HEIGHT - 172);
  }

  // Team end-zone structural accent rails (West Solaris Gold, East Verdant Cyan)
  ctx.fillStyle = 'rgba(255, 190, 46, 0.28)';
  ctx.fillRect(72, 86, 5, WORLD_HEIGHT - 172);
  ctx.fillStyle = 'rgba(35, 220, 255, 0.28)';
  ctx.fillRect(WORLD_WIDTH - 77, 86, 5, WORLD_HEIGHT - 172);

  // Outer pitch turf apron (darker lush perimeter border)
  ctx.fillStyle = '#166a35';
  drawRoundedRect(ctx, 78, 98, WORLD_WIDTH - 156, WORLD_HEIGHT - 198, 12);
  ctx.fill();

  // Mowed vertical grass stripes inside PITCH_RECT
  const stripeW = PITCH_RECT.width / PITCH_RECT.stripeCount;
  for (let i = 0; i < PITCH_RECT.stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1f9449' : '#27a654';
    ctx.fillRect(
      PITCH_RECT.left + i * stripeW,
      PITCH_RECT.top,
      stripeW + 0.5,
      PITCH_RECT.height,
    );
  }

  // Subtle horizontal cross-cut sheen for realistic stadium groundskeeping feel
  const crossBandH = PITCH_RECT.height / 6;
  for (let r = 0; r < 6; r++) {
    ctx.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.025)';
    ctx.fillRect(PITCH_RECT.left, PITCH_RECT.top + r * crossBandH, PITCH_RECT.width, crossBandH);
  }

  // Deterministic subtle organic grass speckles
  const rng = createSeededRng(90210);
  for (let i = 0; i < 1800; i++) {
    const gx = PITCH_RECT.left + rng() * PITCH_RECT.width;
    const gy = PITCH_RECT.top + rng() * PITCH_RECT.height;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255, 255, 220, 0.045)' : 'rgba(8, 45, 20, 0.06)';
    ctx.fillRect(gx, gy, 2.2, 1.4);
  }

  // Subtle realistic turf wear inside both 6-yard goalmouths
  const leftWear = ctx.createRadialGradient(
    PITCH_RECT.left + 16,
    PITCH_RECT.centerY,
    6,
    PITCH_RECT.left + 20,
    PITCH_RECT.centerY,
    64,
  );
  leftWear.addColorStop(0, 'rgba(138, 126, 74, 0.22)');
  leftWear.addColorStop(1, 'rgba(138, 126, 74, 0)');
  ctx.fillStyle = leftWear;
  ctx.fillRect(PITCH_RECT.left, GOAL_CONFIG.mouthTop - 20, 90, GOAL_CONFIG.mouthWidth + 40);

  const rightWear = ctx.createRadialGradient(
    PITCH_RECT.right - 16,
    PITCH_RECT.centerY,
    6,
    PITCH_RECT.right - 20,
    PITCH_RECT.centerY,
    64,
  );
  rightWear.addColorStop(0, 'rgba(138, 126, 74, 0.22)');
  rightWear.addColorStop(1, 'rgba(138, 126, 74, 0)');
  ctx.fillStyle = rightWear;
  ctx.fillRect(PITCH_RECT.right - 90, GOAL_CONFIG.mouthTop - 20, 90, GOAL_CONFIG.mouthWidth + 40);
}

export function renderStadiumPitch(ctx, pitchCache) {
  ctx.drawImage(pitchCache, 0, 0);
}

export function renderPerimeterHoardings(ctx, crowd, timeSec) {
  const alertActive = crowd.ledAlertTimer > 0;
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 16);
  const bg = alertActive
    ? crowd.ledTeam === TEAM_IDS.SOLARIS
      ? `rgba(255, 190, 46, ${0.78 + pulse * 0.22})`
      : `rgba(35, 220, 255, ${0.78 + pulse * 0.22})`
    : '#0d192b';
  const textColor = alertActive ? '#09111e' : '#dbe8f8';

  const drawBoard = (x, y, w, h) => {
    ctx.save();
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = alertActive ? '#ffffff' : 'rgba(255, 190, 46, 0.42)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    ctx.beginPath();
    ctx.rect(x + 4, y, w - 8, h);
    ctx.clip();

    ctx.font = '800 10px system-ui, "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = textColor;
    const segment = alertActive
      ? `★   ${crowd.ledMessage}   `
      : '★   SOLARIS PITCH   ·   SOLARIS FC vs VERDANT ATHLETIC   ·   5V5 STADIUM CUP   ';
    const segW = Math.max(260, ctx.measureText(segment).width);
    const scroll = (timeSec * (alertActive ? 120 : 34)) % segW;
    for (let sx = x + 10 - scroll; sx < x + w + segW; sx += segW) {
      ctx.fillText(segment, sx, y + h * 0.54);
    }
    ctx.restore();
  };

  drawBoard(PITCH_RECT.left - 8, 84, PITCH_RECT.width + 16, 15);
  drawBoard(PITCH_RECT.left - 8, 695, PITCH_RECT.width + 16, 15);
}

export function renderCrowdStands(ctx, crowd, timeSec) {
  for (const spec of crowd.spectators) {
    const sx = spec.x;
    const sy = spec.y - spec.jumpOffset;
    const r = spec.size;

    // Seat shadow
    ctx.fillStyle = 'rgba(4, 9, 18, 0.48)';
    ctx.beginPath();
    ctx.ellipse(spec.x, spec.y + 3, r * 1.15, r * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();

    // Jersey torso
    ctx.fillStyle = spec.shirtColor;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 1, r * 1.1, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.fillStyle = spec.skinColor;
    ctx.beginPath();
    ctx.arc(sx, sy - r * 0.65, r * 0.54, 0, Math.PI * 2);
    ctx.fill();

    // Waving team scarf during celebration or intense attack!
    const waving =
      spec.hasScarf &&
      (crowd.celebratingTeam === spec.teamAffinity ||
        (crowd.celebratingTeam !== null && spec.teamAffinity === 'neutral') ||
        (crowd.excitement > 0.5 && Math.sin(spec.phase * 5) > 0.5));
    if (waving) {
      const sway = Math.sin(spec.wavePhase) * 5.2;
      ctx.strokeStyle = spec.scarfColor;
      ctx.lineWidth = crowd.celebratingTeam !== null ? 3.2 : 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx - 7, sy - r * 1.3 - Math.abs(sway) * 0.28);
      ctx.quadraticCurveTo(sx + sway * 0.45, sy - r * 2.05, sx + 7, sy - r * 1.3 + sway * 0.24);
      ctx.stroke();
    }
  }

  // Stadium camera flashes twinkling in stands
  for (const flash of crowd.cameraFlashes) {
    const alpha = clamp(flash.life / flash.maxLife, 0, 1);
    const grad = ctx.createRadialGradient(flash.x, flash.y, 1, flash.x, flash.y, flash.radius);
    grad.addColorStop(0, `rgba(255, 255, 255, ${alpha * 0.95})`);
    grad.addColorStop(0.4, `rgba(255, 240, 180, ${alpha * 0.45})`);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(flash.x, flash.y, flash.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stadium corner banners on West & East ends
  const sway = Math.sin(timeSec * 3.1) * 1.5;
  ctx.save();
  ctx.font = '900 10px system-ui, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Solaris home banner (West rail — clean gap outside goal stanchion)
  ctx.translate(69, PITCH_RECT.centerY + sway);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#111d36';
  ctx.fillRect(-74, -8, 148, 15);
  ctx.strokeStyle = '#ffbe2e';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-74, -8, 148, 15);
  ctx.fillStyle = '#ffbe2e';
  ctx.fillText('SOLARIS ULTRA END', 0, 0);
  ctx.restore();

  // Verdant away banner (East rail — clean gap outside goal stanchion)
  ctx.save();
  ctx.translate(WORLD_WIDTH - 69, PITCH_RECT.centerY - sway);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#141e33';
  ctx.fillRect(-74, -8, 148, 15);
  ctx.strokeStyle = '#23dcff';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-74, -8, 148, 15);
  ctx.fillStyle = '#23dcff';
  ctx.fillText('VERDANT AWAY END', 0, 0);
  ctx.restore();
}

export function renderMarkedAreas(ctx, timeSec) {
  const {
    left,
    right,
    top,
    bottom,
    width,
    height,
    centerX,
    centerY,
    penaltyWidth,
    penaltyHeight,
    goalAreaWidth,
    goalAreaHeight,
    penaltySpotOffset,
    penaltyArcRadius,
    centerCircleRadius,
    cornerArcRadius,
  } = PITCH_RECT;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft grass-line under-shadow for crisp white pop
  ctx.strokeStyle = 'rgba(8, 36, 18, 0.34)';
  ctx.lineWidth = 5;
  strokePitchMarkings(ctx);

  // Pure stadium chalk markings
  ctx.strokeStyle = 'rgba(247, 252, 249, 0.94)';
  ctx.lineWidth = 2.6;
  strokePitchMarkings(ctx);

  // Center spot & penalty spots
  ctx.fillStyle = '#f8fcf9';
  for (const pt of [
    { x: centerX, y: centerY, r: 4.5 },
    { x: left + penaltySpotOffset, y: centerY, r: 3.6 },
    { x: right - penaltySpotOffset, y: centerY, r: 3.6 },
  ]) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Animated corner flags at all 4 pitch corners
  const corners = [
    { x: left, y: top, color: '#ffbe2e', dir: 1 },
    { x: left, y: bottom, color: '#ffbe2e', dir: 1 },
    { x: right, y: top, color: '#23dcff', dir: -1 },
    { x: right, y: bottom, color: '#23dcff', dir: -1 },
  ];
  for (const c of corners) {
    const wave = Math.sin(timeSec * 5.2 + c.y * 0.03) * 3.8;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(c.x, c.y - 19);
    ctx.stroke();

    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - 19);
    ctx.lineTo(c.x + c.dir * 16, c.y - 14 + wave * 0.5);
    ctx.lineTo(c.x, c.y - 9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  function strokePitchMarkings(c) {
    // Outer pitch rectangle
    c.strokeRect(left, top, width, height);

    // Halfway line
    c.beginPath();
    c.moveTo(centerX, top);
    c.lineTo(centerX, bottom);
    c.stroke();

    // Center circle
    c.beginPath();
    c.arc(centerX, centerY, centerCircleRadius, 0, Math.PI * 2);
    c.stroke();

    // Left & right 18-yard penalty areas
    c.strokeRect(left, centerY - penaltyHeight * 0.5, penaltyWidth, penaltyHeight);
    c.strokeRect(right - penaltyWidth, centerY - penaltyHeight * 0.5, penaltyWidth, penaltyHeight);

    // Left & right 6-yard goal areas
    c.strokeRect(left, centerY - goalAreaHeight * 0.5, goalAreaWidth, goalAreaHeight);
    c.strokeRect(right - goalAreaWidth, centerY - goalAreaHeight * 0.5, goalAreaWidth, goalAreaHeight);

    // Penalty D-arcs
    const dAngle = Math.acos((penaltyWidth - penaltySpotOffset) / penaltyArcRadius);
    c.beginPath();
    c.arc(left + penaltySpotOffset, centerY, penaltyArcRadius, -dAngle, dAngle);
    c.stroke();

    c.beginPath();
    c.arc(right - penaltySpotOffset, centerY, penaltyArcRadius, Math.PI - dAngle, Math.PI + dAngle);
    c.stroke();

    // 4 corner arcs
    c.beginPath();
    c.arc(left, top, cornerArcRadius, 0, Math.PI * 0.5);
    c.stroke();
    c.beginPath();
    c.arc(right, top, cornerArcRadius, Math.PI * 0.5, Math.PI);
    c.stroke();
    c.beginPath();
    c.arc(right, bottom, cornerArcRadius, Math.PI, Math.PI * 1.5);
    c.stroke();
    c.beginPath();
    c.arc(left, bottom, cornerArcRadius, Math.PI * 1.5, Math.PI * 2);
    c.stroke();
  }
}

function renderGoalsUnderLayer(ctx, netState, timeSec) {
  const { mouthTop, mouthBottom, depth } = GOAL_CONFIG;
  const mouthH = mouthBottom - mouthTop;

  // Dark shaded turf inside both goal pockets
  ctx.fillStyle = 'rgba(7, 26, 15, 0.55)';
  ctx.fillRect(PITCH_RECT.left - depth, mouthTop, depth, mouthH);
  ctx.fillRect(PITCH_RECT.right, mouthTop, depth, mouthH);

  // Subtle goal line floor glow during net ripple / goal eruption
  if (netState.westRipple > 0.02) {
    ctx.fillStyle = `rgba(35, 220, 255, ${netState.westRipple * 0.52})`;
    ctx.fillRect(PITCH_RECT.left - depth, mouthTop, depth, mouthH);
  }
  if (netState.eastRipple > 0.02) {
    ctx.fillStyle = `rgba(255, 190, 46, ${netState.eastRipple * 0.52})`;
    ctx.fillRect(PITCH_RECT.right, mouthTop, depth, mouthH);
  }

  // Goalpost & crossbar soft shadow cast onto pitch grass
  ctx.fillStyle = 'rgba(6, 22, 12, 0.25)';
  ctx.fillRect(PITCH_RECT.left, mouthTop + 6, 10, mouthH);
  ctx.fillRect(PITCH_RECT.right - 10, mouthTop + 6, 10, mouthH);
  void timeSec;
}

export function renderGoalsAndNets(ctx, netState, timeSec) {
  drawSingleGoal3D(ctx, 'west', netState.westRipple, netState.westImpactY, timeSec);
  drawSingleGoal3D(ctx, 'east', netState.eastRipple, netState.eastImpactY, timeSec);
}

function drawSingleGoal3D(ctx, side, ripple, impactY, timeSec) {
  const isWest = side === 'west';
  const lineX = isWest ? PITCH_RECT.left : PITCH_RECT.right;
  const dir = isWest ? -1 : 1;
  const backX = lineX + dir * GOAL_CONFIG.depth;
  const topY = GOAL_CONFIG.mouthTop;
  const botY = GOAL_CONFIG.mouthBottom;
  const roofShift = 10; // Subtle 2.5D top-elevation perspective

  ctx.save();

  // Dynamic net mesh bulge offset
  const bulgeAtY = (y) => {
    if (ripple <= 0.01) return 0;
    const dist = Math.abs(y - impactY);
    const bell = Math.exp(-(dist * dist) / (2 * 44 * 44));
    return dir * ripple * bell * (15 + Math.sin(timeSec * 34) * 5.5);
  };

  // Back & roof mesh lines (crisp white netting)
  ctx.strokeStyle = 'rgba(236, 245, 255, 0.42)';
  ctx.lineWidth = 1.15;

  const cols = GOAL_CONFIG.netColumns;
  const rows = GOAL_CONFIG.netRows;

  // Horizontal net chords running from goal line to rippling back net
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    const yFront = topY + (botY - topY) * t;
    const yBack = yFront + (0.5 - t) * 8;
    const bulge = bulgeAtY(yFront);
    ctx.beginPath();
    ctx.moveTo(lineX, yFront);
    ctx.quadraticCurveTo(
      lineX + dir * (GOAL_CONFIG.depth * 0.55) + bulge * 0.6,
      (yFront + yBack) * 0.5,
      backX + bulge,
      yBack,
    );
    ctx.stroke();
  }

  // Vertical net chords spanning top-to-bottom across depth
  for (let c = 1; c <= cols; c++) {
    const f = c / cols;
    const xBase = lineX + dir * GOAL_CONFIG.depth * f;
    ctx.beginPath();
    for (let r = 0; r <= rows; r++) {
      const t = r / rows;
      const y = topY + (botY - topY) * t + (0.5 - t) * 8 * f;
      const x = xBase + bulgeAtY(y) * f;
      if (r === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Back frame stanchions (dark steel)
  ctx.strokeStyle = 'rgba(203, 218, 236, 0.78)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(lineX, topY);
  ctx.lineTo(backX, topY + 4);
  ctx.lineTo(backX, botY - 4);
  ctx.lineTo(lineX, botY);
  ctx.stroke();

  // Elevated 3D crossbar & side top-rails (bright white tubular metal)
  const barX = lineX - dir * roofShift * 0.45;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(barX, topY);
  ctx.lineTo(barX, botY);
  ctx.stroke();

  // Subtle dark underside highlight on crossbar for 3D cylindrical sheen
  ctx.strokeStyle = 'rgba(18, 32, 52, 0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(barX + dir * 2, topY + 2);
  ctx.lineTo(barX + dir * 2, botY - 2);
  ctx.stroke();

  // Front goalposts (crisp white circular caps with metallic shadow)
  for (const py of [topY, botY]) {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(lineX + 1.5, py + 1.5, GOAL_CONFIG.postRadius + 1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lineX, py, GOAL_CONFIG.postRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function renderTacticalPitchOverlays(ctx, match, pointer, timeSec) {
  if (match.phase !== 'playing' && match.phase !== 'kickoff') return;
  const active = match.players.find((p) => p.id === match.activePlayerId);
  if (!active) return;

  const hasBall = match.ball.ownerId === active.id;

  // Highlighted pass lane & target reticle when Solaris controls the ball
  if (match.passPreview && (hasBall || match.ball.lastTouchTeam === TEAM_IDS.SOLARIS)) {
    const target = match.passPreview.player;
    ctx.save();
    ctx.setLineDash([8, 7]);
    ctx.lineDashOffset = -timeSec * 36;
    ctx.strokeStyle = 'rgba(255, 226, 122, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(active.x, active.y);
    ctx.lineTo(match.passPreview.leadX, match.passPreview.leadY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Receiver target ring
    const pulse = 1 + Math.sin(timeSec * 8) * 0.08;
    ctx.strokeStyle = 'rgba(255, 210, 74, 0.92)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(target.x, target.y, (PLAYER_PHYSICS.radius + 9) * pulse, 0, Math.PI * 2);
    ctx.stroke();

    // Small lead-spot diamond showing where through-ball will travel
    ctx.fillStyle = 'rgba(255, 232, 145, 0.85)';
    ctx.beginPath();
    ctx.arc(match.passPreview.leadX, match.passPreview.leadY, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Diegetic aim reticle at mouse cursor on pitch (only once player aims with pointer)
  if (
    pointer &&
    pointer.hasMoved &&
    pointer.x >= PITCH_RECT.left - 24 &&
    pointer.x <= PITCH_RECT.right + 24 &&
    pointer.y >= PITCH_RECT.top - 24 &&
    pointer.y <= PITCH_RECT.bottom + 24
  ) {
    ctx.save();
    ctx.strokeStyle = match.isChargingShot
      ? 'rgba(255, 130, 56, 0.92)'
      : 'rgba(255, 240, 178, 0.58)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(pointer.x, pointer.y, match.isChargingShot ? 12 : 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pointer.x - 14, pointer.y);
    ctx.lineTo(pointer.x - 5, pointer.y);
    ctx.moveTo(pointer.x + 5, pointer.y);
    ctx.lineTo(pointer.x + 14, pointer.y);
    ctx.moveTo(pointer.x, pointer.y - 14);
    ctx.lineTo(pointer.x, pointer.y - 5);
    ctx.moveTo(pointer.x, pointer.y + 5);
    ctx.lineTo(pointer.x, pointer.y + 14);
    ctx.stroke();
    ctx.restore();
  }
}

export function renderPlayersAndKits(ctx, match, timeSec) {
  // Sort by Y slightly so overlapping dives/tackles layer naturally
  const ordered = [...match.players].sort((a, b) => a.y - b.y);

  for (const player of ordered) {
    const isActive = player.id === match.activePlayerId && match.phase !== 'fulltime';
    const isPresser = player.pressing && player.teamId === TEAM_IDS.SOLARIS;
    drawSinglePlayer(ctx, player, isActive, isPresser, match, timeSec);
  }
}

function drawSinglePlayer(ctx, player, isActive, isPresser, match, timeSec) {
  const def = TEAM_DEFS[player.teamId];
  const r = PLAYER_PHYSICS.radius;
  const jerseyMain = player.isGK ? def.gkPrimary : def.primary;
  const jerseyTrim = player.isGK ? def.gkSecondary : def.secondary;
  const numColor = player.isGK ? '#0b1526' : def.numberColor;

  ctx.save();
  ctx.translate(player.x, player.y);

  // Active player tactical ring + live radial stamina arc
  if (isActive) {
    const pulse = 1 + Math.sin(timeSec * 7) * 0.04;
    const ringR = (r + 10) * pulse;

    ctx.fillStyle = 'rgba(255, 190, 46, 0.16)';
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.fill();

    // Base ring track
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.62)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // Radial stamina fill arc
    const stamFrac = clamp(player.stamina / STAMINA_RULES.max, 0, 1);
    const stamColor =
      player.stamina < 24 ? '#ef4444' : player.sprinting ? '#ffe066' : '#34d399';
    ctx.strokeStyle = stamColor;
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * stamFrac);
    ctx.stroke();

    // Directional facing chevron
    const chevronR = ringR + 6;
    ctx.save();
    ctx.rotate(player.facing);
    ctx.fillStyle = '#fff5cc';
    ctx.beginPath();
    ctx.moveTo(chevronR + 5, 0);
    ctx.lineTo(chevronR - 2, -4.8);
    ctx.lineTo(chevronR - 2, 4.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Diegetic shot charge gauge arc right below active player!
    if (match.isChargingShot && match.shotCharge > 0.02) {
      const barW = 44;
      const barH = 6.5;
      const bx = -barW * 0.5;
      const by = r + 15;
      ctx.fillStyle = 'rgba(9, 17, 30, 0.88)';
      drawRoundedRect(ctx, bx - 1, by - 1, barW + 2, barH + 2, 4);
      ctx.fill();
      const chargeGrad = ctx.createLinearGradient(bx, 0, bx + barW, 0);
      chargeGrad.addColorStop(0, '#38bdf8');
      chargeGrad.addColorStop(0.55, '#facc15');
      chargeGrad.addColorStop(1, '#f97316');
      ctx.fillStyle = chargeGrad;
      drawRoundedRect(ctx, bx, by, barW * clamp(match.shotCharge, 0, 1), barH, 3);
      ctx.fill();
    }
  } else if (isPresser) {
    // Second-man press tactical indicator ring
    const ringR = r + 8 + Math.sin(timeSec * 12) * 1.8;
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.9)';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (player.stamina < 82 && !player.isGK) {
    // Subtle mini stamina bar under sprinting/tired outfield players
    const bw = 24;
    const frac = clamp(player.stamina / STAMINA_RULES.max, 0, 1);
    ctx.fillStyle = 'rgba(9, 15, 28, 0.55)';
    ctx.fillRect(-bw * 0.5, r + 6, bw, 3.5);
    ctx.fillStyle = frac < 0.25 ? '#f87171' : '#38bdf8';
    ctx.fillRect(-bw * 0.5, r + 6, bw * frac, 3.5);
  }

  // Soft elliptical contact shadow
  ctx.fillStyle = 'rgba(5, 24, 12, 0.42)';
  ctx.beginPath();
  ctx.ellipse(2, 5, r * 1.06, r * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();

  // Oriented athletic body (boots, broad shoulders, jersey trim, keeper gloves)
  ctx.save();
  ctx.rotate(player.facing);

  const diveStretch = player.diveTimer > 0 ? 1.24 : 1;
  const kickThrust = player.kickAnim > 0 ? Math.sin((player.kickAnim / 0.28) * Math.PI) * 7 : 0;
  const stride = Math.sin(player.stridePhase) * 6.5;

  // Animated cleats / boots
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.ellipse(4 + stride + kickThrust, -7, 6.2, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(4 - stride, 7, 6.2, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Boot accent tips
  ctx.fillStyle = jerseyMain;
  ctx.fillRect(7 + stride + kickThrust, -8.5, 2.5, 3);
  ctx.fillRect(7 - stride, 5.5, 2.5, 3);

  // Broad shoulders & kit torso with subtle directional sheen
  const kitGrad = ctx.createLinearGradient(-r, -r, r, r);
  kitGrad.addColorStop(0, jerseyMain);
  kitGrad.addColorStop(1, jerseyMain);
  ctx.fillStyle = kitGrad;
  ctx.strokeStyle = '#09111e';
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.88 * diveStretch, r * 1.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Crisp inner highlight rim on jersey shoulders
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.78 * diveStretch, r * 1.0, 0, -Math.PI * 0.75, Math.PI * 0.75);
  ctx.stroke();

  // Distinct original kit markings: Solaris diagonal navy sash vs Verdant crimson twin stripes
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.84 * diveStretch, r * 1.06, 0, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = jerseyTrim;
  if (player.teamId === TEAM_IDS.SOLARIS) {
    // Diagonal sash & navy shoulder sleeves
    ctx.fillRect(-r, -r * 1.15, r * 2, 5.5);
    ctx.fillRect(-r, r * 1.15 - 5.5, r * 2, 5.5);
    ctx.beginPath();
    ctx.moveTo(-12, -16);
    ctx.lineTo(-4, -16);
    ctx.lineTo(14, 16);
    ctx.lineTo(6, 16);
    ctx.closePath();
    ctx.fill();
  } else {
    // Verdant crimson central chest/collar band + shoulder trims
    ctx.fillRect(-r, -r * 1.15, r * 2, 5);
    ctx.fillRect(-r, r * 1.15 - 5, r * 2, 5);
    ctx.fillRect(3, -r, 5.2, r * 2);
  }
  ctx.restore();

  // Goalkeeper visible bright gloves outstretched
  if (player.isGK) {
    ctx.fillStyle = def.gkGloves;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(11, -12, 4.6, 0, Math.PI * 2);
    ctx.arc(11, 12, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Head offset slightly forward along facing so back jersey number reads cleanly!
  ctx.fillStyle = player.skin;
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(6.5, 0, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hair cap on back/top of head
  ctx.fillStyle = player.hair;
  ctx.beginPath();
  ctx.arc(5.1, 0, 5.7, Math.PI * 0.42, Math.PI * 1.58);
  ctx.fill();

  ctx.restore();

  // Bold upright jersey number badge for instant thumbnail readability!
  ctx.font = '900 12.5px system-ui, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const numX = -Math.cos(player.facing) * 4.5;
  const numY = -Math.sin(player.facing) * 4.5 + 0.5;

  // High-contrast crisp number pill/halo
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = player.teamId === TEAM_IDS.SOLARIS ? 'rgba(255, 244, 200, 0.92)' : 'rgba(232, 252, 255, 0.92)';
  ctx.strokeText(String(player.number), numX, numY);
  ctx.fillStyle = numColor;
  ctx.fillText(String(player.number), numX, numY);

  // Small crisp player surname tag beneath active controlled player during live action
  if (isActive && match.phase !== 'title') {
    ctx.font = '800 9.5px system-ui, "Segoe UI", sans-serif';
    ctx.fillStyle = 'rgba(10, 18, 34, 0.82)';
    const tagW = Math.max(44, ctx.measureText(player.name).width + 12);
    const tagY = -(r + 22);
    drawRoundedRect(ctx, -tagW * 0.5, tagY - 7, tagW, 14, 4);
    ctx.fill();
    ctx.fillStyle = '#ffdf78';
    ctx.fillText(player.name, 0, tagY + 0.5);
  }

  ctx.restore();
}

export function renderBallAndArc(ctx, ball, timeSec) {
  const trail = ball.trail;
  const loftShift = 0.9; // Visual screen-Y lift per unit of 3D z-height

  // 1. Ground shadow projection trail when ball is rising/airborne (creates unmistakable 3D arc depth!)
  if (trail.length > 2) {
    const peakZ = trail.reduce((m, p) => Math.max(m, p.z), ball.z);
    if (peakZ > 7) {
      ctx.save();
      ctx.strokeStyle = 'rgba(5, 22, 12, 0.34)';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i];
        const sx = pt.x + pt.z * 0.25;
        const sy = pt.y + pt.z * 0.38;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.lineTo(ball.x + ball.z * 0.25, ball.y + ball.z * 0.38);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 2. Luminous tapered 3D velocity & curve ribbon
    ctx.save();
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1];
      const b = trail[i];
      const frac = i / trail.length;
      const isRisingShot = b.kind === 'rising-curve' || b.kind === 'rising-drive' || b.z > 8;
      const isSolaris = b.team !== TEAM_IDS.VERDANT;
      const stroke = isRisingShot
        ? isSolaris
          ? `rgba(255, 208, 64, ${frac * 0.85})`
          : `rgba(56, 232, 255, ${frac * 0.85})`
        : `rgba(248, 252, 255, ${frac * 0.52})`;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(1.5, frac * (isRisingShot ? 11 : 6.5));
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - a.z * loftShift);
      ctx.lineTo(b.x, b.y - b.z * loftShift);
      ctx.stroke();

      // Subtle rising altitude drop-tick every 5 trail samples for dramatic visual read
      if (isRisingShot && i % 5 === 0 && b.z > 10) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${frac * 0.32})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y - b.z * loftShift);
        ctx.lineTo(b.x + b.z * 0.25, b.y + b.z * 0.38);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 3. Height-separated ground shadow directly on turf
  const shadowScale = clamp(1 - ball.z * 0.0085, 0.52, 1.05);
  const shadowAlpha = clamp(0.46 - ball.z * 0.006, 0.16, 0.46);
  const shadowX = ball.x + ball.z * 0.28 + 2;
  const shadowY = ball.y + ball.z * 0.42 + 3;
  ctx.fillStyle = `rgba(4, 18, 10, ${shadowAlpha})`;
  ctx.beginPath();
  ctx.ellipse(
    shadowX,
    shadowY,
    BALL_PHYSICS.radius * 1.18 * shadowScale,
    BALL_PHYSICS.radius * 0.84 * shadowScale,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  // 4. High-contrast classic soccer ball scaled smoothly by 3D altitude
  const drawX = ball.x;
  const drawY = ball.y - ball.z * loftShift;
  const drawR = BALL_PHYSICS.radius * (1 + clamp(ball.z, 0, 56) * 0.0115);

  ctx.save();
  ctx.translate(drawX, drawY);

  // Subtle airborne golden/white halo when ball is elevated so it leaps off the pitch
  if (ball.z > 6) {
    const glow = ctx.createRadialGradient(0, 0, drawR * 0.6, 0, 0, drawR * 2.1);
    glow.addColorStop(0, 'rgba(255, 248, 210, 0.48)');
    glow.addColorStop(1, 'rgba(255, 248, 210, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, drawR * 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Spherical white leather gradient
  const grad = ctx.createRadialGradient(-drawR * 0.32, -drawR * 0.35, drawR * 0.15, 0, 0, drawR);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.7, '#eef3f8');
  grad.addColorStop(1, '#bcc7d6');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, drawR, 0, Math.PI * 2);
  ctx.fill();

  // Classic rotating black pentagon facets clipped cleanly to sphere
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, drawR - 0.5, 0, Math.PI * 2);
  ctx.clip();

  const spinPhase = ball.rollAngle * 0.65;
  ctx.fillStyle = '#111827';
  const drawPent = (px, py, pr, rot) => {
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = rot + (k * Math.PI * 2) / 5;
      const x = px + Math.cos(a) * pr;
      const y = py + Math.sin(a) * pr;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  };

  // Center moving pentagon + 5 surrounding seam pentagons
  const offsetX = Math.sin(spinPhase) * drawR * 0.28;
  const offsetY = Math.cos(spinPhase * 0.8) * drawR * 0.24;
  drawPent(offsetX, offsetY, drawR * 0.35, spinPhase * 0.4);
  for (let i = 0; i < 5; i++) {
    const a = spinPhase * 0.4 + (i * Math.PI * 2) / 5;
    drawPent(
      offsetX + Math.cos(a) * drawR * 0.92,
      offsetY + Math.sin(a) * drawR * 0.92,
      drawR * 0.34,
      a,
    );
  }
  ctx.restore();

  // Crisp high-contrast outer outline
  ctx.strokeStyle = '#09111e';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.arc(0, 0, drawR, 0, Math.PI * 2);
  ctx.stroke();

  // Specular highlight dot
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.beginPath();
  ctx.arc(-drawR * 0.34, -drawR * 0.34, drawR * 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  void timeSec;
}

function renderGoalCelebrationFx(ctx, crowd) {
  if (crowd.confetti.length === 0) return;
  ctx.save();
  for (const c of crowd.confetti) {
    const alpha = clamp(c.life / 0.8, 0, 1);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
    ctx.restore();
  }
  ctx.restore();
}

function renderFloodlightAtmosphere(ctx) {
  // Subtle 4-corner stadium floodlight beams for golden-hour / night championship polish
  ctx.save();
  const corners = [
    { x: 0, y: 0, color: 'rgba(255, 232, 168, 0.10)' },
    { x: WORLD_WIDTH, y: 0, color: 'rgba(180, 236, 255, 0.09)' },
    { x: 0, y: WORLD_HEIGHT, color: 'rgba(255, 224, 152, 0.07)' },
    { x: WORLD_WIDTH, y: WORLD_HEIGHT, color: 'rgba(180, 236, 255, 0.07)' },
  ];
  for (const fl of corners) {
    const g = ctx.createRadialGradient(fl.x, fl.y, 10, fl.x, fl.y, 330);
    g.addColorStop(0, fl.color);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  }
  ctx.restore();
}
