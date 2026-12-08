import {
  FORMATIONS,
  GOAL_CONFIG,
  PITCH_RECT,
  TEAM_DEFS,
  TEAM_IDS,
  clamp,
  hypot2,
} from './constants.js';
import { kickPass, launchRisingShot } from './ball.js';
import { executeTacklePress, updatePlayerMovement } from './player.js';

export function computeFormationAnchors(teamId, formationId, ball, hasTeamPossession) {
  const def = TEAM_DEFS[teamId];
  const formation = FORMATIONS[formationId] ?? FORMATIONS.diamond;
  const ballProgress =
    def.attackDir === 1
      ? (ball.x - PITCH_RECT.left) / PITCH_RECT.width
      : (PITCH_RECT.right - ball.x) / PITCH_RECT.width;
  const ballNormY = (ball.y - PITCH_RECT.centerY) / (PITCH_RECT.height * 0.5);

  const pushShift = (ballProgress - 0.45) * 0.28 + (hasTeamPossession ? 0.08 : -0.06);

  return formation.anchors.map((anchor, slotIndex) => {
    if (slotIndex === 0) {
      return {
        x: def.homeGoalX + def.attackDir * 30,
        y: clamp(
          PITCH_RECT.centerY + ballNormY * 56,
          GOAL_CONFIG.mouthTop + 20,
          GOAL_CONFIG.mouthBottom - 20,
        ),
      };
    }
    const shiftedNormX = clamp(anchor.x + pushShift, 0.14, 0.89);
    const shiftedNormY = clamp(anchor.y * 0.88 + ballNormY * 0.24, -0.84, 0.84);
    const x =
      def.attackDir === 1
        ? PITCH_RECT.left + shiftedNormX * PITCH_RECT.width
        : PITCH_RECT.right - shiftedNormX * PITCH_RECT.width;
    const y = PITCH_RECT.centerY + shiftedNormY * (PITCH_RECT.height * 0.46);
    return {
      x: clamp(x, PITCH_RECT.left + 44, PITCH_RECT.right - 44),
      y: clamp(y, PITCH_RECT.top + 38, PITCH_RECT.bottom - 38),
    };
  });
}

export function evaluatePassTarget(passer, aimDirX, aimDirY, players, preferForward = false) {
  const aimMag = Math.max(0.001, hypot2(aimDirX, aimDirY));
  const ax = aimDirX / aimMag;
  const ay = aimDirY / aimMag;
  const def = TEAM_DEFS[passer.teamId];

  let best = null;
  let bestScore = -Infinity;

  for (const mate of players) {
    if (mate.teamId !== passer.teamId || mate.id === passer.id) continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const dist = hypot2(dx, dy);
    if (dist < 42 || dist > 620) continue;

    const nx = dx / dist;
    const ny = dy / dist;
    const align = nx * ax + ny * ay;
    if (align < 0.12 && !preferForward) continue;

    // Penalize passing lanes crowded by an opponent
    let laneBlockPenalty = 0;
    for (const opp of players) {
      if (opp.teamId === passer.teamId) continue;
      const t = clamp(((opp.x - passer.x) * nx + (opp.y - passer.y) * ny) / dist, 0, 1);
      if (t > 0.1 && t < 0.94) {
        const px = passer.x + nx * dist * t;
        const py = passer.y + ny * dist * t;
        const perpDist = hypot2(opp.x - px, opp.y - py);
        if (perpDist < 34) laneBlockPenalty += (34 - perpDist) * 0.032;
      }
    }

    const forwardGain = (dx * def.attackDir) / 420;
    const idealDistBonus = 1 - Math.abs(dist - 220) / 420;
    const gkPenalty = mate.isGK ? -0.45 : 0;
    const score =
      align * 2.2 +
      idealDistBonus * 0.55 +
      (preferForward ? forwardGain * 0.9 : forwardGain * 0.22) -
      laneBlockPenalty +
      gkPenalty;

    if (score > bestScore) {
      bestScore = score;
      const leadTime = clamp(dist / 560, 0.1, 0.34);
      best = {
        player: mate,
        leadX: clamp(mate.x + mate.vx * leadTime + def.attackDir * 16, PITCH_RECT.left + 32, PITCH_RECT.right - 32),
        leadY: clamp(mate.y + mate.vy * leadTime, PITCH_RECT.top + 28, PITCH_RECT.bottom - 28),
        score,
      };
    }
  }
  return best;
}

export function selectTeamPressers(teamId, ball, players, activePlayerId, pressCommandActive) {
  const candidates = players
    .filter((p) => p.teamId === teamId && !p.isGK && p.id !== activePlayerId)
    .map((p) => ({ player: p, dist: hypot2(p.x - ball.x, p.y - ball.y) }))
    .sort((a, b) => a.dist - b.dist);

  const presserIds = new Set();
  if (candidates.length > 0 && (pressCommandActive || teamId === TEAM_IDS.VERDANT)) {
    presserIds.add(candidates[0].player.id);
    if (pressCommandActive && candidates.length > 1 && candidates[1].dist < 260) {
      presserIds.add(candidates[1].player.id);
    }
  }
  return presserIds;
}

