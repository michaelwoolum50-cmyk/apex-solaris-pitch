import { PITCH_RECT, TEAM_DEFS, TEAM_IDS, WORLD_HEIGHT, WORLD_WIDTH, createSeededRng } from './constants.js';

const NEUTRAL_SHIRTS = ['#475569', '#64748b', '#94a3b8', '#cbd5e1', '#334155'];
const SKIN_TONES = ['#f2cbb0', '#e4b48c', '#c88d67', '#946245', '#6e452f'];

export function createStadiumCrowd(seed = 2026) {
  const rng = createSeededRng(seed ^ 0x51a7);
  const spectators = [];

  const pickSpectator = (x, y, stand, homeBias) => {
    const r = rng();
    let teamAffinity = 'neutral';
    let shirtColor = NEUTRAL_SHIRTS[Math.floor(rng() * NEUTRAL_SHIRTS.length)];
    let scarfColor = '#ffffff';
    if (r < homeBias) {
      teamAffinity = TEAM_IDS.SOLARIS;
      const palette = TEAM_DEFS.solaris.crowdColors;
      shirtColor = palette[Math.floor(rng() * palette.length)];
      scarfColor = '#ffbe2e';
    } else if (r < homeBias + (1 - homeBias) * 0.72) {
      teamAffinity = TEAM_IDS.VERDANT;
      const palette = TEAM_DEFS.verdant.crowdColors;
      shirtColor = palette[Math.floor(rng() * palette.length)];
      scarfColor = '#23dcff';
    }
    spectators.push({
      x,
      y,
      stand,
      teamAffinity,
      shirtColor,
      scarfColor,
      skinColor: SKIN_TONES[Math.floor(rng() * SKIN_TONES.length)],
      phase: rng() * Math.PI * 2,
      size: 4.5 + rng() * 1.4,
      hasScarf: rng() < 0.62,
      jumpOffset: 0,
      wavePhase: rng() * Math.PI * 2,
    });
  };

  // North Stand (top rows behind scoreboard)
  for (let row = 0; row < 4; row++) {
    const y = 14 + row * 17;
    for (let x = 86; x <= WORLD_WIDTH - 86; x += 18) {
      const homeBias = x < WORLD_WIDTH * 0.5 ? 0.76 : 0.22;
      pickSpectator(x + (row % 2) * 8 + (rng() - 0.5) * 4, y, 'north', homeBias);
    }
  }

  // South Stand (bottom rows)
  for (let row = 0; row < 4; row++) {
    const y = 720 + row * 18;
    for (let x = 86; x <= WORLD_WIDTH - 86; x += 18) {
      const homeBias = x < WORLD_WIDTH * 0.5 ? 0.78 : 0.2;
      pickSpectator(x + (row % 2) * 8 + (rng() - 0.5) * 4, y, 'south', homeBias);
    }
  }

  // West Stand (Solaris Home End!)
  for (let col = 0; col < 3; col++) {
    const x = 16 + col * 20;
    for (let y = 96; y <= WORLD_HEIGHT - 96; y += 17) {
      pickSpectator(x + (rng() - 0.5) * 3, y + (col % 2) * 8, 'west', 0.92);
    }
  }

  // East Stand (Verdant Away End!)
  for (let col = 0; col < 3; col++) {
    const x = WORLD_WIDTH - 56 + col * 20;
    for (let y = 96; y <= WORLD_HEIGHT - 96; y += 17) {
      pickSpectator(x + (rng() - 0.5) * 3, y + (col % 2) * 8, 'east', 0.08);
    }
  }

  return {
    spectators,
    excitement: 0.18,
    celebratingTeam: null,
    celebrationTimer: 0,
    time: 0,
    confetti: [],
    cameraFlashes: [],
    ledMessage: 'SOLARIS PITCH · 5V5 CHAMPIONSHIP CUP',
    ledAlertTimer: 0,
    ledTeam: null,
  };
}

export function spawnGoalConfetti(crowd, scoringTeam, goalSide, seed = 7) {
  const rng = createSeededRng(seed);
  const colors =
    scoringTeam === TEAM_IDS.SOLARIS
      ? ['#ffbe2e', '#fff0a8', '#ffffff', '#f59e0b', '#38bdf8']
      : ['#23dcff', '#c81d4e', '#ffffff', '#f43f5e', '#7dd3fc'];

  const originX = goalSide === 'east' ? PITCH_RECT.right - 12 : PITCH_RECT.left + 12;
  const dirX = goalSide === 'east' ? -1 : 1;

  for (let i = 0; i < 132; i++) {
    const bucket = i % 3;
    const startY =
      bucket === 0
        ? PITCH_RECT.top + 28
        : bucket === 1
          ? PITCH_RECT.bottom - 28
          : PITCH_RECT.centerY + (rng() - 0.5) * 180;
    const speed = 150 + rng() * 340;
    const spreadAngle =
      bucket === 0
        ? 0.42 + (rng() - 0.5) * 1.15
        : bucket === 1
          ? -0.42 + (rng() - 0.5) * 1.15
          : (rng() - 0.5) * 1.35;
    crowd.confetti.push({
      x: originX + (rng() - 0.5) * 56,
      y: startY + (rng() - 0.5) * 54,
      vx: dirX * Math.cos(spreadAngle) * speed + (rng() - 0.5) * 120,
      vy: Math.sin(spreadAngle) * speed + (bucket === 0 ? 40 : bucket === 1 ? -40 : 0),
      rot: rng() * Math.PI * 2,
      vRot: (rng() - 0.5) * 12,
      w: 8 + rng() * 6.5,
      h: 4 + rng() * 3.5,
      color: colors[Math.floor(rng() * colors.length)],
      life: 2.5 + rng() * 1.1,
      maxLife: 3.6,
    });
  }

  // Stand camera flashes around all 4 stands
  for (let i = 0; i < 42; i++) {
    const spec = crowd.spectators[Math.floor(rng() * crowd.spectators.length)];
    crowd.cameraFlashes.push({
      x: spec.x,
      y: spec.y,
      life: 0.35 + rng() * 0.55,
      maxLife: 0.9,
      radius: 12 + rng() * 16,
    });
  }
}

