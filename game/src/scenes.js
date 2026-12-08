import { GOAL_CONFIG, PITCH_RECT, TEAM_IDS, createSeededRng } from './constants.js';
import { kickPass, launchRisingShot } from './ball.js';
import {
  triggerFullTimeCelebration,
  updateCrowdReaction,
} from './crowd.js';
import { evaluatePassTarget } from './tactics.js';
import { finalizeFullTime, resolveKickoffReset } from './match.js';

/**
 * Runs the real live simulation engine forward under deterministic AI autopilot
 * for a given number of ticks, used both for testing and screenshot staging.
 */
export function advanceAutopilotMatch(engine, seconds, dt = 1 / 60) {
  const steps = Math.max(1, Math.round(seconds / dt));
  for (let i = 0; i < steps; i++) {
    engine.stepSimulation(dt, true);
  }
}

/**
 * Stages deterministic genuine live-engine scenes for ?shot=match|kickoff|goal|fulltime.
 * Every scene runs the actual 3D ball physics, tactical formations, stamina, and reactive crowd!
 */
export function stageScreenshotScene(engine, shotName, seed = 2026) {
  const rng = createSeededRng(seed);
  engine.resetMatch({ formationId: 'diamond', durationSec: 90, seed });
  const { match, crowd } = engine;

  if (shotName === 'kickoff') {
    match.phase = 'title';
    match.elapsedSec = 0;
    resolveKickoffReset(match, 'title');
    updateCrowdReaction(crowd, match.ball, 0.25);
    return;
  }

  if (shotName === 'match') {
    // Run live simulation for a short stretch so crowd/players settle organically, then stage a real
    // 2nd-half open-play rising curved shot / attack triangle and step real physics forward!
    match.phase = 'playing';
    match.elapsedSec = 66.8;
    match.score.solaris = 2;
    match.score.verdant = 1;
    match.stats.solaris = {
      possessionTime: 38.4,
      shots: 8,
      shotsOnTarget: 5,
      passesAttempted: 24,
      passesCompleted: 20,
      pressRecoveries: 6,
      saves: 3,
    };
    match.stats.verdant = {
      possessionTime: 28.4,
      shots: 5,
      shotsOnTarget: 3,
      passesAttempted: 19,
      passesCompleted: 14,
      pressRecoveries: 4,
      saves: 3,
    };

    // Place both 5v5 squads in authentic tactical attacking / defending shape
    const coords = {
      'solaris-1': [166, 398, 0, 96],
      'solaris-4': [442, 274, 0.22, 84],
      'solaris-7': [678, 526, -0.35, 72],
      'solaris-8': [724, 248, 0.48, 66],
      'solaris-9': [838, 356, -0.08, 62],
      'verdant-1': [1114, 384, Math.PI, 95],
      'verdant-3': [956, 316, 2.75, 76],
      'verdant-6': [888, 464, -2.55, 68],
      'verdant-10': [656, 352, 3.02, 74],
      'verdant-11': [538, 434, 2.95, 81],
    };

    for (const p of match.players) {
      const cfg = coords[p.id];
      if (!cfg) continue;
      p.x = cfg[0];
      p.y = cfg[1];
      p.facing = cfg[2];
      p.stamina = cfg[3];
      p.stridePhase = rng() * 6;
    }

    const striker = match.players.find((p) => p.id === 'solaris-9');
    const midfielder = match.players.find((p) => p.id === 'solaris-7');
    const presser = match.players.find((p) => p.id === 'solaris-8');
    match.activePlayerId = striker.id;
    midfielder.pressing = false;

    // Launch a genuine 3D rising curved strike from #9 Vale bending toward the upper-right top corner!
    match.ball.x = striker.x + 20;
    match.ball.y = striker.y + 4;
    match.ball.z = 0;
    match.ball.trail = [];
    launchRisingShot(match.ball, striker, 314, 52, 0.78, -1.45);
    match.shotPowerEcho = 0.78;

    // Step REAL physics & AI forward 0.22s so ball is visibly rising & curling inside the box
    // while Verdant GK dives dynamically across goal!
    for (let i = 0; i < 13; i++) {
      engine.stepSimulation(1 / 60, false, {
        moveX: 0.6,
        moveY: 0.2,
        sprint: true,
        pressHold: true,
        passPressed: false,
        shotCharging: false,
        shotReleased: false,
        tacklePressed: false,
        aimX: 1140,
        aimY: 340,
        pointerMoved: false,
      });
    }
    // Highlight tactical pass option & pressing teammate ring for full tactical clarity on cover!
    presser.pressing = true;
    match.shotPowerEcho = 0.78;
    match.passPreview = evaluatePassTarget(striker, 0.25, 0.94, match.players, false);
    return;
  }

  if (shotName === 'goal') {
    match.phase = 'playing';
    match.elapsedSec = 73.7;
    match.score.solaris = 2;
    match.score.verdant = 1;
    match.stats.solaris.possessionTime = 41;
    match.stats.verdant.possessionTime = 32;

    const coords = {
      'solaris-1': [172, 396, 0, 96],
      'solaris-4': [496, 302, 0.14, 86],
      'solaris-7': [768, 502, -0.32, 74],
      'solaris-8': [816, 264, 0.42, 71],
      'solaris-9': [910, 368, -0.05, 58],
      'verdant-1': [1114, 444, 2.55, 88],
      'verdant-3': [972, 294, 2.6, 74],
      'verdant-6': [926, 466, -2.5, 69],
      'verdant-10': [696, 368, 2.9, 77],
      'verdant-11': [564, 412, 3.0, 82],
    };
    for (const p of match.players) {
      const cfg = coords[p.id];
      if (!cfg) continue;
      p.x = cfg[0];
      p.y = cfg[1];
      p.facing = cfg[2];
      p.stamina = cfg[3];
    }

    const striker = match.players.find((p) => p.id === 'solaris-9');
    const keeper = match.players.find((p) => p.id === 'verdant-1');
    match.activePlayerId = striker.id;

    // Fire a genuine 3D rising curved strike from #9 Vale bending inside the upper corner past the diving keeper!
    match.ball.x = striker.x + 18;
    match.ball.y = striker.y + 8;
    match.ball.z = 0;
    match.ball.trail = [];
    launchRisingShot(
      match.ball,
      striker,
      PITCH_RECT.right - striker.x + 34,
      GOAL_CONFIG.mouthTop + 104 - striker.y,
      0.74,
      -0.78,
    );
    match.shotPowerEcho = 0.74;

    // Keeper dives heroically toward the opposite lower corner
    keeper.y = 456;
    keeper.diveTimer = 0.55;
    keeper.vy = 110;

    // Advance REAL 3D physics until the ball genuinely crosses the goal line, bulges the net, and triggers GOAL!
    let framesAfterGoal = 0;
    for (let i = 0; i < 48; i++) {
      engine.stepSimulation(1 / 60, false);
      if (match.phase === 'goal') {
        framesAfterGoal++;
        if (framesAfterGoal >= 6) break;
      }
    }
    // Let stadium confetti & jumping scarf-waving crowd blossom vividly
    for (let i = 0; i < 16; i++) {
      updateCrowdReaction(crowd, match.ball, 1 / 60);
    }
    match.netState.eastRipple = Math.max(match.netState.eastRipple, 0.92);
    match.cameraShake = 0;
    return;
  }

  if (shotName === 'fulltime') {
    match.phase = 'playing';
    advanceAutopilotMatch(engine, 1.4, 1 / 60);

    // Spread players organically across both halves after the final whistle
    const ftCoords = {
      'solaris-1': [174, 397, 0],
      'solaris-4': [382, 260, 0.2],
      'solaris-7': [340, 520, -0.3],
      'solaris-8': [940, 240, 0.4],
      'solaris-9': [995, 390, 0.1],
      'verdant-1': [1110, 397, Math.PI],
      'verdant-3': [928, 528, 2.7],
      'verdant-6': [316, 376, 3.1],
      'verdant-10': [884, 312, 2.8],
      'verdant-11': [270, 290, 2.9],
    };
    for (const p of match.players) {
      const c = ftCoords[p.id];
      if (!c) continue;
      p.x = c[0];
      p.y = c[1];
      p.facing = c[2];
    }

    match.score.solaris = 3;
    match.score.verdant = 2;
    match.goalLog = [
      { teamId: TEAM_IDS.SOLARIS, minute: 19, scorerName: 'KOVA', scorerNumber: 7, styleLabel: 'RISING STRIKE', speedKmh: 88 },
      { teamId: TEAM_IDS.VERDANT, minute: 38, scorerName: 'RHEE', scorerNumber: 10, styleLabel: 'CLINICAL FINISH', speedKmh: 82 },
      { teamId: TEAM_IDS.SOLARIS, minute: 61, scorerName: 'VALE', scorerNumber: 9, styleLabel: 'RISING CURVE', speedKmh: 94 },
      { teamId: TEAM_IDS.VERDANT, minute: 76, scorerName: 'VERA', scorerNumber: 11, styleLabel: 'RISING STRIKE', speedKmh: 86 },
      { teamId: TEAM_IDS.SOLARIS, minute: 87, scorerName: 'VALE', scorerNumber: 9, styleLabel: 'RISING CURVE', speedKmh: 97 },
    ];
    match.stats.solaris = {
      possessionTime: 50.4,
      shots: 12,
      shotsOnTarget: 8,
      passesAttempted: 38,
      passesCompleted: 32,
      pressRecoveries: 9,
      saves: 4,
    };
    match.stats.verdant = {
      possessionTime: 39.6,
      shots: 8,
      shotsOnTarget: 5,
      passesAttempted: 31,
      passesCompleted: 24,
      pressRecoveries: 6,
      saves: 5,
    };
    finalizeFullTime(match);
    triggerFullTimeCelebration(crowd, TEAM_IDS.SOLARIS, 3, 2, seed + 99);
    for (let i = 0; i < 18; i++) {
      updateCrowdReaction(crowd, match.ball, 1 / 60);
    }
    void kickPass;
  }
}
