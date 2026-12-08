import { BALL_PHYSICS, GOAL_CONFIG, PITCH_RECT, TEAM_IDS, clamp, hypot2 } from './constants.js';

export function createBall() {
  return {
    x: PITCH_RECT.centerX,
    y: PITCH_RECT.centerY,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0,
    rollAngle: 0,
    rollAxisX: 1,
    rollAxisY: 0,
    ownerId: null,
    lastTouchTeam: null,
    lastTouchPlayerId: null,
    lastTouchName: '',
    lastTouchNumber: 0,
    lastShotKind: 'pass',
    lastShotSpeedKmh: 0,
    pickupCooldown: 0,
    trail: [],
    inGoalSide: null,
  };
}

export function resetBallToSpot(ball, x, y, z = 0) {
  ball.x = x;
  ball.y = y;
  ball.z = z;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.spin = 0;
  ball.ownerId = null;
  ball.pickupCooldown = 0.12;
  ball.trail = [];
  ball.inGoalSide = null;
}

export function kickPass(ball, passer, targetX, targetY, power = 0.65) {
  const dx = targetX - ball.x;
  const dy = targetY - ball.y;
  const dist = Math.max(1, hypot2(dx, dy));
  const nx = dx / dist;
  const ny = dy / dist;
  const adaptivePower = clamp((dist / 360) * 0.72 + power * 0.38, 0.25, 1);
  const speed =
    BALL_PHYSICS.passSpeedMin +
    (BALL_PHYSICS.passSpeedMax - BALL_PHYSICS.passSpeedMin) * adaptivePower;

  ball.ownerId = null;
  ball.pickupCooldown = 0.14;
  ball.vx = nx * speed;
  ball.vy = ny * speed;
  // Crisp driven passes lift slightly off the grass when long
  ball.vz = dist > 260 ? 64 + adaptivePower * 48 : 16;
  ball.spin = clamp((passer.vy * nx - passer.vx * ny) * 0.0028, -0.7, 0.7);
  ball.lastTouchTeam = passer.teamId;
  ball.lastTouchPlayerId = passer.id;
  ball.lastTouchName = passer.name;
  ball.lastTouchNumber = passer.number;
  ball.lastShotKind = dist > 250 ? 'loft-pass' : 'pass';
  ball.lastShotSpeedKmh = Math.round(speed * 0.115);
  ball.inGoalSide = null;
  passer.kickAnim = 0.22;
}

export function launchRisingShot(ball, shooter, dirX, dirY, charge, curveInput = 0) {
  const mag = Math.max(0.001, hypot2(dirX, dirY));
  const nx = dirX / mag;
  const ny = dirY / mag;
  const clampedCharge = clamp(charge, 0.12, 1);
  const staminaFactor = shooter.stamina < 18 ? 0.86 : 1;
  const speed =
    (BALL_PHYSICS.shotSpeedMin +
      (BALL_PHYSICS.shotSpeedMax - BALL_PHYSICS.shotSpeedMin) * clampedCharge) *
    staminaFactor;
  const loft =
    (BALL_PHYSICS.shotLoftMin +
      (BALL_PHYSICS.shotLoftMax - BALL_PHYSICS.shotLoftMin) * Math.pow(clampedCharge, 0.88)) *
    staminaFactor;

  const lateralVel = shooter.vy * nx - shooter.vx * ny;
  const spin = clamp(curveInput * 2.1 + lateralVel * 0.0046, -2.9, 2.9);

  ball.ownerId = null;
  ball.pickupCooldown = 0.18;
  ball.vx = nx * speed;
  ball.vy = ny * speed;
  ball.vz = loft;
  ball.spin = spin;
  ball.lastTouchTeam = shooter.teamId;
  ball.lastTouchPlayerId = shooter.id;
  ball.lastTouchName = shooter.name;
  ball.lastTouchNumber = shooter.number;
  ball.lastShotKind = Math.abs(spin) > 0.75 ? 'rising-curve' : 'rising-drive';
  ball.lastShotSpeedKmh = Math.round(speed * 0.118);
  ball.inGoalSide = null;
  shooter.kickAnim = 0.28;
}

