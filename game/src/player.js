import {
  BALL_PHYSICS,
  FORMATIONS,
  PITCH_RECT,
  PLAYER_PHYSICS,
  STAMINA_RULES,
  TEAM_DEFS,
  clamp,
  hypot2,
} from './constants.js';

export function anchorToPitchPosition(anchor, teamId, kickoff = false) {
  const def = TEAM_DEFS[teamId];
  const halfSpan = PITCH_RECT.width * 0.5;
  let normX = anchor.x;
  if (kickoff) {
    // Keep entire squad strictly on own half for kickoff
    normX = Math.min(anchor.x * 0.62, 0.45);
  }
  const x =
    def.attackDir === 1
      ? PITCH_RECT.left + normX * PITCH_RECT.width
      : PITCH_RECT.right - normX * PITCH_RECT.width;
  const y = PITCH_RECT.centerY + anchor.y * (PITCH_RECT.height * 0.44);
  return {
    x: clamp(x, PITCH_RECT.left + 26, PITCH_RECT.right - 26),
    y: clamp(y, PITCH_RECT.top + 32, PITCH_RECT.bottom - 32),
    homeOffsetX: halfSpan,
  };
}

export function createSquad(teamId, formationId = 'diamond', kickoff = true) {
  const def = TEAM_DEFS[teamId];
  const formation = FORMATIONS[formationId] ?? FORMATIONS.diamond;
  return def.roster.map((slot, index) => {
    const pos = anchorToPitchPosition(formation.anchors[index], teamId, kickoff);
    const isForwardKickoff = kickoff && index === 4;
    const startX = isForwardKickoff ? PITCH_RECT.centerX - def.attackDir * 28 : pos.x;
    const startY = isForwardKickoff ? PITCH_RECT.centerY + (teamId === 'solaris' ? -4 : 4) : pos.y;
    return {
      id: `${teamId}-${slot.number}`,
      teamId,
      slotIndex: index,
      number: slot.number,
      name: slot.name,
      role: slot.role,
      isGK: slot.role === 'GK',
      skin: slot.skin,
      hair: slot.hair,
      x: startX,
      y: startY,
      vx: 0,
      vy: 0,
      facing: def.attackDir === 1 ? 0 : Math.PI,
      stamina: STAMINA_RULES.max,
      sprinting: false,
      pressing: false,
      tackleTimer: 0,
      tackleCooldown: 0,
      stunTimer: 0,
      kickAnim: 0,
      diveTimer: 0,
      diveDirY: 0,
      stridePhase: index * 1.3,
      aiDecisionCooldown: 0,
    };
  });
}

export function consumeSprintStamina(player, dt) {
  player.stamina = Math.max(0, player.stamina - STAMINA_RULES.sprintDrainPerSec * dt);
  player.sprinting = player.stamina > 2;
}

export function recoverStamina(player, isMoving, dt) {
  const rate = isMoving ? STAMINA_RULES.jogRecoverPerSec : STAMINA_RULES.idleRecoverPerSec;
  player.stamina = Math.min(STAMINA_RULES.max, player.stamina + rate * dt);
  player.sprinting = false;
}

export function updatePlayerMovement(player, moveX, moveY, wantSprint, hasBall, dt) {
  if (player.tackleCooldown > 0) player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);
  if (player.kickAnim > 0) player.kickAnim = Math.max(0, player.kickAnim - dt);
  if (player.stunTimer > 0) player.stunTimer = Math.max(0, player.stunTimer - dt);
  if (player.diveTimer > 0) player.diveTimer = Math.max(0, player.diveTimer - dt);

  if (player.tackleTimer > 0) {
    player.tackleTimer = Math.max(0, player.tackleTimer - dt);
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.vx *= Math.exp(-3.4 * dt);
    player.vy *= Math.exp(-3.4 * dt);
    clampPlayerToPitch(player);
    return;
  }

  if (player.diveTimer > 0) {
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.vx *= Math.exp(-4.5 * dt);
    player.vy *= Math.exp(-4.5 * dt);
    clampPlayerToPitch(player);
    return;
  }

  const inputMag = hypot2(moveX, moveY);
  const isMoving = inputMag > 0.08 && player.stunTimer <= 0;

  const canSprint = wantSprint && isMoving && player.stamina > 4;
  if (canSprint) {
    consumeSprintStamina(player, dt);
  } else {
    recoverStamina(player, isMoving, dt);
  }

  let topSpeed = player.isGK ? PLAYER_PHYSICS.gkSpeed : PLAYER_PHYSICS.baseSpeed;
  if (canSprint) topSpeed *= PLAYER_PHYSICS.sprintMultiplier;
  if (hasBall) topSpeed *= PLAYER_PHYSICS.dribbleSpeedFactor;
  if (player.stamina < STAMINA_RULES.exhaustedThreshold) {
    topSpeed *= STAMINA_RULES.exhaustedSpeedPenalty;
  }
  if (player.stunTimer > 0) {
    topSpeed *= 0.45;
  }

  if (isMoving) {
    const nx = moveX / inputMag;
    const ny = moveY / inputMag;
    const desiredVx = nx * topSpeed;
    const desiredVy = ny * topSpeed;
    const blend = Math.min(1, (PLAYER_PHYSICS.accel * dt) / Math.max(120, topSpeed));
    player.vx += (desiredVx - player.vx) * blend;
    player.vy += (desiredVy - player.vy) * blend;
    player.facing = Math.atan2(ny, nx);
  } else {
    const drag = Math.exp(-PLAYER_PHYSICS.friction * dt);
    player.vx *= drag;
    player.vy *= drag;
    if (hypot2(player.vx, player.vy) < 4) {
      player.vx = 0;
      player.vy = 0;
    }
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;
  clampPlayerToPitch(player);

  const speed = hypot2(player.vx, player.vy);
  if (speed > 18) {
    player.stridePhase += (speed * dt) * 0.082;
  }
}

