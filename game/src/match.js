import {
  FORMATION_ORDER,
  GOAL_CONFIG,
  MATCH_RULES,
  PITCH_RECT,
  TEAM_DEFS,
  TEAM_IDS,
  clamp,
} from './constants.js';
import { createBall, resetBallToSpot } from './ball.js';
import { anchorToPitchPosition, createSquad } from './player.js';
import { FORMATIONS } from './constants.js';

export function createTeamStats() {
  return {
    possessionTime: 0,
    shots: 0,
    shotsOnTarget: 0,
    passesAttempted: 0,
    passesCompleted: 0,
    pressRecoveries: 0,
    saves: 0,
  };
}

export function createMatchState(options = {}) {
  const formationId = FORMATION_ORDER.includes(options.formationId) ? options.formationId : 'diamond';
  const durationSec = MATCH_RULES.durationOptions.includes(options.durationSec)
    ? options.durationSec
    : MATCH_RULES.defaultDurationSec;

  const solarisSquad = createSquad(TEAM_IDS.SOLARIS, formationId, true);
  const verdantSquad = createSquad(TEAM_IDS.VERDANT, 'diamond', true);
  const players = [...solarisSquad, ...verdantSquad];

  return {
    phase: options.phase ?? 'title', // 'title' | 'kickoff' | 'playing' | 'goal' | 'restart' | 'paused' | 'fulltime'
    formationId,
    awayFormationId: 'diamond',
    durationSec,
    elapsedSec: 0,
    phaseTimer: 0,
    score: {
      solaris: 0,
      verdant: 0,
    },
    kickoffTeam: TEAM_IDS.SOLARIS,
    restartInfo: null,
    activePlayerId: 'solaris-9',
    secondPresserIds: new Set(),
    shotCharge: 0,
    shotPowerEcho: 0,
    isChargingShot: false,
    passPreview: null,
    goalBanner: null,
    goalLog: [],
    netState: {
      westRipple: 0,
      westImpactY: PITCH_RECT.centerY,
      eastRipple: 0,
      eastImpactY: PITCH_RECT.centerY,
    },
    flashMessage: null,
    cameraShake: 0,
    stats: {
      solaris: createTeamStats(),
      verdant: createTeamStats(),
    },
    ball: createBall(),
    players,
  };
}

