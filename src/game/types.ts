export const SPRITE_SCALE = 1.5;
export const SCREEN_W = 336;
export const SCREEN_H = 432;
export const PLAYFIELD_TOP = 36;
export const PLAYFIELD_BOTTOM = 396;
export const PLAYER_Y = 378;
export const PLAYER_SPEED = 156;
export const PLAYER_MIN_X_SINGLE = 18;
export const PLAYER_MAX_X_SINGLE = SCREEN_W - 18;
export const PLAYER_MIN_X_DUAL = 30;
export const PLAYER_MAX_X_DUAL = SCREEN_W - 30;
export const DUAL_OFFSET = 12;

export const HIGH_SCORE_STORAGE_KEY = 'galactic81-arcade-high';

export const SCORE_TABLE = {
  beeFormation: 50,
  beeDive: 100,
  butterflyFormation: 80,
  butterflyDive: 160,
  bossFormation: 150,
  bossDiveSolo: 400,
  bossDive1Escort: 800,
  bossDive2Escorts: 1600,
  capturedRogue: 1000,
  challengeHit: 100,
  challengePerfect: 10000,
  morphScorpion: 1000,
  morphStingray: 2000,
  morphFlagship: 3000,
} as const;

export type GameMode =
  | 'ATTRACT_TITLE'
  | 'ATTRACT_CAST'
  | 'ATTRACT_DEMO'
  | 'STAGE_INTRO'
  | 'PLAYING'
  | 'FIGHTER_CAPTURE'
  | 'FIGHTER_RESCUE'
  | 'CHALLENGE_RESULT'
  | 'PAUSED'
  | 'GAME_OVER';

export type EnemyType =
  | 'boss'
  | 'butterfly'
  | 'bee'
  | 'scorpion'
  | 'stingray'
  | 'galboss'
  | 'captured';

export type EnemyState =
  | 'wait'
  | 'enter'
  | 'formation'
  | 'dive'
  | 'beamDive'
  | 'beaming'
  | 'returning'
  | 'morphFlash'
  | 'capturedFly';

export interface Vec2 {
  x: number;
  y: number;
}

export interface SamplePoint {
  x: number;
  y: number;
  angle: number; // radians, 0 = up (-Y), clockwise positive
  t: number;
}

export interface Enemy {
  id: number;
  type: EnemyType;
  baseType: 'boss' | 'butterfly' | 'bee';
  row: number;
  col: number;
  slotX: number; // home X at zero breathing
  slotY: number; // home Y at zero breathing
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  hp: number;
  state: EnemyState;
  enterWave: number; // 0..4
  enterDelay: number;
  enterPath: SamplePoint[];
  enterT: number;
  enterDuration: number;
  divePath: SamplePoint[];
  diveT: number;
  diveDuration: number;
  diveLoopCount: number;
  angle16: number; // 0..15 quantized (22.5 deg steps, 0 = facing up)
  wingPhase: number;
  fireTimers: number[];
  hasFired: boolean;
  escortBossId: number | null;
  escortSlot: number; // -1 left, +1 right, 0 none
  escortAliveCount: number;
  escortKills: number;
  hasCaptive: boolean;
  morphGroupId: number | null;
  morphFlashTimer: number;
  morphKind: 'scorpion' | 'stingray' | 'galboss' | null;
  beamPhase: 'expand' | 'active' | 'retract';
  beamTimer: number;
  returnStartX: number;
  returnStartY: number;
  returnT: number;
  challengeWave: number;
  isChallenge: boolean;
}

export interface PlayerShot {
  x: number;
  y: number;
  vy: number;
  pairId: number;
}

export interface EnemyBomb {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface Explosion {
  x: number;
  y: number;
  timer: number;
  duration: number;
  isPlayer: boolean;
}

export interface ScorePopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  duration: number;
}

export interface Star {
  x: number;
  y: number;
  speed: number;
  color: string;
  blinkRate: number;
  phase: number;
  size: number;
}

export interface MorphGroup {
  id: number;
  kind: 'scorpion' | 'stingray' | 'galboss';
  total: number;
  alive: number;
  killed: number;
  lastX: number;
  lastY: number;
}

export interface EngineSnapshot {
  mode: GameMode;
  score: number;
  highScore: number;
  stage: number;
  lives: number;
  credits: number;
  dual: boolean;
  muted: boolean;
  autoFire: boolean;
  isChallenge: boolean;
}