export function clampPlayerToPitch(player) {
  const pad = player.isGK ? 14 : 18;
  player.x = clamp(player.x, PITCH_RECT.left + pad, PITCH_RECT.right - pad);
  player.y = clamp(player.y, PITCH_RECT.top + pad, PITCH_RECT.bottom - pad);
}

export function executeTacklePress(player, targetX, targetY, ball, playersById, stats) {
  if (player.tackleCooldown > 0 || player.tackleTimer > 0 || player.stunTimer > 0) {
    return { executed: false, wonBall: false };
  }
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const dist = Math.max(0.001, hypot2(dx, dy));
  const nx = dx / dist;
  const ny = dy / dist;

  player.facing = Math.atan2(ny, nx);
  player.vx = nx * PLAYER_PHYSICS.tackleSpeed;
  player.vy = ny * PLAYER_PHYSICS.tackleSpeed;
  player.tackleTimer = PLAYER_PHYSICS.tackleDuration;
  player.tackleCooldown = PLAYER_PHYSICS.tackleCooldown;
  player.stamina = Math.max(0, player.stamina - STAMINA_RULES.tackleCost);

  const distToBall = hypot2(ball.x - player.x, ball.y - player.y);
  let wonBall = false;
  if (distToBall <= PLAYER_PHYSICS.tackleReach + 18 && ball.z <= 22) {
    if (ball.ownerId && ball.ownerId !== player.id) {
      const prevOwner = playersById.get(ball.ownerId);
      if (prevOwner && prevOwner.teamId !== player.teamId) {
        prevOwner.stunTimer = PLAYER_PHYSICS.stunDuration;
        wonBall = true;
        if (stats) stats[player.teamId].pressRecoveries += 1;
      }
    } else if (!ball.ownerId) {
      wonBall = true;
    }

    if (wonBall) {
      ball.ownerId = player.id;
      ball.lastTouchTeam = player.teamId;
      ball.lastTouchPlayerId = player.id;
      ball.lastTouchName = player.name;
      ball.lastTouchNumber = player.number;
      ball.pickupCooldown = 0.24;
      ball.z = 0;
      ball.vz = 0;
    }
  }

  return { executed: true, wonBall };
}

export function resolvePlayerCollisions(players) {
  const minDist = PLAYER_PHYSICS.radius * 1.9;
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = hypot2(dx, dy);
      if (dist > 0.001 && dist < minDist) {
        const push = (minDist - dist) * 0.5;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        clampPlayerToPitch(a);
        clampPlayerToPitch(b);
      }
    }
  }
}

export function findNearestPlayerToPoint(players, x, y, options = {}) {
  let best = null;
  let bestDist = Infinity;
  for (const player of players) {
    if (options.teamId && player.teamId !== options.teamId) continue;
    if (options.excludeId && player.id === options.excludeId) continue;
    if (options.excludeGK && player.isGK) continue;
    const d = hypot2(player.x - x, player.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}

export function tryAcquireLooseBall(players, ball, stats) {
  if (ball.ownerId !== null || ball.pickupCooldown > 0 || ball.inGoalSide !== null) return null;
  let winner = null;
  let bestScore = Infinity;

  for (const player of players) {
    if (player.stunTimer > 0) continue;
    const maxReachZ = player.isGK ? 38 : 22;
    if (ball.z > maxReachZ) continue;
    const dist = hypot2(ball.x - player.x, ball.y - player.y);
    const controlRad = player.isGK ? BALL_PHYSICS.controlRadius + 10 : BALL_PHYSICS.controlRadius;
    if (dist <= controlRad) {
      const score = dist - (player.tackleTimer > 0 ? 10 : 0);
      if (score < bestScore) {
        bestScore = score;
        winner = player;
      }
    }
  }

  if (winner) {
    const ballSpeed = hypot2(ball.vx, ball.vy);
    // Goalkeeper diving parry on fierce rising shots!
    if (winner.isGK && ballSpeed > 490 && ball.lastTouchTeam !== winner.teamId) {
      const deflectDir = TEAM_DEFS[winner.teamId].attackDir;
      ball.vx = deflectDir * (260 + ballSpeed * 0.28);
      ball.vy = (ball.y < PITCH_RECT.centerY ? -1 : 1) * (170 + Math.abs(ball.vy) * 0.35);
      ball.vz = 95;
      ball.pickupCooldown = 0.25;
      ball.lastTouchTeam = winner.teamId;
      ball.lastTouchPlayerId = winner.id;
      ball.lastTouchName = winner.name;
      ball.lastTouchNumber = winner.number;
      winner.diveTimer = 0.32;
      if (stats) stats[winner.teamId].saves += 1;
      return { type: 'gk-save', player: winner };
    }

    // Track pass completion if teammate received pass
    if (stats && ball.lastTouchTeam === winner.teamId && ball.lastTouchPlayerId !== winner.id) {
      stats[winner.teamId].passesCompleted += 1;
    } else if (stats && ball.lastTouchTeam && ball.lastTouchTeam !== winner.teamId && winner.pressing) {
      stats[winner.teamId].pressRecoveries += 1;
    }

    ball.ownerId = winner.id;
    ball.lastTouchTeam = winner.teamId;
    ball.lastTouchPlayerId = winner.id;
    ball.lastTouchName = winner.name;
    ball.lastTouchNumber = winner.number;
    ball.z = 0;
    ball.vz = 0;
    ball.spin = 0;
    return { type: 'control', player: winner };
  }
  return null;
}