export function computeBallTrajectoryTrail(ball) {
  const speed = hypot2(ball.vx, ball.vy);
  if (speed < 90 && ball.z < 2) {
    if (ball.trail.length > 0) ball.trail.shift();
    return;
  }
  ball.trail.push({
    x: ball.x,
    y: ball.y,
    z: ball.z,
    team: ball.lastTouchTeam,
    kind: ball.lastShotKind,
    speed,
  });
  while (ball.trail.length > BALL_PHYSICS.maxTrailPoints) {
    ball.trail.shift();
  }
}

export function checkGoalLineCrossing(ball) {
  if (ball.inGoalSide !== null) return null;
  const inMouthY =
    ball.y > GOAL_CONFIG.mouthTop + BALL_PHYSICS.radius * 0.35 &&
    ball.y < GOAL_CONFIG.mouthBottom - BALL_PHYSICS.radius * 0.35;
  const underBar = ball.z <= GOAL_CONFIG.crossbarHeight - 1.5;

  if (inMouthY && underBar) {
    if (ball.x - BALL_PHYSICS.radius > PITCH_RECT.right) {
      ball.inGoalSide = 'east';
      return {
        scoringTeam: TEAM_IDS.SOLARIS,
        concedingTeam: TEAM_IDS.VERDANT,
        goalSide: 'east',
        impactY: ball.y,
        impactZ: ball.z,
      };
    }
    if (ball.x + BALL_PHYSICS.radius < PITCH_RECT.left) {
      ball.inGoalSide = 'west';
      return {
        scoringTeam: TEAM_IDS.VERDANT,
        concedingTeam: TEAM_IDS.SOLARIS,
        goalSide: 'west',
        impactY: ball.y,
        impactZ: ball.z,
      };
    }
  }
  return null;
}

function resolveGoalPostCollisions(ball, events) {
  const posts = [
    { x: PITCH_RECT.left, y: GOAL_CONFIG.mouthTop },
    { x: PITCH_RECT.left, y: GOAL_CONFIG.mouthBottom },
    { x: PITCH_RECT.right, y: GOAL_CONFIG.mouthTop },
    { x: PITCH_RECT.right, y: GOAL_CONFIG.mouthBottom },
  ];
  const minDist = BALL_PHYSICS.radius + GOAL_CONFIG.postRadius;

  for (const post of posts) {
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const dist = hypot2(dx, dy);
    if (dist > 0.001 && dist < minDist && ball.z <= GOAL_CONFIG.crossbarHeight + 6) {
      const nx = dx / dist;
      const ny = dy / dist;
      ball.x = post.x + nx * minDist;
      ball.y = post.y + ny * minDist;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx = (ball.vx - 2 * dot * nx) * BALL_PHYSICS.postRestitution;
        ball.vy = (ball.vy - 2 * dot * ny) * BALL_PHYSICS.postRestitution;
        events.push({ type: 'post-hit', x: post.x, y: post.y, z: ball.z });
      }
    }
  }

  // Crossbar check at goal lines
  const inMouthY = ball.y >= GOAL_CONFIG.mouthTop && ball.y <= GOAL_CONFIG.mouthBottom;
  if (inMouthY && Math.abs(ball.z - GOAL_CONFIG.crossbarHeight) < 5.5) {
    const nearWest = Math.abs(ball.x - PITCH_RECT.left) < BALL_PHYSICS.radius + 4;
    const nearEast = Math.abs(ball.x - PITCH_RECT.right) < BALL_PHYSICS.radius + 4;
    if (nearWest || nearEast) {
      ball.vx = -ball.vx * 0.58;
      ball.vz = Math.abs(ball.vz) * 0.45 + 65;
      ball.x = nearWest
        ? PITCH_RECT.left + BALL_PHYSICS.radius + 5
        : PITCH_RECT.right - BALL_PHYSICS.radius - 5;
      events.push({ type: 'crossbar-hit', x: ball.x, y: ball.y, z: GOAL_CONFIG.crossbarHeight });
    }
  }
}