export function stepGoalkeeperAI(gk, ball, players, dt, audio, stats) {
  const def = TEAM_DEFS[gk.teamId];
  const hasBall = ball.ownerId === gk.id;

  if (hasBall) {
    gk.aiDecisionCooldown -= dt;
    gk.facing = def.attackDir === 1 ? 0 : Math.PI;
    updatePlayerMovement(gk, 0, 0, false, true, dt);
    if (gk.aiDecisionCooldown <= 0) {
      const target = evaluatePassTarget(gk, def.attackDir, 0, players, true);
      if (target) {
        kickPass(ball, gk, target.leadX, target.leadY, 0.72);
      } else {
        kickPass(ball, gk, PITCH_RECT.centerX, PITCH_RECT.centerY, 0.8);
      }
      if (stats) stats[gk.teamId].passesAttempted += 1;
      if (audio) audio.playBallStrike(0.65);
      gk.aiDecisionCooldown = 0.55;
    }
    return;
  }

  gk.aiDecisionCooldown = 0.42;

  // Detect fast incoming shot toward own goal -> dive to intercept!
  const movingTowardGoal =
    (def.attackDir === 1 && ball.vx < -240 && ball.x < PITCH_RECT.left + 310) ||
    (def.attackDir === -1 && ball.vx > 240 && ball.x > PITCH_RECT.right - 310);

  if (movingTowardGoal && ball.ownerId === null && gk.diveTimer <= 0) {
    const timeToLine = Math.abs((def.homeGoalX - ball.x) / Math.max(120, Math.abs(ball.vx)));
    const predictedY = clamp(
      ball.y + ball.vy * timeToLine,
      GOAL_CONFIG.mouthTop + 14,
      GOAL_CONFIG.mouthBottom - 14,
    );
    const dy = predictedY - gk.y;
    if (Math.abs(dy) > 22 && timeToLine < 0.58) {
      gk.diveTimer = 0.34;
      gk.diveDirY = Math.sign(dy);
      gk.vx = def.attackDir * 28;
      gk.vy = Math.sign(dy) * clamp(Math.abs(dy) * 4.4, 210, 345);
      gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
      updatePlayerMovement(gk, 0, 0, false, false, dt);
      return;
    }
  }

  // Track bisecting arc in goal area
  const distToOwnGoal = Math.abs(ball.x - def.homeGoalX);
  const advanceX = clamp(24 + (1 - distToOwnGoal / 520) * 28, 22, 54);
  const targetX = def.homeGoalX + def.attackDir * advanceX;
  const goalBiasY = clamp(
    PITCH_RECT.centerY + (ball.y - PITCH_RECT.centerY) * 0.46,
    GOAL_CONFIG.mouthTop + 20,
    GOAL_CONFIG.mouthBottom - 20,
  );

  // Rush out slightly if loose ball is inside 6-yard box
  const looseInsideBox =
    ball.ownerId === null &&
    Math.abs(ball.x - def.homeGoalX) < PITCH_RECT.goalAreaWidth + 32 &&
    Math.abs(ball.y - PITCH_RECT.centerY) < GOAL_CONFIG.mouthHalfWidth + 24;

  const destX = looseInsideBox ? ball.x : targetX;
  const destY = looseInsideBox ? ball.y : goalBiasY;
  const dx = destX - gk.x;
  const dy = destY - gk.y;
  const dist = hypot2(dx, dy);
  const sprint = looseInsideBox || dist > 48;

  if (dist > 6) {
    updatePlayerMovement(gk, dx / dist, dy / dist, sprint, false, dt);
  } else {
    updatePlayerMovement(gk, 0, 0, false, false, dt);
  }
  gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
}