export function getSimulatedClock(match) {
  const ratio = clamp(match.elapsedSec / Math.max(1, match.durationSec), 0, 1);
  const totalSimSeconds = Math.round(ratio * MATCH_RULES.simulatedMinutes * 60);
  const minutes = Math.floor(totalSimSeconds / 60);
  const seconds = totalSimSeconds % 60;
  const half = minutes < 45 ? '1ST HALF' : match.phase === 'fulltime' ? 'FULL TIME' : '2ND HALF';
  return {
    minutes,
    seconds,
    label: `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
    half,
    minuteMark: Math.max(1, Math.min(90, Math.ceil(ratio * 90))),
  };
}

export function stepMatchClock(match, dt) {
  if (match.phase !== 'playing') return false;
  match.elapsedSec = Math.min(match.durationSec, match.elapsedSec + dt);
  if (match.elapsedSec >= match.durationSec) {
    finalizeFullTime(match);
    return true;
  }
  return false;
}

export function updatePossessionStats(match, playersById, dt) {
  if (match.phase !== 'playing') return;
  const owner = match.ball.ownerId ? playersById.get(match.ball.ownerId) : null;
  const team = owner ? owner.teamId : match.ball.lastTouchTeam;
  if (team === TEAM_IDS.SOLARIS || team === TEAM_IDS.VERDANT) {
    match.stats[team].possessionTime += dt;
  }
}

export function computePossessionSplit(match) {
  const sol = match.stats.solaris.possessionTime;
  const ver = match.stats.verdant.possessionTime;
  const total = sol + ver;
  if (total < 0.01) return { solaris: 50, verdant: 50 };
  const solPct = Math.round((sol / total) * 100);
  return { solaris: solPct, verdant: 100 - solPct };
}

export function recordGoalEvent(match, goalEvent) {
  const scoringTeam = goalEvent.scoringTeam;
  match.score[scoringTeam] += 1;

  const clock = getSimulatedClock(match);
  const scorerName =
    match.ball.lastTouchTeam === scoringTeam && match.ball.lastTouchName
      ? match.ball.lastTouchName
      : scoringTeam === TEAM_IDS.SOLARIS
        ? 'VALE'
        : 'VERA';
  const scorerNumber =
    match.ball.lastTouchTeam === scoringTeam && match.ball.lastTouchNumber
      ? match.ball.lastTouchNumber
      : scoringTeam === TEAM_IDS.SOLARIS
        ? 9
        : 11;

  const speedKmh = Math.max(64, match.ball.lastShotSpeedKmh || 86);
  const styleLabel =
    match.ball.lastShotKind === 'rising-curve'
      ? 'RISING CURVE'
      : match.ball.lastShotKind === 'rising-drive'
        ? 'RISING STRIKE'
        : 'CLINICAL FINISH';

  const entry = {
    teamId: scoringTeam,
    minute: clock.minuteMark,
    scorerName,
    scorerNumber,
    styleLabel,
    speedKmh,
  };
  match.goalLog.push(entry);

  match.goalBanner = {
    ...entry,
    teamName: TEAM_DEFS[scoringTeam].name,
    timer: MATCH_RULES.goalCelebrationSec,
  };
  match.phase = 'goal';
  match.phaseTimer = MATCH_RULES.goalCelebrationSec;
  match.kickoffTeam = goalEvent.concedingTeam;
  match.isChargingShot = false;
  match.shotCharge = 0;
  match.cameraShake = 9;
  return entry;
}

export function resolveKickoffReset(match, nextPhase = 'kickoff') {
  const solForm = FORMATIONS[match.formationId] ?? FORMATIONS.diamond;
  const verForm = FORMATIONS[match.awayFormationId] ?? FORMATIONS.diamond;

  for (const player of match.players) {
    const form = player.teamId === TEAM_IDS.SOLARIS ? solForm : verForm;
    const pos = anchorToPitchPosition(form.anchors[player.slotIndex], player.teamId, true);
    const isKickoffTaker = player.slotIndex === 4;
    const def = TEAM_DEFS[player.teamId];

    if (isKickoffTaker) {
      const distFromSpot = player.teamId === match.kickoffTeam ? 24 : 74;
      player.x = PITCH_RECT.centerX - def.attackDir * distFromSpot;
      player.y = PITCH_RECT.centerY;
    } else {
      player.x = pos.x;
      player.y = pos.y;
    }
    player.vx = 0;
    player.vy = 0;
    player.facing = def.attackDir === 1 ? 0 : Math.PI;
    player.tackleTimer = 0;
    player.diveTimer = 0;
    player.stunTimer = 0;
    player.pressing = false;
    player.stamina = Math.min(100, player.stamina + 28);
  }

  resetBallToSpot(match.ball, PITCH_RECT.centerX, PITCH_RECT.centerY, 0);
  match.activePlayerId = 'solaris-9';
  match.phase = nextPhase;
  match.phaseTimer = nextPhase === 'kickoff' ? MATCH_RULES.kickoffFreezeSec : 0;
  match.isChargingShot = false;
  match.shotCharge = 0;
  match.goalBanner = null;
}

export function triggerRestartSetPiece(match, outEvent) {
  const lastTeam = match.ball.lastTouchTeam ?? TEAM_IDS.VERDANT;
  const awardTeam = lastTeam === TEAM_IDS.SOLARIS ? TEAM_IDS.VERDANT : TEAM_IDS.SOLARIS;

  let spotX = PITCH_RECT.centerX;
  let spotY = PITCH_RECT.centerY;
  let label = 'THROW-IN';

  if (outEvent.type === 'out-touchline') {
    spotX = clamp(outEvent.x, PITCH_RECT.left + 44, PITCH_RECT.right - 44);
    spotY = clamp(outEvent.y, PITCH_RECT.top + 16, PITCH_RECT.bottom - 16);
    label = 'THROW-IN';
  } else {
    const defendingTeam = outEvent.side === 'west' ? TEAM_IDS.SOLARIS : TEAM_IDS.VERDANT;
    if (lastTeam === defendingTeam) {
      // Corner kick for attacking team
      label = 'CORNER KICK';
      spotX = outEvent.side === 'west' ? PITCH_RECT.left + 22 : PITCH_RECT.right - 22;
      spotY = outEvent.y < PITCH_RECT.centerY ? PITCH_RECT.top + 22 : PITCH_RECT.bottom - 22;
    } else {
      // Goal kick for defending team
      label = 'GOAL KICK';
      spotX = outEvent.side === 'west' ? PITCH_RECT.left + 58 : PITCH_RECT.right - 58;
      spotY = clamp(outEvent.y, GOAL_CONFIG.mouthTop + 26, GOAL_CONFIG.mouthBottom - 26);
    }
  }

  resetBallToSpot(match.ball, spotX, spotY, 0);
  const taker =
    label === 'GOAL KICK'
      ? match.players.find((p) => p.teamId === awardTeam && p.isGK)
      : match.players
          .filter((p) => p.teamId === awardTeam && !p.isGK)
          .sort((a, b) => Math.hypot(a.x - spotX, a.y - spotY) - Math.hypot(b.x - spotX, b.y - spotY))[0];

  if (taker) {
    const def = TEAM_DEFS[awardTeam];
    taker.x = clamp(spotX - def.attackDir * 18, PITCH_RECT.left + 24, PITCH_RECT.right - 24);
    taker.y = clamp(spotY, PITCH_RECT.top + 24, PITCH_RECT.bottom - 24);
    taker.vx = 0;
    taker.vy = 0;
    taker.facing = Math.atan2(PITCH_RECT.centerY - taker.y, PITCH_RECT.centerX - taker.x);
    match.ball.ownerId = taker.id;
    match.ball.lastTouchTeam = awardTeam;
    if (awardTeam === TEAM_IDS.SOLARIS && !taker.isGK) {
      match.activePlayerId = taker.id;
    }
  }

  match.flashMessage = {
    text: `${label} · ${TEAM_DEFS[awardTeam].shortName}`,
    teamId: awardTeam,
    timer: 1.15,
  };
  match.phase = 'restart';
  match.phaseTimer = MATCH_RULES.restartDelaySec;
  match.isChargingShot = false;
  match.shotCharge = 0;
}

export function finalizeFullTime(match) {
  match.phase = 'fulltime';
  match.phaseTimer = 0;
  match.elapsedSec = match.durationSec;
  match.isChargingShot = false;
  match.shotCharge = 0;
  match.goalBanner = null;
}

export function updateNetRipples(match, dt) {
  match.netState.westRipple = Math.max(0, match.netState.westRipple - dt * 1.45);
  match.netState.eastRipple = Math.max(0, match.netState.eastRipple - dt * 1.45);
  if (match.cameraShake > 0) {
    match.cameraShake = Math.max(0, match.cameraShake - dt * 24);
  }
  if (match.shotPowerEcho > 0) {
    match.shotPowerEcho = Math.max(0, match.shotPowerEcho - dt * 0.65);
  }
  if (match.flashMessage) {
    match.flashMessage.timer -= dt;
    if (match.flashMessage.timer <= 0) match.flashMessage = null;
  }
}
