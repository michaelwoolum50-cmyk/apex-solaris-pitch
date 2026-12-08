import {
  FORMATION_ORDER,
  MATCH_RULES,
  PITCH_RECT,
  TEAM_IDS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  clamp,
  createSeededRng,
  hypot2,
} from './constants.js';
import { kickPass, launchRisingShot, stepBallPhysics3D } from './ball.js';
import {
  executeTacklePress,
  findNearestPlayerToPoint,
  resolvePlayerCollisions,
  tryAcquireLooseBall,
  updatePlayerMovement,
} from './player.js';
import {
  computeFormationAnchors,
  evaluatePassTarget,
  selectTeamPressers,
  stepGoalkeeperAI,
  stepOpponentAI,
  stepTeammateSupportAI,
} from './tactics.js';
import {
  createMatchState,
  getSimulatedClock,
  recordGoalEvent,
  resolveKickoffReset,
  stepMatchClock,
  triggerRestartSetPiece,
  updateNetRipples,
  updatePossessionStats,
} from './match.js';
import { createStadiumCrowd, triggerGoalRoar, triggerNearMissGasp, updateCrowdReaction } from './crowd.js';
import { createMatchAudio } from './audio.js';
import { createPitchRenderer } from './renderer.js';
import { createHudState, hitTestHudButton, renderHud } from './hud.js';
import { createInputController } from './input.js';
import { stageScreenshotScene } from './scenes.js';