export function stepTeammateSupportAI(
  player,
  anchor,
  ball,
  players,
  playersById,
  isPresser,
  dt,
  stats,
  audio,
) {
  player.pressing = isPresser;
  const def = TEAM_DEFS[player.teamId];
  const ballOwner = ball.ownerId ? playersById.get(ball.ownerId) : null;
  const teamHasBall = ballOwner?.teamId === player.teamId;

  let targetX = anchor.x;
  let targetY = anchor.y;
  let wantSprint = false;

  if (isPresser && !teamHasBall) {
    // Intelligent pressing: close down opponent ball carrier or intercept loose ball
    targetX = ball.x - def.attackDir * 8;
    targetY = ball.y;
    const distToBall = hypot2(ball.x - player.x, ball.y - player.y);
    wantSprint = distToBall > 45 && player.stamina > 24;

    if (ballOwner && ballOwner.teamId !== player.teamId && distToBall < 44 && player.tackleCooldown <= 0) {
      const res = executeTacklePress(player, ball.x, ball.y, ball, playersById, stats);
      if (res.executed && audio) audio.playTackleThud(res.wonBall);
      return;
    }
  } else if (teamHasBall) {
    // Make penetrating runs into passing pockets without crowding ball carrier
    const distToOwner = ballOwner ? hypot2(player.x - ballOwner.x, player.y - ballOwner.y) : 300;
    if (distToOwner < 115 && ballOwner) {
      const awayX = (player.x - ballOwner.x) / Math.max(1, distToOwner);
      const awayY = (player.y - ballOwner.y) / Math.max(1, distToOwner);
      targetX = anchor.x + awayX * 65 + def.attackDir * 35;
      targetY = anchor.y + awayY * 55;
    } else if (player.role === 'FWD') {
      targetX = clamp(anchor.x + def.attackDir * 44, PITCH_RECT.left + 80, PITCH_RECT.right - 76);
      wantSprint = Math.abs(targetX - player.x) > 85 && player.stamina > 35;
    }
  } else {
    // Hold compact defensive shape between ball and own goal
    targetX = anchor.x * 0.72 + (ball.x - def.attackDir * 120) * 0.28;
    targetY = anchor.y * 0.76 + ball.y * 0.24;
  }

  targetX = clamp(targetX, PITCH_RECT.left + 38, PITCH_RECT.right - 38);
  targetY = clamp(targetY, PITCH_RECT.top + 32, PITCH_RECT.bottom - 32);

  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const dist = hypot2(dx, dy);
  if (dist > 10) {
    updatePlayerMovement(player, dx / dist, dy / dist, wantSprint, false, dt);
  } else {
    updatePlayerMovement(player, 0, 0, false, false, dt);
    player.facing = Math.atan2(ball.y - player.y, ball.x - player.x);
  }
}

export function stepOpponentAI(
  player,
  anchor,
  ball,
  players,
  playersById,
  isPresser,
  dt,
  rng,
  stats,
  audio,
) {
  const def = TEAM_DEFS[player.teamId];
  const hasBall = ball.ownerId === player.id;

  if (!hasBall) {
    stepTeammateSupportAI(player, anchor, ball, players, playersById, isPresser, dt, stats, audio);
    return;
  }

  player.pressing = false;
  player.aiDecisionCooldown = Math.max(0, player.aiDecisionCooldown - dt);

  const targetGoalX = def.targetGoalX;
  const goalDist = hypot2(targetGoalX - player.x, PITCH_RECT.centerY - player.y);

  // Measure nearest defender pressure
  let nearestOppDist = Infinity;
  let nearestOpp = null;
  for (const opp of players) {
    if (opp.teamId === player.teamId || opp.isGK) continue;
    const d = hypot2(opp.x - player.x, opp.y - player.y);
    if (d < nearestOppDist) {
      nearestOppDist = d;
      nearestOpp = opp;
    }
  }

  // 1. Shoot if inside striking range with clean sightline!
  if (goalDist < 315 && player.aiDecisionCooldown <= 0) {
    const cornerOffset = (player.y < PITCH_RECT.centerY ? 1 : -1) * (42 + rng() * 28);
    const aimX = targetGoalX - player.x;
    const aimY = PITCH_RECT.centerY + cornerOffset - player.y;
    const charge = clamp(0.45 + (goalDist / 360) * 0.44, 0.42, 0.92);
    const curve = (player.y < PITCH_RECT.centerY ? -1 : 1) * (0.4 + rng() * 0.55);
    launchRisingShot(ball, player, aimX, aimY, charge, curve);
    if (stats) {
      stats[player.teamId].shots += 1;
      stats[player.teamId].shotsOnTarget += 1;
    }
    if (audio) audio.playBallStrike(0.95);
    player.aiDecisionCooldown = 0.65;
    return;
  }

  // 2. Under pressure or open forward pass available -> crisp tactical pass
  const shouldPass =
    player.aiDecisionCooldown <= 0 &&
    (nearestOppDist < 88 || (goalDist > 290 && rng() < dt * 1.4));

  if (shouldPass) {
    const passOption = evaluatePassTarget(player, def.attackDir, (PITCH_RECT.centerY - player.y) * 0.002, players, true);
    if (passOption && passOption.score > 0.72) {
      kickPass(ball, player, passOption.leadX, passOption.leadY, 0.66);
      if (stats) stats[player.teamId].passesAttempted += 1;
      if (audio) audio.playBallStrike(0.62);
      player.aiDecisionCooldown = 0.45;
      return;
    }
  }

  // 3. Otherwise dribble creatively toward space & target goal
  let moveX = targetGoalX - player.x;
  let moveY = (PITCH_RECT.centerY + (player.slotIndex % 2 === 0 ? -75 : 75)) - player.y;
  if (nearestOpp && nearestOppDist < 120) {
    moveY += (player.y - nearestOpp.y) * 1.65;
  }
  const mag = Math.max(0.001, hypot2(moveX, moveY));
  const wantSprint = nearestOppDist > 95 && player.stamina > 36;
  updatePlayerMovement(player, moveX / mag, moveY / mag, wantSprint, true, dt);
}
