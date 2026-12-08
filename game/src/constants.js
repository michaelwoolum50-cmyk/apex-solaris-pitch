export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 800;

export const PITCH_RECT = Object.freeze({
  left: 128,
  right: 1152,
  top: 108,
  bottom: 686,
  width: 1024,
  height: 578,
  centerX: 640,
  centerY: 397,
  penaltyWidth: 158,
  penaltyHeight: 356,
  goalAreaWidth: 62,
  goalAreaHeight: 224,
  penaltySpotOffset: 112,
  penaltyArcRadius: 76,
  centerCircleRadius: 82,
  cornerArcRadius: 24,
  stripeCount: 12,
});

export const GOAL_CONFIG = Object.freeze({
  mouthHalfWidth: 92,
  mouthTop: 305,
  mouthBottom: 489,
  mouthWidth: 184,
  depth: 40,
  postRadius: 6,
  crossbarHeight: 48,
  netColumns: 9,
  netRows: 12,
});

export const TEAM_IDS = Object.freeze({
  SOLARIS: 'solaris',
  VERDANT: 'verdant',
});

export const TEAM_DEFS = Object.freeze({
  solaris: {
    id: 'solaris',
    name: 'SOLARIS FC',
    shortName: 'SOL',
    attackDir: 1,
    homeGoalX: PITCH_RECT.left,
    targetGoalX: PITCH_RECT.right,
    primary: '#ffbe2e',
    secondary: '#111d36',
    accent: '#fff3c4',
    numberColor: '#0e172a',
    gkPrimary: '#2ee67a',
    gkSecondary: '#111d36',
    gkGloves: '#ffffff',
    crowdColors: ['#ffbe2e', '#f59e0b', '#1b2e52', '#ffe082', '#ffffff'],
    roster: [
      { number: 1, name: 'SOLANO', role: 'GK', skin: '#e8ba98', hair: '#1d1b1a' },
      { number: 4, name: 'MARQUEZ', role: 'DEF', skin: '#c88c66', hair: '#181412' },
      { number: 7, name: 'KOVA', role: 'MID', skin: '#f1caa8', hair: '#4a311e' },
      { number: 8, name: 'DIALLO', role: 'MID', skin: '#7e4f34', hair: '#121010' },
      { number: 9, name: 'VALE', role: 'FWD', skin: '#deb08a', hair: '#2a1c12' },
    ],
  },
  verdant: {
    id: 'verdant',
    name: 'VERDANT ATHLETIC',
    shortName: 'VER',
    attackDir: -1,
    homeGoalX: PITCH_RECT.right,
    targetGoalX: PITCH_RECT.left,
    primary: '#23dcff',
    secondary: '#c81d4e',
    accent: '#d8fbff',
    numberColor: '#091a29',
    gkPrimary: '#b84dff',
    gkSecondary: '#1a1033',
    gkGloves: '#ffe347',
    crowdColors: ['#23dcff', '#06b6d4', '#c81d4e', '#f43f5e', '#e2f9ff'],
    roster: [
      { number: 1, name: 'LIND', role: 'GK', skin: '#f2ccb0', hair: '#8f6939' },
      { number: 3, name: 'OKORO', role: 'DEF', skin: '#7a4b31', hair: '#141212' },
      { number: 6, name: 'SATO', role: 'MID', skin: '#eac29e', hair: '#17171c' },
      { number: 10, name: 'RHEE', role: 'MID', skin: '#e5bc96', hair: '#1e1c21' },
      { number: 11, name: 'VERA', role: 'FWD', skin: '#cf9570', hair: '#2e1e15' },
    ],
  },
});

export const FORMATIONS = Object.freeze({
  diamond: {
    id: 'diamond',
    label: '2-1-1 DIAMOND',
    subtitle: 'Balanced passing triangles',
    // Normalized coords relative to attacking direction: x in [0..1] own goal -> opponent goal, y in [-1..1] top -> bottom
    anchors: [
      { x: 0.045, y: 0.0 },
      { x: 0.24, y: -0.44 },
      { x: 0.44, y: 0.44 },
      { x: 0.52, y: -0.18 },
      { x: 0.72, y: 0.06 },
    ],
  },
  press: {
    id: 'press',
    label: '1-2-1 PRESS',
    subtitle: 'High midfield gegenpress',
    anchors: [
      { x: 0.045, y: 0.0 },
      { x: 0.22, y: 0.0 },
      { x: 0.50, y: -0.52 },
      { x: 0.50, y: 0.52 },
      { x: 0.77, y: 0.0 },
    ],
  },
  counter: {
    id: 'counter',
    label: '2-0-2 COUNTER',
    subtitle: 'Direct wide wing runners',
    anchors: [
      { x: 0.045, y: 0.0 },
      { x: 0.23, y: -0.34 },
      { x: 0.23, y: 0.34 },
      { x: 0.67, y: -0.46 },
      { x: 0.67, y: 0.46 },
    ],
  },
});

export const FORMATION_ORDER = Object.freeze(['diamond', 'press', 'counter']);

export const BALL_PHYSICS = Object.freeze({
  radius: 8.5,
  gravity: 490,
  groundDrag: 1.62,
  airDrag: 0.34,
  bounceRestitution: 0.56,
  postRestitution: 0.72,
  magnusFactor: 0.96,
  spinDecay: 1.4,
  passSpeedMin: 430,
  passSpeedMax: 650,
  shotSpeedMin: 560,
  shotSpeedMax: 910,
  shotLoftMin: 98,
  shotLoftMax: 196,
  dribbleDistance: 21,
  controlRadius: 27,
  maxTrailPoints: 30,
});

export const PLAYER_PHYSICS = Object.freeze({
  radius: 17.5,
  baseSpeed: 214,
  sprintMultiplier: 1.38,
  dribbleSpeedFactor: 0.91,
  gkSpeed: 224,
  accel: 1320,
  friction: 10.5,
  tackleSpeed: 390,
  tackleDuration: 0.24,
  tackleCooldown: 0.82,
  tackleReach: 34,
  stunDuration: 0.42,
});

export const STAMINA_RULES = Object.freeze({
  max: 100,
  sprintDrainPerSec: 27,
  tackleCost: 14,
  idleRecoverPerSec: 22,
  jogRecoverPerSec: 11,
  exhaustedThreshold: 18,
  exhaustedSpeedPenalty: 0.82,
});

export const MATCH_RULES = Object.freeze({
  defaultDurationSec: 90,
  durationOptions: [90, 120],
  simulatedMinutes: 90,
  goalCelebrationSec: 2.5,
  kickoffFreezeSec: 0.55,
  restartDelaySec: 0.65,
  shotChargeMaxSec: 0.85,
});

export function createSeededRng(seed = 2026) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function hypot2(dx, dy) {
  return Math.sqrt(dx * dx + dy * dy);
}