export function createGameEngine(canvas, options = {}) {
  const ctx = canvas.getContext('2d');
  const audio = createMatchAudio();
  const renderer = createPitchRenderer();
  const hudState = createHudState();

  let rng = createSeededRng(options.seed ?? 2026);
  let match = createMatchState({ formationId: 'diamond', durationSec: 90, phase: 'title' });
  let crowd = createStadiumCrowd(options.seed ?? 2026);
  let timeSec = 0;

  const rebuildPlayerMap = () => new Map(match.players.map((p) => [p.id, p]));

  const syncCanvasAttributes = () => {
    const clock = getSimulatedClock(match);
    canvas.dataset.phase = match.phase;
    canvas.dataset.score = `${match.score.solaris}-${match.score.verdant}`;
    canvas.dataset.clock = clock.label;
    canvas.dataset.formation = match.formationId;
  };

  const resetMatch = (opts = {}) => {
    const nextSeed = opts.seed ?? 2026;
    rng = createSeededRng(nextSeed);
    match = createMatchState({
      formationId: opts.formationId ?? match.formationId,
      durationSec: opts.durationSec ?? match.durationSec,
      phase: opts.phase ?? 'kickoff',
    });
    crowd = createStadiumCrowd(nextSeed);
    resolveKickoffReset(match, opts.phase ?? 'kickoff');
    syncCanvasAttributes();
  };

  const startLiveMatch = () => {
    audio.unlock();
    resetMatch({
      formationId: match.formationId,
      durationSec: match.durationSec,
      phase: 'kickoff',
      seed: 2026,
    });
    audio.playRefereeWhistle(false);
  };

  const handleHudAction = (actionId) => {
    audio.unlock();
    if (actionId === 'start-match' || actionId === 'play-again' || actionId === 'restart-match') {
      startLiveMatch();
      return true;
    }
    if (actionId === 'toggle-mute') {
      audio.toggleMute();
      return true;
    }
    if (actionId === 'toggle-pause') {
      if (match.phase === 'playing') match.phase = 'paused';
      else if (match.phase === 'paused') match.phase = 'playing';
      syncCanvasAttributes();
      return true;
    }
    if (actionId.startsWith('formation:')) {
      const fid = actionId.slice('formation:'.length);
      if (FORMATION_ORDER.includes(fid)) {
        match.formationId = fid;
        if (match.phase === 'title') resolveKickoffReset(match, 'title');
        syncCanvasAttributes();
      }
      return true;
    }
    if (actionId.startsWith('duration:')) {
      const dur = Number(actionId.slice('duration:'.length));
      if (MATCH_RULES.durationOptions.includes(dur)) {
        match.durationSec = dur;
      }
      return true;
    }
    return false;
  };

  const input = createInputController(canvas, {
    onPointerHover(x, y) {
      const hit = hitTestHudButton(hudState, x, y);
      hudState.hoverId = hit ? hit.id : null;
      canvas.style.cursor = hit ? 'pointer' : match.phase === 'playing' ? 'crosshair' : 'default';
    },
    onCanvasClick(x, y) {
      const hit = hitTestHudButton(hudState, x, y);
      if (hit) {
        return handleHudAction(hit.id);
      }
      audio.unlock();
      return match.phase !== 'playing';
    },
    onTogglePause() {
      if (match.phase === 'playing') match.phase = 'paused';
      else if (match.phase === 'paused') match.phase = 'playing';
      syncCanvasAttributes();
    },
    onRestart() {
      if (match.phase !== 'title') startLiveMatch();
    },
    onToggleMute() {
      audio.toggleMute();
    },
    onSelectFormation(fid) {
      if (FORMATION_ORDER.includes(fid)) {
        match.formationId = fid;
        if (match.phase === 'title') resolveKickoffReset(match, 'title');
        syncCanvasAttributes();
      }
    },
    onConfirm() {
      if (match.phase === 'title' || match.phase === 'fulltime') {
        startLiveMatch();
      } else if (match.phase === 'paused') {
        match.phase = 'playing';
        syncCanvasAttributes();
      }
    },
  });

  const handleBallEvents = (events) => {
    for (const ev of events) {
      if (ev.type === 'goal') {
        recordGoalEvent(match, ev);
        triggerGoalRoar(crowd, ev.scoringTeam, ev.goalSide, Math.floor(timeSec * 1000) + 17);
        audio.playNetSwish();
        audio.playCrowdCheer(2.1);
        audio.playRefereeWhistle(false);
        syncCanvasAttributes();
      } else if (ev.type === 'post-hit' || ev.type === 'crossbar-hit') {
        audio.playPostClang();
        triggerNearMissGasp(crowd);
        match.cameraShake = Math.max(match.cameraShake, 4.5);
      } else if (ev.type === 'net-hit') {
        audio.playNetSwish();
      } else if (ev.type === 'out-touchline' || ev.type === 'out-endline') {
        if (ev.overBar) triggerNearMissGasp(crowd);
        triggerRestartSetPiece(match, ev);
      }
    }
  };

  const stepSimulation = (dt, autopilot = false, overrideIntent = null) => {
    timeSec += dt;
    const playersById = rebuildPlayerMap();

    updateNetRipples(match, dt);
    updateCrowdReaction(crowd, match.ball, dt);

    if (match.phase === 'title' || match.phase === 'paused' || match.phase === 'fulltime') {
      syncCanvasAttributes();
      return;
    }

    if (match.phase === 'kickoff') {
      match.phaseTimer -= dt;
      if (match.phaseTimer <= 0) {
        match.phase = 'playing';
        const kicker = match.players.find((p) => p.teamId === match.kickoffTeam && p.slotIndex === 4);
        if (kicker) {
          match.ball.ownerId = kicker.id;
          match.ball.lastTouchTeam = kicker.teamId;
          if (kicker.teamId === TEAM_IDS.SOLARIS) match.activePlayerId = kicker.id;
        }
      }
      syncCanvasAttributes();
      return;
    }

    if (match.phase === 'restart') {
      match.phaseTimer -= dt;
      if (match.phaseTimer <= 0) {
        match.phase = 'playing';
      }
      syncCanvasAttributes();
      return;
    }

    if (match.phase === 'goal') {
      // Keep ball physics stepping cleanly inside the rippling net during celebration!
      stepBallPhysics3D(match.ball, playersById, dt, match.netState);
      match.phaseTimer -= dt;
      if (match.phaseTimer <= 0) {
        if (match.elapsedSec >= match.durationSec) {
          match.phase = 'fulltime';
        } else {
          resolveKickoffReset(match, 'kickoff');
          audio.playRefereeWhistle(false);
        }
      }
      syncCanvasAttributes();
      return;
    }

    // --- LIVE PLAYING PHASE ---
    const ended = stepMatchClock(match, dt);
    if (ended) {
      audio.playRefereeWhistle(true);
      audio.playCrowdCheer(2.2);
      syncCanvasAttributes();
      return;
    }

    updatePossessionStats(match, playersById, dt);

    const intent = overrideIntent ?? input.readPlayerIntent();
    let activePlayer = playersById.get(match.activePlayerId);
    if (!activePlayer || activePlayer.teamId !== TEAM_IDS.SOLARIS || activePlayer.isGK) {
      activePlayer = findNearestPlayerToPoint(match.players, match.ball.x, match.ball.y, {
        teamId: TEAM_IDS.SOLARIS,
        excludeGK: true,
      });
      match.activePlayerId = activePlayer.id;
    }

    // Automatically select Solaris ball-carrier when a teammate receives a pass or intercepts!
    const ballOwner = match.ball.ownerId ? playersById.get(match.ball.ownerId) : null;
    if (ballOwner && ballOwner.teamId === TEAM_IDS.SOLARIS && !ballOwner.isGK) {
      activePlayer = ballOwner;
      match.activePlayerId = activePlayer.id;
    }

    const activeHasBall = match.ball.ownerId === activePlayer.id;
    const aimDx = intent.pointerMoved
      ? intent.aimX - activePlayer.x
      : Math.abs(intent.moveX) + Math.abs(intent.moveY) > 0.1
        ? intent.moveX
        : Math.cos(activePlayer.facing);
    const aimDy = intent.pointerMoved
      ? intent.aimY - activePlayer.y
      : Math.abs(intent.moveX) + Math.abs(intent.moveY) > 0.1
        ? intent.moveY
        : Math.sin(activePlayer.facing);

    // Update live pass lane preview
    match.passPreview = activeHasBall
      ? evaluatePassTarget(activePlayer, aimDx, aimDy, match.players, false)
      : null;

    // Player controls (unless running full AI autopilot)
    if (!autopilot) {
      updatePlayerMovement(
        activePlayer,
        intent.moveX,
        intent.moveY,
        intent.sprint,
        activeHasBall,
        dt,
      );

      if (activeHasBall) {
        // Charging a rising curved shot (Hold Right Click / Hold K)
        if (intent.shotCharging) {
          match.isChargingShot = true;
          match.shotCharge = clamp(
            match.shotCharge + dt / MATCH_RULES.shotChargeMaxSec,
            0,
            1,
          );
          activePlayer.facing = Math.atan2(aimDy, aimDx);
        } else if (match.isChargingShot || intent.shotReleased) {
          const charge = Math.max(0.28, match.shotCharge);
          const aimMag = Math.max(0.001, hypot2(aimDx, aimDy));
          const perpCurve =
            (intent.moveY * (aimDx / aimMag) - intent.moveX * (aimDy / aimMag)) * 0.95;
          launchRisingShot(match.ball, activePlayer, aimDx, aimDy, charge, perpCurve);
          match.stats.solaris.shots += 1;
          const aimGoalDeltaY =
            activePlayer.y + ((PITCH_RECT.right - activePlayer.x) / Math.max(20, aimDx)) * aimDy;
          if (aimDx > 0 && Math.abs(aimGoalDeltaY - PITCH_RECT.centerY) < 118) {
            match.stats.solaris.shotsOnTarget += 1;
          }
          audio.playBallStrike(0.7 + charge * 0.35);
          match.shotPowerEcho = charge;
          match.isChargingShot = false;
          match.shotCharge = 0;
        } else if (intent.passPressed) {
          const passTarget = match.passPreview;
          if (passTarget) {
            kickPass(match.ball, activePlayer, passTarget.leadX, passTarget.leadY, 0.68);
            match.activePlayerId = passTarget.player.isGK
              ? activePlayer.id
              : passTarget.player.id;
          } else {
            kickPass(match.ball, activePlayer, activePlayer.x + aimDx, activePlayer.y + aimDy, 0.64);
          }
          match.stats.solaris.passesAttempted += 1;
          audio.playBallStrike(0.6);
        }
      } else {
        match.isChargingShot = false;
        match.shotCharge = 0;

        // Off-the-ball: LMB/J switches to nearest defender to ball; Space executes lunge tackle + team press!
        if (intent.passPressed) {
          const nearest = findNearestPlayerToPoint(match.players, match.ball.x, match.ball.y, {
            teamId: TEAM_IDS.SOLARIS,
            excludeGK: true,
          });
          if (nearest) match.activePlayerId = nearest.id;
        }
        if (intent.tacklePressed) {
          const res = executeTacklePress(
            activePlayer,
            match.ball.x,
            match.ball.y,
            match.ball,
            playersById,
            match.stats,
          );
          if (res.executed) audio.playTackleThud(res.wonBall);
        }
      }
    }

    // Compute dynamic formation anchors & pressing assignments for both teams
    const solPoss = ballOwner?.teamId === TEAM_IDS.SOLARIS;
    const verPoss = ballOwner?.teamId === TEAM_IDS.VERDANT;
    const solAnchors = computeFormationAnchors(TEAM_IDS.SOLARIS, match.formationId, match.ball, solPoss);
    const verAnchors = computeFormationAnchors(TEAM_IDS.VERDANT, match.awayFormationId, match.ball, verPoss);

    const solPressers = selectTeamPressers(
      TEAM_IDS.SOLARIS,
      match.ball,
      match.players,
      autopilot ? null : activePlayer.id,
      autopilot ? !solPoss : intent.pressHold && !solPoss,
    );
    const verPressers = selectTeamPressers(
      TEAM_IDS.VERDANT,
      match.ball,
      match.players,
      null,
      !verPoss,
    );
    match.secondPresserIds = solPressers;

    // Step AI for all teammates, opponents, and goalkeepers
    for (const player of match.players) {
      if (player.isGK) {
        stepGoalkeeperAI(player, match.ball, match.players, dt, audio, match.stats);
        continue;
      }
      if (player.teamId === TEAM_IDS.SOLARIS) {
        if (!autopilot && player.id === activePlayer.id) continue;
        if (autopilot) {
          stepOpponentAI(
            player,
            solAnchors[player.slotIndex],
            match.ball,
            match.players,
            playersById,
            solPressers.has(player.id),
            dt,
            rng,
            match.stats,
            audio,
          );
        } else {
          stepTeammateSupportAI(
            player,
            solAnchors[player.slotIndex],
            match.ball,
            match.players,
            playersById,
            solPressers.has(player.id),
            dt,
            match.stats,
            audio,
          );
        }
      } else {
        stepOpponentAI(
          player,
          verAnchors[player.slotIndex],
          match.ball,
          match.players,
          playersById,
          verPressers.has(player.id),
          dt,
          rng,
          match.stats,
          audio,
        );
      }
    }

    resolvePlayerCollisions(match.players);

    // Step 3D ball physics & handle goal/post/out events
    const ballEvents = stepBallPhysics3D(match.ball, playersById, dt, match.netState);
    handleBallEvents(ballEvents);

    // Loose ball acquisition & diving goalkeeper saves
    if (match.phase === 'playing') {
      const acquire = tryAcquireLooseBall(match.players, match.ball, match.stats);
      if (acquire?.type === 'gk-save') {
        audio.playBallStrike(0.75);
        triggerNearMissGasp(crowd);
      } else if (acquire?.type === 'control' && acquire.player.teamId === TEAM_IDS.SOLARIS && !acquire.player.isGK) {
        match.activePlayerId = acquire.player.id;
      }
    }

    syncCanvasAttributes();
  };

  const render = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(WORLD_WIDTH * dpr);
    const targetH = Math.round(WORLD_HEIGHT * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderer.renderFrame(ctx, match, crowd, input.pointer, timeSec);
    renderHud(ctx, match, hudState, audio.isMuted(), timeSec);
  };

  return {
    get match() {
      return match;
    },
    get crowd() {
      return crowd;
    },
    resetMatch,
    startLiveMatch,
    stepSimulation,
    syncCanvasAttributes,
    render,
    destroy() {
      input.destroy();
    },
  };
}

export function startSolarisPitch() {
  const canvas = document.getElementById('pitch-canvas');
  if (!canvas) return null;

  const params = new URLSearchParams(window.location.search);
  const shotMode = params.get('shot');
  const seedParam = Number(params.get('seed'));
  const seed = Number.isFinite(seedParam) && seedParam > 0 ? Math.floor(seedParam) : 2026;

  const engine = createGameEngine(canvas, { seed });

  if (shotMode && ['match', 'kickoff', 'goal', 'fulltime'].includes(shotMode)) {
    stageScreenshotScene(engine, shotMode, seed);
    engine.syncCanvasAttributes();
    engine.render();
    canvas.dataset.shotReady = shotMode;
    return engine;
  }

  let lastTs = performance.now();
  const frame = (now) => {
    const dt = clamp((now - lastTs) / 1000, 0.001, 0.05);
    lastTs = now;
    engine.stepSimulation(dt, false);
    engine.render();
    requestAnimationFrame(frame);
  };

  engine.render();
  requestAnimationFrame(frame);
  return engine;
}

if (typeof document !== 'undefined') {
  startSolarisPitch();
}