export function triggerGoalRoar(crowd, scoringTeam, goalSide, seed = 101) {
  crowd.celebratingTeam = scoringTeam;
  crowd.celebrationTimer = 2.7;
  crowd.excitement = 1.0;
  crowd.ledMessage = `GOAL!! ${TEAM_DEFS[scoringTeam].name} · WHAT A STRIKE!`;
  crowd.ledAlertTimer = 2.7;
  crowd.ledTeam = scoringTeam;
  spawnGoalConfetti(crowd, scoringTeam, goalSide, seed);
}

export function triggerFullTimeCelebration(crowd, winnerTeam, solScore, verScore, seed = 202) {
  crowd.celebratingTeam = winnerTeam;
  crowd.celebrationTimer = 4.0;
  crowd.excitement = 0.95;
  crowd.ledMessage =
    winnerTeam !== null
      ? `FULL TIME · ${TEAM_DEFS[winnerTeam].name} WIN ${solScore} - ${verScore} · CHAMPIONS!`
      : `FULL TIME · DRAW ${solScore} - ${verScore} · SOLARIS PITCH CUP`;
  crowd.ledAlertTimer = 4.0;
  crowd.ledTeam = winnerTeam ?? TEAM_IDS.SOLARIS;
  spawnGoalConfetti(crowd, winnerTeam ?? TEAM_IDS.SOLARIS, 'east', seed);
}

export function triggerNearMissGasp(crowd) {
  crowd.excitement = Math.max(crowd.excitement, 0.72);
}

export function updateCrowdReaction(crowd, ball, dt) {
  crowd.time += dt;

  // Dynamic crowd tension rises when ball nears either penalty box
  const distWest = Math.abs(ball.x - PITCH_RECT.left);
  const distEast = Math.abs(ball.x - PITCH_RECT.right);
  const boxTension = Math.min(distWest, distEast) < PITCH_RECT.penaltyWidth + 45 ? 0.55 : 0.16;

  if (crowd.celebrationTimer > 0) {
    crowd.celebrationTimer = Math.max(0, crowd.celebrationTimer - dt);
    crowd.excitement = 1.0;
    if (crowd.celebrationTimer === 0) {
      crowd.celebratingTeam = null;
    }
  } else {
    crowd.excitement += (boxTension - crowd.excitement) * Math.min(1, dt * 2.4);
  }

  if (crowd.ledAlertTimer > 0) {
    crowd.ledAlertTimer = Math.max(0, crowd.ledAlertTimer - dt);
    if (crowd.ledAlertTimer === 0) {
      crowd.ledMessage = 'SOLARIS PITCH · 5V5 CHAMPIONSHIP CUP';
      crowd.ledTeam = null;
    }
  }

  // Animate each spectator's bounce & scarf wave
  for (const spec of crowd.spectators) {
    const isEcstatic =
      crowd.celebratingTeam !== null &&
      (spec.teamAffinity === crowd.celebratingTeam || spec.teamAffinity === 'neutral');
    const freq = isEcstatic ? 13.5 : 3.2 + crowd.excitement * 4.2;
    const amp = isEcstatic ? 6.2 : 0.9 + crowd.excitement * 2.1;
    const wave = Math.sin(crowd.time * freq + spec.phase + spec.x * 0.012);
    spec.jumpOffset = Math.max(0, wave) * amp;
    spec.wavePhase = crowd.time * (isEcstatic ? 14 : 3.5) + spec.phase;
  }

  // Step confetti ribbons
  for (let i = crowd.confetti.length - 1; i >= 0; i--) {
    const c = crowd.confetti[i];
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vx *= Math.exp(-1.15 * dt);
    c.vy *= Math.exp(-1.05 * dt);
    c.vy += 32 * dt;
    c.rot += c.vRot * dt;
    c.life -= dt;
    if (c.life <= 0) crowd.confetti.splice(i, 1);
  }

  // Step stadium camera flashes
  for (let i = crowd.cameraFlashes.length - 1; i >= 0; i--) {
    const f = crowd.cameraFlashes[i];
    f.life -= dt;
    if (f.life <= 0) crowd.cameraFlashes.splice(i, 1);
  }
}