export function stepBallPhysics3D(ball, playersById, dt, netState) {
  const events = [];
  if (ball.pickupCooldown > 0) {
    ball.pickupCooldown = Math.max(0, ball.pickupCooldown - dt);
  }

  if (ball.ownerId !== null) {
    const owner = playersById.get(ball.ownerId);
    if (owner) {
      const targetX = owner.x + Math.cos(owner.facing) * BALL_PHYSICS.dribbleDistance;
      const targetY = owner.y + Math.sin(owner.facing) * BALL_PHYSICS.dribbleDistance;
      const follow = Math.min(1, dt * 22);
      const prevX = ball.x;
      const prevY = ball.y;
      ball.x += (targetX - ball.x) * follow;
      ball.y += (targetY - ball.y) * follow;
      ball.z = Math.max(0, ball.z - dt * 60);
      ball.vx = (ball.x - prevX) / Math.max(dt, 0.001);
      ball.vy = (ball.y - prevY) / Math.max(dt, 0.001);
      ball.vz = 0;
      ball.spin *= 0.85;
      const moveDist = hypot2(ball.x - prevX, ball.y - prevY);
      ball.rollAngle += moveDist / BALL_PHYSICS.radius;
      if (moveDist > 0.1) {
        ball.rollAxisX = (ball.x - prevX) / moveDist;
        ball.rollAxisY = (ball.y - prevY) / moveDist;
      }
      computeBallTrajectoryTrail(ball);
      return events;
    }
    ball.ownerId = null;
  }

  // Magnus lateral curve when airborne or driven with spin
  const horizSpeed = hypot2(ball.vx, ball.vy);
  if (horizSpeed > 35 && Math.abs(ball.spin) > 0.02) {
    const airBoost = ball.z > 2 ? 1.15 : 0.42;
    const perpX = -ball.vy / horizSpeed;
    const perpY = ball.vx / horizSpeed;
    const curveAccel = ball.spin * BALL_PHYSICS.magnusFactor * horizSpeed * airBoost;
    ball.vx += perpX * curveAccel * dt;
    ball.vy += perpY * curveAccel * dt;
    ball.spin *= Math.exp(-BALL_PHYSICS.spinDecay * dt);
  }

  // Advance 3D position
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  // Vertical gravity & turf bounce
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= BALL_PHYSICS.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 42) {
        ball.vz = -ball.vz * BALL_PHYSICS.bounceRestitution;
        ball.vx *= 0.91;
        ball.vy *= 0.91;
        events.push({ type: 'bounce', intensity: clamp(Math.abs(ball.vz) / 220, 0.15, 1) });
      } else {
        ball.vz = 0;
      }
    }
  }

  // Aerodynamic or turf drag
  const drag = ball.z > 1 ? BALL_PHYSICS.airDrag : BALL_PHYSICS.groundDrag;
  const decay = Math.exp(-drag * dt);
  ball.vx *= decay;
  ball.vy *= decay;
  if (hypot2(ball.vx, ball.vy) < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }

  const stepSpeed = hypot2(ball.vx, ball.vy);
  ball.rollAngle += (stepSpeed * dt) / BALL_PHYSICS.radius;
  if (stepSpeed > 4) {
    ball.rollAxisX = ball.vx / stepSpeed;
    ball.rollAxisY = ball.vy / stepSpeed;
  }

  // Inside goal net pocket containment & net bulge physics
  if (ball.inGoalSide === 'east') {
    const backX = PITCH_RECT.right + GOAL_CONFIG.depth - BALL_PHYSICS.radius;
    if (ball.x > backX) {
      ball.x = backX;
      ball.vx = -Math.abs(ball.vx) * 0.24;
      ball.vy *= 0.45;
      ball.vz *= 0.35;
      if (netState) {
        netState.eastRipple = Math.max(netState.eastRipple, 1.0);
        netState.eastImpactY = clamp(ball.y, GOAL_CONFIG.mouthTop + 12, GOAL_CONFIG.mouthBottom - 12);
      }
      events.push({ type: 'net-hit', side: 'east' });
    }
    if (ball.y < GOAL_CONFIG.mouthTop + BALL_PHYSICS.radius) {
      ball.y = GOAL_CONFIG.mouthTop + BALL_PHYSICS.radius;
      ball.vy = Math.abs(ball.vy) * 0.25;
    } else if (ball.y > GOAL_CONFIG.mouthBottom - BALL_PHYSICS.radius) {
      ball.y = GOAL_CONFIG.mouthBottom - BALL_PHYSICS.radius;
      ball.vy = -Math.abs(ball.vy) * 0.25;
    }
    computeBallTrajectoryTrail(ball);
    return events;
  }

  if (ball.inGoalSide === 'west') {
    const backX = PITCH_RECT.left - GOAL_CONFIG.depth + BALL_PHYSICS.radius;
    if (ball.x < backX) {
      ball.x = backX;
      ball.vx = Math.abs(ball.vx) * 0.24;
      ball.vy *= 0.45;
      ball.vz *= 0.35;
      if (netState) {
        netState.westRipple = Math.max(netState.westRipple, 1.0);
        netState.westImpactY = clamp(ball.y, GOAL_CONFIG.mouthTop + 12, GOAL_CONFIG.mouthBottom - 12);
      }
      events.push({ type: 'net-hit', side: 'west' });
    }
    if (ball.y < GOAL_CONFIG.mouthTop + BALL_PHYSICS.radius) {
      ball.y = GOAL_CONFIG.mouthTop + BALL_PHYSICS.radius;
      ball.vy = Math.abs(ball.vy) * 0.25;
    } else if (ball.y > GOAL_CONFIG.mouthBottom - BALL_PHYSICS.radius) {
      ball.y = GOAL_CONFIG.mouthBottom - BALL_PHYSICS.radius;
      ball.vy = -Math.abs(ball.vy) * 0.25;
    }
    computeBallTrajectoryTrail(ball);
    return events;
  }

  resolveGoalPostCollisions(ball, events);

  // Check goal line crossing BEFORE out-of-bounds checks
  const goalEvent = checkGoalLineCrossing(ball);
  if (goalEvent) {
    if (netState) {
      if (goalEvent.goalSide === 'east') {
        netState.eastRipple = 1.0;
        netState.eastImpactY = clamp(goalEvent.impactY, GOAL_CONFIG.mouthTop + 16, GOAL_CONFIG.mouthBottom - 16);
      } else {
        netState.westRipple = 1.0;
        netState.westImpactY = clamp(goalEvent.impactY, GOAL_CONFIG.mouthTop + 16, GOAL_CONFIG.mouthBottom - 16);
      }
    }
    events.push({ type: 'goal', ...goalEvent });
    computeBallTrajectoryTrail(ball);
    return events;
  }

  // Touchlines (North / South out-of-bounds -> throw-in restart)
  if (ball.y < PITCH_RECT.top - BALL_PHYSICS.radius) {
    events.push({
      type: 'out-touchline',
      x: clamp(ball.x, PITCH_RECT.left + 40, PITCH_RECT.right - 40),
      y: PITCH_RECT.top + 8,
    });
  } else if (ball.y > PITCH_RECT.bottom + BALL_PHYSICS.radius) {
    events.push({
      type: 'out-touchline',
      x: clamp(ball.x, PITCH_RECT.left + 40, PITCH_RECT.right - 40),
      y: PITCH_RECT.bottom - 8,
    });
  } else if (ball.x < PITCH_RECT.left - BALL_PHYSICS.radius || ball.x > PITCH_RECT.right + BALL_PHYSICS.radius) {
    const inMouth = ball.y >= GOAL_CONFIG.mouthTop && ball.y <= GOAL_CONFIG.mouthBottom;
    if (!inMouth || ball.z > GOAL_CONFIG.crossbarHeight - 1.5) {
      events.push({
        type: 'out-endline',
        side: ball.x < PITCH_RECT.left ? 'west' : 'east',
        y: ball.y,
        overBar: inMouth && ball.z > GOAL_CONFIG.crossbarHeight - 1.5,
      });
    }
  }

  computeBallTrajectoryTrail(ball);
  return events;
}
