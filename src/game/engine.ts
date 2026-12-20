import { ArcadeAudio } from './audio';
import {
  buildBeamDivePath,
  buildBeeDivePath,
  buildBossDivePath,
  buildButterflyDivePath,
  buildChallengeWavePath,
  buildEntryPath,
  buildMorphDivePath,
  samplePathAt,
} from './paths';
import {
  angleToQuantized16,
  drawEnemySprite,
  drawFighterSprite,
  getSpriteAtlas,
  SpriteAtlas,
} from './sprites';
import {
  DUAL_OFFSET,
  Enemy,
  EnemyBomb,
  EnemyType,
  EngineSnapshot,
  Explosion,
  GameMode,
  HIGH_SCORE_STORAGE_KEY,
  MorphGroup,
  PLAYER_MAX_X_DUAL,
  PLAYER_MAX_X_SINGLE,
  PLAYER_MIN_X_DUAL,
  PLAYER_MIN_X_SINGLE,
  PLAYER_SPEED,
  PLAYER_Y,
  PlayerShot,
  SCORE_TABLE,
  ScorePopup,
  SCREEN_H,
  SCREEN_W,
  Star,
} from './types';

const FIXED_DT = 1 / 60;
const RENDER_SCALE = 2; // HiDPI crisp backing store (672x864)
const FORMATION_CENTER_X = SCREEN_W / 2;
const COL_SPACING = 25.5;
const ROW_BASE_Y = 78;
const ROW_SPACING = 24;
const RAPID_FIRE_COOLDOWN = 0.128; // midpoint between original 0.16s and fast 0.095s
const MAX_ACTIVE_SHOT_PAIRS = 4; // midpoint between original 2 and fast 6

interface InputState {
  left: boolean;
  right: boolean;
  fire: boolean;
}

interface TractorBeam {
  bossId: number;
  x: number;
  y: number;
  phase: 'expand' | 'active' | 'retract';
  timer: number;
  waveOffset: number;
}

interface CaptureSequence {
  bossId: number;
  timer: number;
  shipStartX: number;
  shipY: number;
  spinAngle: number;
  stage: 'pull' | 'docked';
}

interface RescueSequence {
  shipX: number;
  shipY: number;
  angle: number;
  stage: 'descend' | 'align' | 'dock';
  timer: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Shockwave {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  maxRadius: number;
  color: string;
}

export class GalacticEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private atlas: SpriteAtlas;
  private audio: ArcadeAudio;
  private onSnapshot: (snap: EngineSnapshot) => void;

  private rafId: number | null = null;
  private lastTime = 0;
  private accumulator = 0;

  private mode: GameMode = 'ATTRACT_TITLE';
  private prevModeBeforePause: GameMode = 'PLAYING';
  private modeTimer = 0;

  private score = 0;
  private highScore = 0;
  private stage = 1;
  private lives = 3;
  private credits = 0;
  private extraLifeThresholds = [20000, 70000];
  private nextExtraRepeat = 140000;

  private shipX = FORMATION_CENTER_X;
  private dual = false;
  private hasCapturedShip = false;
  private capturedBossId: number | null = null;
  private invulnTimer = 0;
  private playerRespawnTimer = 0;
  private playerHidden = false;
  private shotCooldown = 0;
  private shotPairCounter = 0;
  private fireHeldLastFrame = false;
  private pendingFireTap = false;

  private shotsFired = 0;
  private hits = 0;
  private challengeHits = 0;
  private challengeDisplayHits = 0;
  private challengeTickTimer = 0;

  private enemies: Enemy[] = [];
  private nextEnemyId = 1;
  private shots: PlayerShot[] = [];
  private bombs: EnemyBomb[] = [];
  private explosions: Explosion[] = [];
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private popups: ScorePopup[] = [];
  private stars: Star[] = [];
  private beam: TractorBeam | null = null;
  private captureSeq: CaptureSequence | null = null;
  private rescueSeq: RescueSequence | null = null;
  private morphGroups: Map<number, MorphGroup> = new Map();
  private nextMorphGroupId = 1;

  private clock = 0;
  private starSpeedMult = 1;
  private formationPhase = 0;
  private formationReady = false;
  private attackTimer = 1.4;
  private morphTimer = 11;
  private stageClearTimer = 0;
  private heartbeatTimer = 0;
  private shakeTimer = 0;
  private bannerText = '';
  private bannerSub = '';
  private bannerColor = '#4be8ff';
  private bannerTimer = 0;

  private input: InputState = { left: false, right: false, fire: false };
  private autoFire = true;
  private targetX: number | null = null;
  private demoAiFireTimer = 0;
  private demoAiTargetX = FORMATION_CENTER_X;
  private castPreviewClock = 0;

  constructor(canvas: HTMLCanvasElement, onSnapshot: (snap: EngineSnapshot) => void) {
    this.canvas = canvas;
    this.canvas.width = SCREEN_W * RENDER_SCALE;
    this.canvas.height = SCREEN_H * RENDER_SCALE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D context');
    this.ctx = ctx;
    this.ctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
    this.atlas = getSpriteAtlas();
    this.audio = new ArcadeAudio();
    this.onSnapshot = onSnapshot;

    try {
      const saved = Number(localStorage.getItem(HIGH_SCORE_STORAGE_KEY));
      if (Number.isFinite(saved) && saved > 0) this.highScore = saved;
    } catch {
      // Ignore storage errors
    }

    this.initStars();
    this.emitSnapshot();
  }

  private initStars(): void {
    const colors = [
      '#ff4242',
      '#4be8ff',
      '#ffe252',
      '#48ff8a',
      '#d8e2ff',
      '#ff70c8',
      '#58a2ff',
    ];
    this.stars = [];
    for (let i = 0; i < 90; i++) {
      const layer = i % 3;
      this.stars.push({
        x: Math.random() * SCREEN_W,
        y: Math.random() * SCREEN_H,
        speed: layer === 0 ? 21 : layer === 1 ? 39 : 66,
        color: colors[i % colors.length],
        blinkRate: 2 + (i % 5) * 0.9,
        phase: Math.random() * Math.PI * 2,
        size: layer === 2 ? 2 : 1,
      });
    }
  }

  start(): void {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const loop = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.accumulator += rawDt;

      while (this.accumulator >= FIXED_DT) {
        this.step(FIXED_DT);
        this.accumulator -= FIXED_DT;
      }

      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.audio.stopBeam();
  }

  setInput(patch: Partial<InputState>): void {
    if (patch.left || patch.right) {
      // Yield touch-drag positioning immediately when keyboard or directional button is pressed
      this.targetX = null;
    }
    if (patch.fire && !this.input.fire && this.mode === 'PLAYING') {
      this.pendingFireTap = true;
    }
    this.input = { ...this.input, ...patch };
  }

  setTargetX(x: number | null): void {
    if (x === null || !Number.isFinite(x)) {
      this.targetX = null;
      return;
    }
    this.audio.unlock();
    this.targetX = x;
  }

  toggleAutoFire(): void {
    this.autoFire = !this.autoFire;
    this.emitSnapshot();
  }

  insertCoin(): void {
    this.audio.playCoin();
    this.credits = Math.min(99, this.credits + 1);
    this.emitSnapshot();
  }

  toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitSnapshot();
  }

  togglePause(): void {
    if (
      this.mode === 'PLAYING' ||
      this.mode === 'STAGE_INTRO' ||
      this.mode === 'CHALLENGE_RESULT' ||
      this.mode === 'FIGHTER_CAPTURE' ||
      this.mode === 'FIGHTER_RESCUE'
    ) {
      this.prevModeBeforePause = this.mode;
      this.mode = 'PAUSED';
      this.audio.stopBeam();
      this.emitSnapshot();
    } else if (this.mode === 'PAUSED') {
      this.mode = this.prevModeBeforePause;
      if (this.beam && (this.mode === 'PLAYING' || this.mode === 'FIGHTER_RESCUE')) {
        this.audio.startBeam();
      }
      this.emitSnapshot();
    }
  }

  startGame(): void {
    this.audio.unlock();
    if (this.mode === 'PAUSED') {
      this.togglePause();
      return;
    }
    if (this.credits > 0) {
      this.credits--;
    } else {
      // Convenient auto-insert when starting directly
      this.audio.playCoin();
    }

    this.score = 0;
    this.stage = 1;
    this.lives = 3;
    this.extraLifeThresholds = [20000, 70000];
    this.nextExtraRepeat = 140000;
    this.dual = false;
    this.hasCapturedShip = false;
    this.capturedBossId = null;
    this.shipX = FORMATION_CENTER_X;
    this.targetX = null;
    this.invulnTimer = 2.0;
    this.playerRespawnTimer = 0;
    this.playerHidden = false;
    this.shotCooldown = 0;
    this.fireHeldLastFrame = false;
    this.pendingFireTap = false;
    this.shotsFired = 0;
    this.hits = 0;
    this.shots = [];
    this.bombs = [];
    this.explosions = [];
    this.particles = [];
    this.shockwaves = [];
    this.popups = [];
    this.beam = null;
    this.captureSeq = null;
    this.rescueSeq = null;
    this.morphGroups.clear();

    this.beginStage(1, true);
    this.emitSnapshot();
  }

  private isChallengeStage(stageNum: number): boolean {
    return stageNum >= 3 && (stageNum - 3) % 4 === 0;
  }

  private beginStage(stageNum: number, playOpeningTheme: boolean, isDemo = false): void {
    this.stage = stageNum;
    this.enemies = [];
    this.shots = [];
    this.bombs = [];
    this.beam = null;
    this.captureSeq = null;
    this.rescueSeq = null;
    this.morphGroups.clear();
    this.formationPhase = 0;
    this.formationReady = false;
    this.stageClearTimer = 0;
    this.attackTimer = 1.6;
    this.morphTimer = Math.max(7.5, 12.5 - stageNum * 0.35);
    this.challengeHits = 0;
    this.challengeDisplayHits = 0;
    this.challengeTickTimer = 0;
    this.heartbeatTimer = 0.5;
    this.starSpeedMult = 1.45;
    this.audio.stopBeam();

    const isChallenge = !isDemo && this.isChallengeStage(stageNum);

    if (isChallenge) {
      this.spawnChallengingStage(stageNum);
    } else {
      this.spawnRegularStage();
    }

    if (isDemo) {
      this.mode = 'ATTRACT_DEMO';
      this.modeTimer = 0;
      this.playerHidden = false;
      this.invulnTimer = 0;
      this.shipX = FORMATION_CENTER_X;
      this.dual = false;
    } else {
      this.mode = 'STAGE_INTRO';
      this.modeTimer = playOpeningTheme ? 2.85 : isChallenge ? 2.1 : 1.7;
      if (playOpeningTheme) {
        this.audio.playStartTheme();
        this.setBanner('PLAYER 1', 'READY', '#4be8ff', 2.6);
      } else if (isChallenge) {
        this.audio.playChallengeIntro();
        this.setBanner('CHALLENGING STAGE', '', '#4be8ff', 2.0);
      } else {
        this.audio.playStageFlag();
        this.setBanner(`STAGE ${stageNum}`, 'READY', '#4be8ff', 1.6);
      }
    }

    this.emitSnapshot();
  }

  private slotCoords(row: number, col: number): { x: number; y: number } {
    return {
      x: FORMATION_CENTER_X + (col - 4.5) * COL_SPACING,
      y: ROW_BASE_Y + row * ROW_SPACING,
    };
  }

  private spawnRegularStage(): void {
    // 40 authentic enemies arranged into 5 waves of 8
    interface SlotDef {
      row: number;
      col: number;
      type: 'boss' | 'butterfly' | 'bee';
      wave: number;
      fromLeft: boolean;
      orderInWave: number;
    }

    const slots: SlotDef[] = [];

    // Wave 0 (top cross swoop): 4 center butterflies + 4 center bees
    const w0: [number, number, 'butterfly' | 'bee', boolean][] = [
      [1, 4, 'butterfly', true],
      [1, 5, 'butterfly', false],
      [2, 4, 'butterfly', true],
      [2, 5, 'butterfly', false],
      [3, 4, 'bee', true],
      [3, 5, 'bee', false],
      [4, 4, 'bee', true],
      [4, 5, 'bee', false],
    ];
    w0.forEach(([r, c, t, left], i) => {
      slots.push({ row: r, col: c, type: t, wave: 0, fromLeft: left, orderInWave: Math.floor(i / 2) });
    });

    // Wave 1 (lower-left loop): 4 bosses + 4 left butterflies
    const w1: [number, number, 'boss' | 'butterfly'][] = [
      [0, 3, 'boss'],
      [1, 3, 'butterfly'],
      [0, 4, 'boss'],
      [2, 3, 'butterfly'],
      [0, 5, 'boss'],
      [1, 2, 'butterfly'],
      [0, 6, 'boss'],
      [2, 2, 'butterfly'],
    ];
    w1.forEach(([r, c, t], i) => {
      slots.push({ row: r, col: c, type: t, wave: 1, fromLeft: true, orderInWave: i });
    });

    // Wave 2 (lower-right loop): 4 right butterflies + 4 inner bees
    const w2: [number, number, 'butterfly' | 'bee'][] = [
      [1, 6, 'butterfly'],
      [2, 6, 'butterfly'],
      [1, 7, 'butterfly'],
      [2, 7, 'butterfly'],
      [3, 3, 'bee'],
      [4, 3, 'bee'],
      [3, 6, 'bee'],
      [4, 6, 'bee'],
    ];
    w2.forEach(([r, c, t], i) => {
      slots.push({ row: r, col: c, type: t, wave: 2, fromLeft: false, orderInWave: i });
    });

    // Wave 3 (high left sweep): remaining bees + outer left butterflies
    const w3: [number, number, 'butterfly' | 'bee'][] = [
      [1, 1, 'butterfly'],
      [2, 1, 'butterfly'],
      [3, 2, 'bee'],
      [4, 2, 'bee'],
      [3, 1, 'bee'],
      [4, 1, 'bee'],
      [3, 0, 'bee'],
      [4, 0, 'bee'],
    ];
    w3.forEach(([r, c, t], i) => {
      slots.push({ row: r, col: c, type: t, wave: 3, fromLeft: true, orderInWave: i });
    });

    // Wave 4 (high right sweep): remaining outer right butterflies + bees
    const w4: [number, number, 'butterfly' | 'bee'][] = [
      [1, 8, 'butterfly'],
      [2, 8, 'butterfly'],
      [3, 7, 'bee'],
      [4, 7, 'bee'],
      [3, 8, 'bee'],
      [4, 8, 'bee'],
      [3, 9, 'bee'],
      [4, 9, 'bee'],
    ];
    w4.forEach(([r, c, t], i) => {
      slots.push({ row: r, col: c, type: t, wave: 4, fromLeft: false, orderInWave: i });
    });

    const waveBaseDelay = [0.25, 2.05, 3.85, 5.65, 7.45];

    for (const s of slots) {
      const { x, y } = this.slotCoords(s.row, s.col);
      const path = buildEntryPath(s.wave, s.fromLeft, x, y);
      const start = path[0];
      this.enemies.push({
        id: this.nextEnemyId++,
        type: s.type,
        baseType: s.type,
        row: s.row,
        col: s.col,
        slotX: x,
        slotY: y,
        x: start.x,
        y: start.y,
        prevX: start.x,
        prevY: start.y,
        hp: s.type === 'boss' ? 2 : 1,
        state: 'wait',
        enterWave: s.wave,
        enterDelay: waveBaseDelay[s.wave] + s.orderInWave * 0.16,
        enterPath: path,
        enterT: 0,
        enterDuration: s.wave === 0 ? 1.55 : 1.75,
        divePath: [],
        diveT: 0,
        diveDuration: 2.2,
        diveLoopCount: 0,
        angle16: angleToQuantized16(start.angle),
        wingPhase: Math.random() * 2,
        fireTimers: [],
        hasFired: false,
        escortBossId: null,
        escortSlot: 0,
        escortAliveCount: 0,
        escortKills: 0,
        hasCaptive: false,
        morphGroupId: null,
        morphFlashTimer: 0,
        morphKind: null,
        beamPhase: 'expand',
        beamTimer: 0,
        returnStartX: x,
        returnStartY: y,
        returnT: 0,
        challengeWave: -1,
        isChallenge: false,
      });
    }
  }

  private spawnChallengingStage(stageNum: number): void {
    const cycle = Math.floor((stageNum - 3) / 4);
    const waveTypes: EnemyType[][] = [
      ['bee', 'butterfly', 'bee', 'butterfly', 'bee'],
      ['bee', 'scorpion', 'butterfly', 'scorpion', 'bee'],
      ['stingray', 'butterfly', 'stingray', 'scorpion', 'stingray'],
      ['galboss', 'scorpion', 'stingray', 'galboss', 'stingray'],
    ];
    const palette = waveTypes[Math.min(waveTypes.length - 1, cycle)];

    for (let wave = 0; wave < 5; wave++) {
      const fromLeft = wave % 2 === 0;
      const eType = palette[wave];
      const baseType: 'boss' | 'butterfly' | 'bee' =
        eType === 'boss' ? 'boss' : eType === 'butterfly' ? 'butterfly' : 'bee';

      for (let i = 0; i < 8; i++) {
        const path = buildChallengeWavePath(stageNum, wave, fromLeft);
        const start = path[0];
        this.enemies.push({
          id: this.nextEnemyId++,
          type: eType,
          baseType,
          row: wave,
          col: i,
          slotX: start.x,
          slotY: start.y,
          x: start.x,
          y: start.y,
          prevX: start.x,
          prevY: start.y,
          hp: 1,
          state: 'wait',
          enterWave: wave,
          enterDelay: 0.35 + wave * 2.55 + i * 0.17,
          enterPath: path,
          enterT: 0,
          enterDuration: 2.35,
          divePath: [],
          diveT: 0,
          diveDuration: 2.35,
          diveLoopCount: 0,
          angle16: angleToQuantized16(start.angle),
          wingPhase: i * 0.25,
          fireTimers: [],
          hasFired: false,
          escortBossId: null,
          escortSlot: 0,
          escortAliveCount: 0,
          escortKills: 0,
          hasCaptive: false,
          morphGroupId: null,
          morphFlashTimer: 0,
          morphKind: null,
          beamPhase: 'expand',
          beamTimer: 0,
          returnStartX: start.x,
          returnStartY: start.y,
          returnT: 0,
          challengeWave: wave,
          isChallenge: true,
        });
      }
    }
  }

  private setBanner(main: string, sub: string, color: string, duration: number): void {
    this.bannerText = main;
    this.bannerSub = sub;
    this.bannerColor = color;
    this.bannerTimer = duration;
  }

  private addScore(pts: number, popupX?: number, popupY?: number, popupColor = '#ffe038'): void {
    if (this.mode === 'ATTRACT_DEMO') return;
    this.score += pts;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      try {
        localStorage.setItem(HIGH_SCORE_STORAGE_KEY, String(this.highScore));
      } catch {
        // Ignore storage error
      }
    }

    if (popupX !== undefined && popupY !== undefined) {
      this.popups.push({
        x: Math.max(21, Math.min(SCREEN_W - 21, popupX)),
        y: Math.max(45, Math.min(SCREEN_H - 42, popupY)),
        text: String(pts),
        color: popupColor,
        timer: 0,
        duration: 0.9,
      });
    }

    // Extra fighter checks: 20,000, 70,000, then every 70,000
    if (this.extraLifeThresholds.length > 0 && this.score >= this.extraLifeThresholds[0]) {
      this.extraLifeThresholds.shift();
      this.grantExtraLife();
    } else if (this.extraLifeThresholds.length === 0 && this.score >= this.nextExtraRepeat) {
      this.nextExtraRepeat += 70000;
      this.grantExtraLife();
    }

    this.emitSnapshot();
  }

  private grantExtraLife(): void {
    this.lives = Math.min(8, this.lives + 1);
    this.audio.playExtraLife();
    this.setBanner('1UP', '', '#ffe038', 1.2);
  }

  private emitSnapshot(): void {
    this.onSnapshot({
      mode: this.mode,
      score: this.score,
      highScore: this.highScore,
      stage: this.stage,
      lives: this.lives,
      credits: this.credits,
      dual: this.dual,
      muted: this.audio.isMuted(),
      autoFire: this.autoFire,
      isChallenge: this.isChallengeStage(this.stage),
    });
  }

  private getFormationPos(e: Enemy): { x: number; y: number } {
    if (!this.formationReady) {
      const sway = Math.sin(this.formationPhase * 1.15) * 14.25;
      return { x: e.slotX + sway, y: e.slotY };
    }
    // Authentic Galaga radial breathing expansion
    const breathe = (Math.sin(this.formationPhase * 1.35) * 0.5 + 0.5) * 0.14;
    const dx = e.slotX - FORMATION_CENTER_X;
    const dy = e.slotY - (ROW_BASE_Y - 18);
    return {
      x: FORMATION_CENTER_X + dx * (1 + breathe),
      y: ROW_BASE_Y - 18 + dy * (1 + breathe * 0.72),
    };
  }

  private step(dt: number): void {
    this.clock += dt;
    this.castPreviewClock += dt;
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    // Stars always scroll smoothly
    for (const s of this.stars) {
      s.y += s.speed * this.starSpeedMult * dt;
      if (s.y >= SCREEN_H) {
        s.y -= SCREEN_H;
        s.x = Math.random() * SCREEN_W;
      }
    }

    // Update explosions, particles, shockwaves & popups
    for (const ex of this.explosions) ex.timer += dt;
    this.explosions = this.explosions.filter((ex) => ex.timer < ex.duration);

    for (const pt of this.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
      pt.life += dt;
    }
    this.particles = this.particles.filter((pt) => pt.life < pt.maxLife);

    for (const sw of this.shockwaves) sw.life += dt;
    this.shockwaves = this.shockwaves.filter((sw) => sw.life < sw.maxLife);

    for (const p of this.popups) {
      p.timer += dt;
      p.y -= 18 * dt;
    }
    this.popups = this.popups.filter((p) => p.timer < p.duration);

    if (this.mode === 'PAUSED') return;

    // Attract mode cycle
    if (this.mode === 'ATTRACT_TITLE') {
      this.starSpeedMult = 0.85;
      this.modeTimer += dt;
      if (this.modeTimer > 8.5) {
        this.mode = 'ATTRACT_CAST';
        this.modeTimer = 0;
        this.emitSnapshot();
      }
      return;
    }

    if (this.mode === 'ATTRACT_CAST') {
      this.starSpeedMult = 0.85;
      this.modeTimer += dt;
      if (this.modeTimer > 8.0) {
        this.beginStage(1, false, true);
      }
      return;
    }

    if (this.mode === 'GAME_OVER') {
      this.starSpeedMult = 0.65;
      this.modeTimer += dt;
      if (this.modeTimer > 13) {
        this.mode = 'ATTRACT_TITLE';
        this.modeTimer = 0;
        this.emitSnapshot();
      }
      return;
    }

    if (this.mode === 'STAGE_INTRO') {
      this.starSpeedMult = 1.4;
      this.modeTimer -= dt;
      if (this.modeTimer <= 0) {
        this.mode = 'PLAYING';
        this.starSpeedMult = 1.0;
        this.emitSnapshot();
      }
      return;
    }

    if (this.mode === 'CHALLENGE_RESULT') {
      this.updateChallengeResult(dt);
      return;
    }

    if (this.mode === 'FIGHTER_CAPTURE') {
      this.updateCaptureSequence(dt);
      this.updateProjectiles(dt);
      return;
    }

    if (this.mode === 'FIGHTER_RESCUE') {
      this.updateRescueSequence(dt);
      this.updateEnemies(dt, false, false);
      this.updateProjectiles(dt);
      return;
    }

    // Active play or live AI demo
    const isDemo = this.mode === 'ATTRACT_DEMO';
    if (isDemo) {
      this.modeTimer += dt;
      if (this.modeTimer > 18) {
        this.audio.stopBeam();
        this.mode = 'ATTRACT_TITLE';
        this.modeTimer = 0;
        this.emitSnapshot();
        return;
      }
    }

    this.starSpeedMult = this.isChallengeStage(this.stage) && !isDemo ? 1.5 : 1.0;
    this.formationPhase += dt;
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.shotCooldown = Math.max(0, this.shotCooldown - dt);

    if (this.playerRespawnTimer > 0) {
      this.playerRespawnTimer -= dt;
      if (this.playerRespawnTimer <= 0) {
        this.playerHidden = false;
        this.shipX = FORMATION_CENTER_X;
        this.invulnTimer = 2.2;
      }
    }

    // Handle player controls (or AI during attract demo)
    if (!this.playerHidden) {
      if (isDemo) {
        this.updateDemoAI(dt);
      } else {
        this.updatePlayerControl(dt);
      }
    }

    this.updateProjectiles(dt);
    this.updateEnemies(dt, isDemo);
    this.updateBeam(dt, isDemo);
    this.checkCollisions(isDemo);

    // Heartbeat background rhythm during active non-challenge stages
    if (!isDemo && !this.isChallengeStage(this.stage)) {
      const divingCount = this.enemies.filter(
        (e) =>
          e.hp > 0 &&
          (e.state === 'dive' || e.state === 'beamDive' || e.state === 'beaming' || e.state === 'capturedFly')
      ).length;
      const aliveCount = this.enemies.filter((e) => e.hp > 0).length;
      const pace = divingCount > 0 ? 0.34 : aliveCount <= 8 ? 0.3 : 0.48;
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0 && aliveCount > 0 && !this.beam) {
        this.audio.playHeartbeat(divingCount > 0 || aliveCount <= 8);
        this.heartbeatTimer = pace;
      }
    }

    // Stage completion check
    const aliveEnemies = this.enemies.filter((e) => e.hp > 0);
    if (aliveEnemies.length === 0 && !this.captureSeq && !this.rescueSeq) {
      this.stageClearTimer += dt;
      if (this.stageClearTimer > (isDemo ? 1.2 : 1.75)) {
        if (isDemo) {
          this.mode = 'ATTRACT_TITLE';
          this.modeTimer = 0;
          this.emitSnapshot();
        } else if (this.isChallengeStage(this.stage)) {
          this.enterChallengeResult();
        } else {
          this.beginStage(this.stage + 1, false);
        }
      }
    } else {
      this.stageClearTimer = 0;
    }
  }

  private updatePlayerControl(dt: number): void {
    const minX = this.dual ? PLAYER_MIN_X_DUAL : PLAYER_MIN_X_SINGLE;
    const maxX = this.dual ? PLAYER_MAX_X_DUAL : PLAYER_MAX_X_SINGLE;

    if (this.input.left || this.input.right) {
      if (this.input.left) this.shipX -= PLAYER_SPEED * dt;
      if (this.input.right) this.shipX += PLAYER_SPEED * dt;
    } else if (this.targetX !== null) {
      // Smooth responsive horizontal tracking for mobile/pointer drag
      const clampedTarget = Math.max(minX, Math.min(maxX, this.targetX));
      const diff = clampedTarget - this.shipX;
      const maxStep = Math.max(Math.abs(diff) * 0.55, PLAYER_SPEED * 2.4 * dt);
      if (Math.abs(diff) <= maxStep) {
        this.shipX = clampedTarget;
      } else {
        this.shipX += Math.sign(diff) * maxStep;
      }
    }
    this.shipX = Math.max(minX, Math.min(maxX, this.shipX));

    // Rapid auto-fire by default (plus manual Space/Z/Shift always works)
    const manualFire = this.input.fire;
    const wantsFire = this.autoFire || manualFire;
    const edgeTrigger = (manualFire && !this.fireHeldLastFrame) || this.pendingFireTap;
    this.fireHeldLastFrame = manualFire;

    if ((edgeTrigger || (wantsFire && this.shotCooldown <= 0)) && this.canFireShot()) {
      this.pendingFireTap = false;
      this.firePlayerShot();
    } else if (this.pendingFireTap && !this.canFireShot()) {
      this.pendingFireTap = false;
    }
  }

  private canFireShot(): boolean {
    const activePairs = new Set(this.shots.map((s) => s.pairId)).size;
    return activePairs < MAX_ACTIVE_SHOT_PAIRS;
  }

  private firePlayerShot(): void {
    const pairId = ++this.shotPairCounter;
    if (this.dual) {
      this.shots.push({ x: this.shipX - DUAL_OFFSET, y: PLAYER_Y - 12, vy: -445, pairId });
      this.shots.push({ x: this.shipX + DUAL_OFFSET, y: PLAYER_Y - 12, vy: -445, pairId });
      if (this.mode !== 'ATTRACT_DEMO') this.shotsFired += 2;
    } else {
      this.shots.push({ x: this.shipX, y: PLAYER_Y - 12, vy: -445, pairId });
      if (this.mode !== 'ATTRACT_DEMO') this.shotsFired += 1;
    }
    this.shotCooldown = RAPID_FIRE_COOLDOWN;
    if (this.mode !== 'ATTRACT_DEMO') {
      this.audio.playShot();
    }
  }

  private updateDemoAI(dt: number): void {
    // Simple lively AI: dodge incoming bombs or close divers, aim beneath enemies
    let dangerX: number | null = null;
    for (const b of this.bombs) {
      if (b.y > 210 && b.y < PLAYER_Y + 9 && Math.abs(b.x - this.shipX) < 39) {
        dangerX = b.x;
        break;
      }
    }
    if (dangerX !== null) {
      this.demoAiTargetX = dangerX > this.shipX ? Math.max(36, this.shipX - 69) : Math.min(SCREEN_W - 36, this.shipX + 69);
    } else {
      const target =
        this.enemies.find((e) => e.hp > 0 && e.state === 'dive') ||
        this.enemies.find((e) => e.hp > 0 && e.state !== 'wait');
      if (target) {
        this.demoAiTargetX = Math.max(30, Math.min(SCREEN_W - 30, target.x));
      }
    }

    const diff = this.demoAiTargetX - this.shipX;
    if (Math.abs(diff) > 3) {
      this.shipX += Math.sign(diff) * PLAYER_SPEED * 0.82 * dt;
    }
    this.shipX = Math.max(PLAYER_MIN_X_SINGLE, Math.min(PLAYER_MAX_X_SINGLE, this.shipX));

    this.demoAiFireTimer -= dt;
    if (this.demoAiFireTimer <= 0 && this.canFireShot()) {
      this.firePlayerShot();
      this.demoAiFireTimer = 0.24 + Math.random() * 0.22;
    }
  }

  private updateProjectiles(dt: number): void {
    for (const s of this.shots) {
      s.y += s.vy * dt;
    }
    this.shots = this.shots.filter((s) => s.y > -10);

    for (const b of this.bombs) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    this.bombs = this.bombs.filter((b) => b.y < SCREEN_H + 8 && b.x > -10 && b.x < SCREEN_W + 10);
  }

  private updateEnemies(dt: number, isDemo: boolean, allowNewAttacks = true): void {
    let waitingOrEntering = 0;
    let aliveCount = 0;
    const morphSources: Enemy[] = [];

    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      aliveCount++;
      e.prevX = e.x;
      e.prevY = e.y;

      // Wing animation ticks briskly when diving/entering, gently in formation
      const wingSpeed = e.state === 'formation' ? 2.1 : 6.2;
      e.wingPhase += dt * wingSpeed;

      if (e.state === 'wait') {
        waitingOrEntering++;
        e.enterDelay -= dt;
        if (e.enterDelay <= 0) {
          e.state = 'enter';
          e.enterT = 0;
        }
      } else if (e.state === 'enter') {
        waitingOrEntering++;
        e.enterT += dt / e.enterDuration;
        const p = samplePathAt(e.enterPath, Math.min(1, e.enterT));
        e.x = p.x;
        e.y = p.y;
        e.angle16 = angleToQuantized16(p.angle);

        if (e.enterT >= 1) {
          if (e.isChallenge) {
            // Exited off-screen during challenging stage
            e.hp = 0;
          } else {
            e.state = 'formation';
            e.angle16 = 0;
            const fp = this.getFormationPos(e);
            e.x = fp.x;
            e.y = fp.y;
          }
        }
      } else if (e.state === 'formation') {
        const fp = this.getFormationPos(e);
        e.x += (fp.x - e.x) * Math.min(1, dt * 10);
        e.y += (fp.y - e.y) * Math.min(1, dt * 10);
        e.angle16 = 0;
      } else if (e.state === 'morphFlash') {
        e.morphFlashTimer -= dt;
        e.angle16 = Math.floor(this.clock * 22) % 16;
        if (e.morphFlashTimer <= 0) {
          morphSources.push(e);
        }
      } else if (e.state === 'dive' || e.state === 'beamDive' || e.state === 'capturedFly') {
        e.diveT += dt / e.diveDuration;
        const p = samplePathAt(e.divePath, Math.min(1, e.diveT));
        e.x = p.x;
        e.y = p.y;
        e.angle16 = angleToQuantized16(p.angle);

        // Fire scheduled bombs during dive
        while (e.fireTimers.length > 0 && e.diveT >= e.fireTimers[0]) {
          e.fireTimers.shift();
          if (e.y < 292 && !this.playerHidden) {
            this.fireEnemyBomb(e);
          }
        }

        if (e.diveT >= 1) {
          if (e.state === 'beamDive') {
            e.state = 'beaming';
            e.angle16 = 8; // face down toward player
            e.beamPhase = 'expand';
            e.beamTimer = 0;
            this.beam = {
              bossId: e.id,
              x: e.x,
              y: e.y,
              phase: 'expand',
              timer: 0,
              waveOffset: 0,
            };
            if (!isDemo) this.audio.startBeam();
          } else if (e.morphGroupId !== null) {
            // Morph enemies leave off bottom permanently once pass completes
            this.finishMorphMember(e, false);
            e.hp = 0;
          } else if (e.state === 'capturedFly') {
            e.hp = 0;
          } else {
            // Smooth re-entry from top back to formation slot (or repeat dive if very few left)
            const remainingFormation = this.enemies.filter((x) => x.hp > 0 && x.state === 'formation').length;
            if (remainingFormation <= 2 && e.diveLoopCount < 1 && !this.isChallengeStage(this.stage)) {
              e.diveLoopCount++;
              e.escortBossId = null;
              e.x = e.slotX;
              e.y = -27;
              if (e.type === 'boss') {
                const side = e.x < FORMATION_CENTER_X ? -1 : 1;
                e.state = 'dive';
                e.divePath = buildBossDivePath(e.x, e.y, this.shipX, side);
                e.diveT = 0;
                e.diveDuration = Math.max(1.85, 2.5 - this.stage * 0.05);
                e.fireTimers = [0.36];
              } else {
                this.launchSingleDive(e, true);
              }
            } else {
              e.state = 'returning';
              e.returnStartX = e.slotX + (e.x - FORMATION_CENTER_X) * 0.25;
              e.returnStartY = -27;
              e.x = e.returnStartX;
              e.y = e.returnStartY;
              e.returnT = 0;
              e.escortBossId = null;
            }
          }
        }
      } else if (e.state === 'beaming') {
        e.angle16 = 8;
        // Beam logic is driven in updateBeam
      } else if (e.state === 'returning') {
        const fp = this.getFormationPos(e);
        e.returnT += dt * 1.15;
        const u = Math.min(1, e.returnT);
        const ease = u * u * (3 - 2 * u);
        e.x = e.returnStartX + (fp.x - e.returnStartX) * ease;
        e.y = e.returnStartY + (fp.y - e.returnStartY) * ease;
        const dx = fp.x - e.prevX;
        const dy = fp.y - e.prevY;
        e.angle16 = u > 0.85 ? 0 : angleToQuantized16(Math.atan2(dx, -dy));
        if (u >= 1) {
          e.state = 'formation';
          e.angle16 = 0;
          e.escortBossId = null;
          e.escortAliveCount = 0;
          e.escortKills = 0;
        }
      }
    }

    // Spawn morphing wingmen cleanly outside the iteration loop
    for (const src of morphSources) {
      if (src.hp > 0) {
        this.spawnMorphSquad(src);
      }
    }

    if (!this.formationReady && waitingOrEntering === 0 && aliveCount > 0) {
      this.formationReady = true;
    }

    // Attack dispatcher for regular stages & demo
    if (allowNewAttacks && this.formationReady && !this.isChallengeStage(this.stage) && aliveCount > 0 && !this.beam) {
      this.attackTimer -= dt;
      if (this.attackTimer <= 0) {
        this.launchAttackWave(isDemo);
        const baseInterval = Math.max(0.75, 2.15 - this.stage * 0.11);
        this.attackTimer = baseInterval + Math.random() * 0.55;
      }

      // Morphing Bee bonus squad starting Stage 4
      if (!isDemo && this.stage >= 4) {
        this.morphTimer -= dt;
        if (this.morphTimer <= 0) {
          this.morphTimer = Math.max(9.0, 15.0 - this.stage * 0.35);
          this.tryStartMorph();
        }
      }
    }
  }

  private launchAttackWave(isDemo: boolean): void {
    const formationPool = this.enemies.filter((e) => e.hp > 0 && e.state === 'formation');
    if (formationPool.length === 0) return;

    const maxDivers = Math.min(4, 2 + Math.floor(this.stage / 3));
    const currentDivers = this.enemies.filter(
      (e) => e.hp > 0 && (e.state === 'dive' || e.state === 'beamDive' || e.state === 'beaming')
    ).length;
    if (currentDivers >= maxDivers) return;

    // Prefer Boss tractor beam if eligible
    const bosses = formationPool.filter((e) => e.type === 'boss');
    if (
      !isDemo &&
      !this.hasCapturedShip &&
      !this.dual &&
      !this.beam &&
      this.lives >= 2 &&
      bosses.length > 0 &&
      Math.random() < 0.28
    ) {
      const boss = bosses[Math.floor(Math.random() * bosses.length)];
      const beamX = Math.max(60, Math.min(SCREEN_W - 60, this.shipX + (Math.random() - 0.5) * 48));
      boss.state = 'beamDive';
      boss.divePath = buildBeamDivePath(boss.x, boss.y, beamX, 237);
      boss.diveT = 0;
      boss.diveDuration = 1.65;
      boss.fireTimers = [0.45];
      this.audio.playDiveLaunch();
      return;
    }

    const chosen = formationPool[Math.floor(Math.random() * formationPool.length)];
    if (chosen.type === 'boss') {
      // Grab up to 2 nearby formation butterflies as escorts
      const escorts = formationPool
        .filter((e) => e.type === 'butterfly' && Math.abs(e.col - chosen.col) <= 2)
        .slice(0, 2);

      const side = chosen.x < FORMATION_CENTER_X ? -1 : 1;
      chosen.state = 'dive';
      chosen.divePath = buildBossDivePath(chosen.x, chosen.y, this.shipX, side);
      chosen.diveT = 0;
      chosen.diveDuration = Math.max(1.85, 2.5 - this.stage * 0.05);
      chosen.diveLoopCount = 0;
      chosen.escortAliveCount = escorts.length;
      chosen.escortKills = 0;
      chosen.fireTimers = [0.34, 0.58];

      escorts.forEach((es, idx) => {
        const offsetX = idx === 0 ? -22.5 : 22.5;
        es.state = 'dive';
        es.escortBossId = chosen.id;
        es.escortSlot = idx === 0 ? -1 : 1;
        es.divePath = buildBossDivePath(es.x, es.y, this.shipX + offsetX, side);
        es.diveT = 0;
        es.diveDuration = chosen.diveDuration + 0.04;
        es.diveLoopCount = 0;
        es.fireTimers = [0.42];
      });
    } else {
      this.launchSingleDive(chosen, false);
    }

    if (!isDemo) this.audio.playDiveLaunch();
  }

  private launchSingleDive(e: Enemy, isLoop: boolean): void {
    const side = e.x < FORMATION_CENTER_X ? -1 : 1;
    const speedBonus = Math.min(0.75, this.stage * 0.055);
    e.state = 'dive';
    e.diveT = 0;
    if (!isLoop) e.diveLoopCount = 0;

    if (e.type === 'butterfly') {
      e.divePath = buildButterflyDivePath(e.x, e.y, this.shipX, side);
      e.diveDuration = Math.max(1.45, 2.2 - speedBonus);
    } else {
      e.divePath = buildBeeDivePath(e.x, e.y, this.shipX, side);
      e.diveDuration = Math.max(1.4, 2.15 - speedBonus);
    }
    const bombCount = this.stage >= 3 ? 2 : 1;
    e.fireTimers = bombCount === 2 ? [0.28, 0.54] : [0.36];
  }

  private fireEnemyBomb(e: Enemy): void {
    const speed = 153 + Math.min(102, this.stage * 9.75);
    const dx = this.shipX - e.x;
    const dy = Math.max(60, PLAYER_Y - e.y);
    const dist = Math.hypot(dx, dy);
    const aimStrength = Math.min(0.75, 0.42 + this.stage * 0.04);
    const vx = (dx / dist) * speed * aimStrength;
    const vy = Math.sqrt(Math.max(6750, speed * speed - vx * vx));
    this.bombs.push({ x: e.x, y: e.y + 9, vx, vy });
  }

  private tryStartMorph(): void {
    const bee = this.enemies.find((e) => e.hp > 0 && e.state === 'formation' && e.type === 'bee');
    if (!bee) return;
    const kinds: ('scorpion' | 'stingray' | 'galboss')[] = ['scorpion', 'stingray', 'galboss'];
    const kind = kinds[(this.stage - 4) % kinds.length];
    bee.state = 'morphFlash';
    bee.morphFlashTimer = 0.72;
    bee.morphKind = kind;
    this.audio.playMorphAlert();
  }

  private spawnMorphSquad(source: Enemy): void {
    const kind = source.morphKind || 'scorpion';
    const groupId = this.nextMorphGroupId++;
    const group: MorphGroup = {
      id: groupId,
      kind,
      total: 3,
      alive: 3,
      killed: 0,
      lastX: source.x,
      lastY: source.y,
    };
    this.morphGroups.set(groupId, group);

    const side = source.x < FORMATION_CENTER_X ? 1 : -1;

    // Convert source into first member
    source.type = kind;
    source.state = 'dive';
    source.morphGroupId = groupId;
    source.divePath = buildMorphDivePath(source.x, source.y, this.shipX, side, 0);
    source.diveT = 0;
    source.diveDuration = 2.45;
    source.fireTimers = [0.38];

    // Spawn 2 wingmen cloning off source
    for (let i = 1; i <= 2; i++) {
      const path = buildMorphDivePath(source.x, source.y, this.shipX, side, i);
      this.enemies.push({
        id: this.nextEnemyId++,
        type: kind,
        baseType: 'bee',
        row: source.row,
        col: source.col,
        slotX: source.slotX,
        slotY: source.slotY,
        x: source.x,
        y: source.y,
        prevX: source.x,
        prevY: source.y,
        hp: 1,
        state: 'dive',
        enterWave: 0,
        enterDelay: 0,
        enterPath: [],
        enterT: 1,
        enterDuration: 1,
        divePath: path,
        diveT: -i * 0.08,
        diveDuration: 2.45,
        diveLoopCount: 0,
        angle16: 0,
        wingPhase: i * 0.5,
        fireTimers: [0.46],
        hasFired: false,
        escortBossId: null,
        escortSlot: 0,
        escortAliveCount: 0,
        escortKills: 0,
        hasCaptive: false,
        morphGroupId: groupId,
        morphFlashTimer: 0,
        morphKind: kind,
        beamPhase: 'expand',
        beamTimer: 0,
        returnStartX: source.x,
        returnStartY: source.y,
        returnT: 0,
        challengeWave: -1,
        isChallenge: false,
      });
    }
  }

  private finishMorphMember(e: Enemy, wasKilled: boolean): void {
    if (e.morphGroupId === null) return;
    const g = this.morphGroups.get(e.morphGroupId);
    if (!g) return;
    g.alive--;
    if (wasKilled) {
      g.killed++;
      g.lastX = e.x;
      g.lastY = e.y;
    }
    if (g.alive <= 0) {
      if (g.killed === g.total) {
        const bonus =
          g.kind === 'scorpion'
            ? SCORE_TABLE.morphScorpion
            : g.kind === 'stingray'
              ? SCORE_TABLE.morphStingray
              : SCORE_TABLE.morphFlagship;
        this.addScore(bonus, g.lastX, g.lastY, '#5ce8ff');
        this.audio.playBonusSquad();
      }
      this.morphGroups.delete(g.id);
    }
  }

  private updateBeam(dt: number, isDemo: boolean): void {
    if (!this.beam) return;
    const boss = this.enemies.find((e) => e.id === this.beam!.bossId && e.hp > 0);
    if (!boss) {
      this.beam = null;
      this.audio.stopBeam();
      return;
    }

    this.beam.x = boss.x;
    this.beam.y = boss.y;
    this.beam.timer += dt;
    this.beam.waveOffset += dt * 63;

    if (this.beam.phase === 'expand' && this.beam.timer >= 0.78) {
      this.beam.phase = 'active';
      this.beam.timer = 0;
    } else if (this.beam.phase === 'active') {
      // Check fighter capture
      if (
        !isDemo &&
        !this.playerHidden &&
        !this.dual &&
        !this.hasCapturedShip &&
        this.invulnTimer <= 0 &&
        Math.abs(this.shipX - this.beam.x) < 24
      ) {
        this.startCaptureSequence(boss);
        return;
      }
      if (this.beam.timer >= 2.35) {
        this.beam.phase = 'retract';
        this.beam.timer = 0;
      }
    } else if (this.beam.phase === 'retract' && this.beam.timer >= 0.6) {
      this.beam = null;
      this.audio.stopBeam();
      boss.state = 'returning';
      boss.returnStartX = boss.x;
      boss.returnStartY = boss.y;
      boss.returnT = 0;
    }
  }

  private startCaptureSequence(boss: Enemy): void {
    this.mode = 'FIGHTER_CAPTURE';
    this.audio.stopBeam();
    this.audio.playCaptureMelody();
    this.captureSeq = {
      bossId: boss.id,
      timer: 0,
      shipStartX: this.shipX,
      shipY: PLAYER_Y,
      spinAngle: 0,
      stage: 'pull',
    };
    this.setBanner('FIGHTER CAPTURED', '', '#ff3a4f', 2.4);
  }

  private updateCaptureSequence(dt: number): void {
    if (!this.captureSeq) {
      this.mode = 'PLAYING';
      return;
    }
    const boss = this.enemies.find((e) => e.id === this.captureSeq!.bossId && e.hp > 0);
    if (!boss) {
      this.captureSeq = null;
      this.beam = null;
      this.mode = 'PLAYING';
      return;
    }

    this.captureSeq.timer += dt;
    this.captureSeq.spinAngle += dt * 16;

    if (this.captureSeq.stage === 'pull') {
      const p = Math.min(1, this.captureSeq.timer / 1.45);
      this.shipX = this.captureSeq.shipStartX + (boss.x - this.captureSeq.shipStartX) * p;
      this.captureSeq.shipY = PLAYER_Y + (boss.y - 20 - PLAYER_Y) * p;
      if (this.beam) this.beam.waveOffset += dt * 78;

      if (p >= 1) {
        this.captureSeq.stage = 'docked';
        this.captureSeq.timer = 0;
        this.hasCapturedShip = true;
        this.capturedBossId = boss.id;
        boss.hasCaptive = true;
        this.beam = null;
        boss.state = 'returning';
        boss.returnStartX = boss.x;
        boss.returnStartY = boss.y;
        boss.returnT = 0;
      }
    } else {
      // Let boss carry captive smoothly back to formation
      const fp = this.getFormationPos(boss);
      boss.returnT += dt * 1.1;
      const u = Math.min(1, boss.returnT);
      const ease = u * u * (3 - 2 * u);
      boss.x = boss.returnStartX + (fp.x - boss.returnStartX) * ease;
      boss.y = boss.returnStartY + (fp.y - boss.returnStartY) * ease;
      boss.angle16 = 0;

      if (u >= 1) {
        boss.state = 'formation';
        this.captureSeq = null;
        this.lives--;
        if (this.lives <= 0) {
          this.triggerGameOver();
        } else {
          this.shipX = FORMATION_CENTER_X;
          this.invulnTimer = 2.4;
          this.playerHidden = false;
          this.mode = 'PLAYING';
          this.emitSnapshot();
        }
      }
    }
  }

  private startRescueSequence(fromX: number, fromY: number): void {
    this.mode = 'FIGHTER_RESCUE';
    this.hasCapturedShip = false;
    this.capturedBossId = null;
    this.audio.playRescueFanfare();
    this.addScore(SCORE_TABLE.capturedRogue, fromX, fromY, '#ffe038');
    this.rescueSeq = {
      shipX: fromX,
      shipY: fromY,
      angle: 0,
      stage: 'descend',
      timer: 0,
    };
    this.setBanner('DUAL FIGHTER', '', '#5ce8ff', 2.2);
  }

  private updateRescueSequence(dt: number): void {
    if (!this.rescueSeq) {
      this.mode = 'PLAYING';
      return;
    }

    this.rescueSeq.timer += dt;
    if (this.rescueSeq.stage === 'descend') {
      this.rescueSeq.angle += dt * 15;
      const targetX = Math.max(PLAYER_MIN_X_DUAL, Math.min(PLAYER_MAX_X_DUAL, this.shipX - DUAL_OFFSET));
      this.rescueSeq.shipX += (targetX - this.rescueSeq.shipX) * Math.min(1, dt * 4);
      this.rescueSeq.shipY += 138 * dt;
      if (this.rescueSeq.shipY >= PLAYER_Y) {
        this.rescueSeq.shipY = PLAYER_Y;
        this.rescueSeq.angle = 0;
        this.rescueSeq.stage = 'align';
        this.rescueSeq.timer = 0;
      }
    } else if (this.rescueSeq.stage === 'align') {
      const dockCenter = Math.max(PLAYER_MIN_X_DUAL, Math.min(PLAYER_MAX_X_DUAL, this.shipX));
      const targetRescued = dockCenter - DUAL_OFFSET;
      const targetPlayer = dockCenter + DUAL_OFFSET;
      this.rescueSeq.shipX += (targetRescued - this.rescueSeq.shipX) * Math.min(1, dt * 8);
      this.shipX += (targetPlayer - this.shipX) * Math.min(1, dt * 8);
      if (this.rescueSeq.timer > 0.7) {
        this.shipX = dockCenter;
        this.dual = true;
        this.invulnTimer = 1.6;
        this.rescueSeq = null;
        this.mode = 'PLAYING';
        this.emitSnapshot();
      }
    }
  }

  private checkCollisions(isDemo: boolean): void {
    // 1. Player shots vs Enemies
    for (let si = this.shots.length - 1; si >= 0; si--) {
      const shot = this.shots[si];
      let hit = false;

      for (const e of this.enemies) {
        if (
          e.hp <= 0 ||
          e.state === 'wait' ||
          (e.state === 'dive' && e.diveT < 0) ||
          e.y < 0 ||
          e.y > SCREEN_H + 8
        ) {
          continue;
        }
        if (Math.abs(shot.x - e.x) < 12 && Math.abs(shot.y - e.y) < 12) {
          hit = true;
          e.hp--;
          if (!isDemo) this.hits++;

          if (e.hp > 0) {
            // Armored green Boss damaged -> electric blue with shield spark burst!
            if (!isDemo) this.audio.playBossHit();
            this.spawnParticles(e.x, e.y, 12, ['#7effd4', '#5ce8ff', '#ffffff'], 95);
            this.shockwaves.push({
              x: e.x,
              y: e.y,
              life: 0,
              maxLife: 0.28,
              maxRadius: 24,
              color: '#5ce8ff',
            });
          } else {
            this.handleEnemyKilled(e, isDemo);
          }
          break;
        }
      }

      if (hit) {
        this.shots.splice(si, 1);
      }
    }

    if (this.playerHidden || this.invulnTimer > 0) return;

    // 2. Enemy bombs vs Player
    for (let bi = this.bombs.length - 1; bi >= 0; bi--) {
      const b = this.bombs[bi];
      const hitOffset = this.hitPlayerShipAt(b.x, b.y, 9);
      if (hitOffset !== null) {
        this.bombs.splice(bi, 1);
        this.handlePlayerHit(hitOffset, isDemo);
        return;
      }
    }

    // 3. Enemy bodies vs Player
    for (const e of this.enemies) {
      if (e.hp <= 0 || e.state === 'wait' || (e.state === 'dive' && e.diveT < 0) || e.isChallenge) continue;
      const hitOffset = this.hitPlayerShipAt(e.x, e.y, 13);
      if (hitOffset !== null) {
        e.hp = 0;
        this.spawnExplosion(e.x, e.y, false);
        this.handlePlayerHit(hitOffset, isDemo);
        return;
      }
    }
  }

  private hitPlayerShipAt(x: number, y: number, radius: number): number | null {
    if (Math.abs(y - PLAYER_Y) > radius + 5) return null;
    if (this.dual) {
      if (Math.abs(x - (this.shipX - DUAL_OFFSET)) < radius + 1.5) return -DUAL_OFFSET;
      if (Math.abs(x - (this.shipX + DUAL_OFFSET)) < radius + 1.5) return DUAL_OFFSET;
      return null;
    }
    return Math.abs(x - this.shipX) < radius ? 0 : null;
  }

  private handleEnemyKilled(e: Enemy, isDemo: boolean): void {
    this.spawnExplosion(e.x, e.y, false);
    if (!isDemo) this.audio.playEnemyKill(e.type === 'boss');
    if (e.type === 'boss') this.shakeTimer = 0.14;

    if (this.beam && this.beam.bossId === e.id) {
      this.beam = null;
      this.audio.stopBeam();
    }

    const isDiving = e.state !== 'formation' && e.state !== 'enter';

    // Track Boss escort bonus
    if (e.escortBossId !== null) {
      const boss = this.enemies.find((b) => b.id === e.escortBossId && b.hp > 0);
      if (boss) boss.escortKills++;
    }

    // Track morph bonus squad
    if (e.morphGroupId !== null) {
      this.finishMorphMember(e, true);
    }

    // Track captured fighter boss destruction
    if (e.hasCaptive && e.id === this.capturedBossId) {
      e.hasCaptive = false;
      if (e.state === 'dive' || e.state === 'beamDive' || e.state === 'beaming') {
        this.startRescueSequence(e.x, e.y - 18);
        return;
      } else {
        // Boss destroyed in formation -> captive fighter turns rogue and dives!
        this.hasCapturedShip = false;
        this.capturedBossId = null;
        this.spawnRogueCapturedFighter(e.x, e.y - 18);
      }
    }

    if (e.isChallenge) {
      this.challengeHits++;
      this.addScore(SCORE_TABLE.challengeHit);
      return;
    }

    let pts = 0;
    let color = '#ffe038';
    if (e.type === 'boss') {
      if (isDiving) {
        if (e.escortKills >= 2) {
          pts = SCORE_TABLE.bossDive2Escorts;
          color = '#5ce8ff';
        } else if (e.escortKills === 1) {
          pts = SCORE_TABLE.bossDive1Escort;
          color = '#5ce8ff';
        } else {
          pts = SCORE_TABLE.bossDiveSolo;
        }
      } else {
        pts = SCORE_TABLE.bossFormation;
      }
      this.addScore(pts, isDiving ? e.x : undefined, isDiving ? e.y : undefined, color);
    } else if (e.type === 'butterfly') {
      pts = isDiving ? SCORE_TABLE.butterflyDive : SCORE_TABLE.butterflyFormation;
      this.addScore(pts);
    } else if (e.type === 'captured') {
      pts = SCORE_TABLE.capturedRogue;
      this.addScore(pts, e.x, e.y, '#ff5ea8');
    } else if (e.type === 'scorpion' || e.type === 'stingray' || e.type === 'galboss') {
      pts = 200;
      this.addScore(pts);
    } else {
      pts = isDiving ? SCORE_TABLE.beeDive : SCORE_TABLE.beeFormation;
      this.addScore(pts);
    }
  }

  private spawnRogueCapturedFighter(x: number, y: number): void {
    const side = x < FORMATION_CENTER_X ? 1 : -1;
    this.enemies.push({
      id: this.nextEnemyId++,
      type: 'captured',
      baseType: 'bee',
      row: 0,
      col: 4,
      slotX: x,
      slotY: y,
      x,
      y,
      prevX: x,
      prevY: y,
      hp: 1,
      state: 'capturedFly',
      enterWave: 0,
      enterDelay: 0,
      enterPath: [],
      enterT: 1,
      enterDuration: 1,
      divePath: buildBeeDivePath(x, y, this.shipX, side),
      diveT: 0,
      diveDuration: 2.1,
      diveLoopCount: 0,
      angle16: 8,
      wingPhase: 0,
      fireTimers: [0.35],
      hasFired: false,
      escortBossId: null,
      escortSlot: 0,
      escortAliveCount: 0,
      escortKills: 0,
      hasCaptive: false,
      morphGroupId: null,
      morphFlashTimer: 0,
      morphKind: null,
      beamPhase: 'expand',
      beamTimer: 0,
      returnStartX: x,
      returnStartY: y,
      returnT: 0,
      challengeWave: -1,
      isChallenge: false,
    });
  }

  private handlePlayerHit(hitOffset: number, isDemo: boolean): void {
    if (isDemo) {
      this.spawnExplosion(this.shipX, PLAYER_Y, true);
      this.modeTimer = 17.5; // smoothly exit demo soon after crash
      return;
    }

    this.shakeTimer = 0.28;
    this.audio.playPlayerExplosion();

    if (this.dual) {
      // Only destroy the hit wing fighter and continue as single ship
      this.spawnExplosion(this.shipX + hitOffset, PLAYER_Y, true);
      this.shipX -= hitOffset > 0 ? DUAL_OFFSET : -DUAL_OFFSET;
      this.dual = false;
      this.invulnTimer = 2.0;
      this.emitSnapshot();
      return;
    }

    this.spawnExplosion(this.shipX, PLAYER_Y, true);
    this.lives--;
    this.playerHidden = true;
    this.beam = null;
    this.audio.stopBeam();

    if (this.lives <= 0) {
      this.triggerGameOver();
    } else {
      this.playerRespawnTimer = 1.65;
    }
    this.emitSnapshot();
  }

  private triggerGameOver(): void {
    this.mode = 'GAME_OVER';
    this.modeTimer = 0;
    this.playerHidden = true;
    this.audio.stopBeam();
    this.emitSnapshot();
  }

  private enterChallengeResult(): void {
    this.mode = 'CHALLENGE_RESULT';
    this.modeTimer = 0;
    this.challengeDisplayHits = 0;
    this.challengeTickTimer = 0.55;
    this.audio.stopBeam();
    this.emitSnapshot();
  }

  private updateChallengeResult(dt: number): void {
    this.modeTimer += dt;
    this.challengeTickTimer -= dt;

    if (this.challengeDisplayHits < this.challengeHits && this.challengeTickTimer <= 0) {
      this.challengeDisplayHits++;
      this.challengeTickTimer = 0.045;
      this.audio.playStageFlag();
      if (this.challengeDisplayHits === this.challengeHits) {
        if (this.challengeHits >= 40) {
          this.audio.playPerfectBonus();
          this.addScore(SCORE_TABLE.challengePerfect);
        } else {
          this.addScore(this.challengeHits * SCORE_TABLE.challengeHit);
        }
      }
    }

    if (this.modeTimer > (this.challengeHits >= 40 ? 4.8 : 3.6)) {
      this.beginStage(this.stage + 1, false);
    }
  }

  private spawnParticles(
    x: number,
    y: number,
    count: number,
    colors: string[],
    speed: number
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.9);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.34,
        size: 1.2 + Math.random() * 2.1,
        color: colors[i % colors.length],
      });
    }
    if (this.particles.length > 260) {
      this.particles.splice(0, this.particles.length - 260);
    }
  }

  private spawnExplosion(x: number, y: number, isPlayer: boolean): void {
    this.explosions.push({
      x,
      y,
      timer: 0,
      duration: isPlayer ? 0.68 : 0.42,
      isPlayer,
    });
    this.shockwaves.push({
      x,
      y,
      life: 0,
      maxLife: isPlayer ? 0.62 : 0.36,
      maxRadius: isPlayer ? 48 : 28,
      color: isPlayer ? '#5ce8ff' : '#ffd25c',
    });
    this.spawnParticles(
      x,
      y,
      isPlayer ? 28 : 14,
      isPlayer
        ? ['#ffffff', '#ffe052', '#ff4270', '#5ce8ff']
        : ['#ffffff', '#ffe052', '#ff5ea8', '#5ce8ff'],
      isPlayer ? 155 : 115
    );
  }

  // ==================== RENDERING ====================

  private render(): void {
    const ctx = this.ctx;
    ctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.save();
    if (this.shakeTimer > 0) {
      const mag = this.shakeTimer > 0.15 ? 3.2 : 1.5;
      const sx = (Math.random() - 0.5) * mag * 2;
      const sy = (Math.random() - 0.5) * mag * 2;
      ctx.translate(sx, sy);
    }

    // Modern deep-space cosmic backdrop gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, SCREEN_H);
    bgGrad.addColorStop(0, '#04081a');
    bgGrad.addColorStop(0.5, '#070f28');
    bgGrad.addColorStop(1, '#040614');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(-6, -6, SCREEN_W + 12, SCREEN_H + 12);

    // Drifting ambient nebula clouds
    const n1x = SCREEN_W * 0.28 + Math.sin(this.clock * 0.16) * 28;
    const n1y = SCREEN_H * 0.26 + Math.cos(this.clock * 0.12) * 20;
    const neb1 = ctx.createRadialGradient(n1x, n1y, 12, n1x, n1y, 185);
    neb1.addColorStop(0, 'rgba(64, 98, 255, 0.20)');
    neb1.addColorStop(0.55, 'rgba(108, 42, 200, 0.08)');
    neb1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = neb1;
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);

    const n2x = SCREEN_W * 0.74 + Math.cos(this.clock * 0.13) * 26;
    const n2y = SCREEN_H * 0.68 + Math.sin(this.clock * 0.17) * 24;
    const neb2 = ctx.createRadialGradient(n2x, n2y, 10, n2x, n2y, 175);
    neb2.addColorStop(0, 'rgba(0, 210, 255, 0.16)');
    neb2.addColorStop(0.5, 'rgba(255, 42, 128, 0.07)');
    neb2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);

    // Subtle glowing horizon grid pulse during challenge warp
    if (this.starSpeedMult > 1.2) {
      ctx.save();
      ctx.globalAlpha = 0.16;
      const warpGrad = ctx.createLinearGradient(0, 0, 0, SCREEN_H);
      warpGrad.addColorStop(0, '#5ce8ff');
      warpGrad.addColorStop(1, 'rgba(92,232,255,0)');
      ctx.strokeStyle = warpGrad;
      ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        const x = 36 + i * 52;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, SCREEN_H);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Multi-layer glowing parallax starfield with warp streaks
    for (const s of this.stars) {
      const blink = Math.sin(this.clock * s.blinkRate + s.phase);
      const alpha = Math.max(0.18, 0.55 + blink * 0.45);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.color;
      if (this.starSpeedMult > 1.15 && s.size >= 2) {
        const streakLen = Math.min(18, s.speed * 0.2);
        const sg = ctx.createLinearGradient(s.x, s.y - streakLen, s.x, s.y);
        sg.addColorStop(0, 'rgba(255,255,255,0)');
        sg.addColorStop(1, s.color);
        ctx.strokeStyle = sg;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - streakLen);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size === 2 ? 1.35 : 0.85, 0, Math.PI * 2);
      ctx.fill();
      if (s.size === 2 && blink > 0.3) {
        ctx.globalAlpha = alpha * 0.4;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Top HUD
    this.drawTopHud(ctx);

    if (this.mode === 'ATTRACT_TITLE') {
      this.drawAttractTitle(ctx);
    } else if (this.mode === 'ATTRACT_CAST') {
      this.drawAttractCast(ctx);
    } else if (this.mode === 'GAME_OVER') {
      this.drawGameOver(ctx);
    } else if (this.mode === 'CHALLENGE_RESULT') {
      this.drawChallengeResult(ctx);
    } else {
      this.drawPlayfield(ctx);
      if (this.mode === 'PAUSED') {
        ctx.fillStyle = 'rgba(4, 8, 24, 0.62)';
        ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
        this.pixelText(ctx, 'PAUSED', SCREEN_W / 2, 214, 22, '#ffe052', 'center', true);
      }
    }

    // Bottom status bar (lives & stage badges)
    this.drawBottomHud(ctx);

    ctx.restore();
  }

  private drawTopHud(ctx: CanvasRenderingContext2D): void {
    // Sleek translucent top HUD strip
    const hudGrad = ctx.createLinearGradient(0, 0, 0, 42);
    hudGrad.addColorStop(0, 'rgba(6, 12, 32, 0.82)');
    hudGrad.addColorStop(1, 'rgba(6, 12, 32, 0)');
    ctx.fillStyle = hudGrad;
    ctx.fillRect(0, 0, SCREEN_W, 42);

    const show1Up =
      this.mode === 'ATTRACT_TITLE' || Math.floor(this.clock * 4) % 2 === 0 || this.mode === 'PAUSED';
    if (show1Up) {
      this.pixelText(ctx, 'SCORE', 46, 13, 8.5, '#ff4d7d', 'center', true);
    }
    this.pixelText(ctx, String(this.score).padStart(6, '0'), 86, 27, 11.5, '#f2f7ff', 'right');

    this.pixelText(ctx, 'HIGH SCORE', SCREEN_W / 2, 13, 8.5, '#5ce8ff', 'center', true);
    this.pixelText(ctx, String(this.highScore).padStart(6, '0'), SCREEN_W / 2, 27, 11.5, '#ffe66d', 'center');

    if (this.mode === 'ATTRACT_DEMO') {
      this.pixelText(ctx, 'DEMO', 292, 24, 9.5, '#5ce8ff', 'center', true);
    } else if (this.mode !== 'ATTRACT_TITLE' && this.mode !== 'ATTRACT_CAST') {
      this.pixelText(ctx, 'STAGE', 292, 13, 8.5, '#7c96cc', 'center');
      this.pixelText(ctx, String(this.stage).padStart(2, '0'), 292, 27, 11.5, '#f2f7ff', 'center');
    }
  }

  private drawBottomHud(ctx: CanvasRenderingContext2D): void {
    const botGrad = ctx.createLinearGradient(0, SCREEN_H - 38, 0, SCREEN_H);
    botGrad.addColorStop(0, 'rgba(6, 12, 32, 0)');
    botGrad.addColorStop(1, 'rgba(6, 12, 32, 0.85)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, SCREEN_H - 38, SCREEN_W, 38);

    if (this.mode === 'ATTRACT_TITLE' || this.mode === 'ATTRACT_CAST') {
      this.pixelText(
        ctx,
        `CREDIT ${String(this.credits).padStart(2, '0')}`,
        14,
        SCREEN_H - 14,
        10,
        '#c6e6ff',
        'left',
        true
      );
      return;
    }

    // Reserve lives icons (left)
    const iconCount = Math.min(6, Math.max(0, this.lives - 1));
    for (let i = 0; i < iconCount; i++) {
      drawFighterSprite(ctx, this.atlas, 19 + i * 21, SCREEN_H - 16, 0, false, 0.56);
    }

    // Modern stage badges (right, greedy breakdown: 50, 30, 20, 10, 5, 1)
    let rem = this.stage;
    const flags: HTMLCanvasElement[] = [];
    const defs: [number, HTMLCanvasElement][] = [
      [50, this.atlas.stageFlags.f50],
      [30, this.atlas.stageFlags.f30],
      [20, this.atlas.stageFlags.f20],
      [10, this.atlas.stageFlags.f10],
      [5, this.atlas.stageFlags.f5],
      [1, this.atlas.stageFlags.f1],
    ];
    for (const [val, img] of defs) {
      while (rem >= val && flags.length < 9) {
        flags.push(img);
        rem -= val;
      }
    }

    let rx = SCREEN_W - 12;
    for (let i = 0; i < flags.length; i++) {
      const f = flags[i];
      const fw = f.width / 2;
      const fh = f.height / 2;
      rx -= fw + 2;
      ctx.drawImage(f, rx, SCREEN_H - 24, fw, fh);
    }
  }

  private drawThruster(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const flick = 0.78 + Math.sin(this.clock * 48 + x) * 0.22;
    for (const ox of [-3.9, 3.9]) {
      const gx = x + ox;
      const len = (10 + flick * 7);
      const grad = ctx.createLinearGradient(gx, y + 9, gx, y + 9 + len);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      grad.addColorStop(0.32, 'rgba(72, 232, 255, 0.85)');
      grad.addColorStop(0.75, 'rgba(42, 120, 255, 0.35)');
      grad.addColorStop(1, 'rgba(42, 120, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(gx - 2.3, y + 9.5);
      ctx.lineTo(gx + 2.3, y + 9.5);
      ctx.lineTo(gx, y + 9.5 + len);
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawPlayfield(ctx: CanvasRenderingContext2D): void {
    // Volumetric tractor beam drawn beneath fighter & boss
    if (this.beam) {
      this.drawTractorBeam(ctx, this.beam);
    }

    // Enemies
    for (const e of this.enemies) {
      if (e.hp <= 0 || e.state === 'wait' || (e.state === 'dive' && e.diveT < 0)) continue;
      const wingFrame = Math.floor(e.wingPhase) % 2;
      drawEnemySprite(ctx, this.atlas, e.type, e.hp, e.x, e.y, e.angle16, wingFrame);

      if (e.morphFlashTimer > 0) {
        const pulse = 0.35 + Math.abs(Math.sin(this.clock * 22)) * 0.55;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const mg = ctx.createRadialGradient(e.x, e.y, 1, e.x, e.y, 20);
        mg.addColorStop(0, `rgba(255, 255, 255, ${pulse})`);
        mg.addColorStop(0.55, `rgba(92, 232, 255, ${pulse * 0.6})`);
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(e.x, e.y, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (e.hasCaptive) {
        drawFighterSprite(ctx, this.atlas, e.x, e.y - 20, 0, true, 0.9);
      }
    }

    // Capture sequence fighter being pulled up
    if (this.captureSeq && this.captureSeq.stage === 'pull') {
      const spin16 = angleToQuantized16(this.captureSeq.spinAngle);
      drawFighterSprite(ctx, this.atlas, this.shipX, this.captureSeq.shipY, spin16, false, 1);
    }

    // Rescue sequence captive fighter descending to dock
    if (this.rescueSeq) {
      const spin16 = angleToQuantized16(this.rescueSeq.angle);
      drawFighterSprite(
        ctx,
        this.atlas,
        this.rescueSeq.shipX,
        this.rescueSeq.shipY,
        spin16,
        this.rescueSeq.stage === 'descend',
        1
      );
    }

    // Player plasma laser bolts (additive glow + tapered lance core)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.shots) {
      const sg = ctx.createLinearGradient(s.x, s.y - 10, s.x, s.y + 14);
      sg.addColorStop(0, 'rgba(255, 255, 255, 1)');
      sg.addColorStop(0.3, 'rgba(92, 236, 255, 0.95)');
      sg.addColorStop(0.7, 'rgba(255, 62, 128, 0.55)');
      sg.addColorStop(1, 'rgba(255, 62, 128, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.roundRect(s.x - 2.6, s.y - 9, 5.2, 20, 2.6);
      ctx.fill();

      // White hot core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(s.x - 1.0, s.y - 8, 2.0, 11, 1.0);
      ctx.fill();
    }

    // Enemy glowing plasma bolts
    for (const b of this.bombs) {
      const bg = ctx.createRadialGradient(b.x, b.y, 0.5, b.x, b.y, 8);
      bg.addColorStop(0, 'rgba(255, 255, 255, 1)');
      bg.addColorStop(0.4, 'rgba(255, 110, 72, 0.85)');
      bg.addColorStop(1, 'rgba(255, 42, 120, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff5d6';
      ctx.beginPath();
      ctx.moveTo(b.x, b.y - 5.2);
      ctx.lineTo(b.x + 3.2, b.y);
      ctx.lineTo(b.x, b.y + 5.2);
      ctx.lineTo(b.x - 3.2, b.y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Active player fighter(s) with glowing thruster plumes
    const drawPlayer =
      !this.playerHidden &&
      !this.captureSeq &&
      (this.invulnTimer <= 0 || Math.floor(this.clock * 14) % 2 === 0);
    if (drawPlayer) {
      if (this.dual) {
        this.drawThruster(ctx, this.shipX - DUAL_OFFSET, PLAYER_Y);
        this.drawThruster(ctx, this.shipX + DUAL_OFFSET, PLAYER_Y);
        drawFighterSprite(ctx, this.atlas, this.shipX - DUAL_OFFSET, PLAYER_Y, 0, false, 1);
        drawFighterSprite(ctx, this.atlas, this.shipX + DUAL_OFFSET, PLAYER_Y, 0, false, 1);
      } else {
        this.drawThruster(ctx, this.shipX, PLAYER_Y);
        drawFighterSprite(ctx, this.atlas, this.shipX, PLAYER_Y, 0, false, 1);
      }
      if (this.invulnTimer > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(92, 232, 255, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(this.shipX, PLAYER_Y, this.dual ? 26 : 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Expanding energy shockwaves
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const sw of this.shockwaves) {
      const p = sw.life / sw.maxLife;
      const r = 4 + sw.maxRadius * (1 - (1 - p) * (1 - p));
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(0.8, 3.2 * (1 - p));
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Glowing plasma debris particles
    for (const pt of this.particles) {
      const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Smooth supersampled explosions
    for (const ex of this.explosions) {
      const frames = ex.isPlayer ? this.atlas.playerExplosion : this.atlas.enemyExplosion;
      const idx = Math.min(frames.length - 1, Math.floor((ex.timer / ex.duration) * frames.length));
      const img = frames[idx];
      const dw = img.width / 2;
      const dh = img.height / 2;
      ctx.drawImage(img, ex.x - dw / 2, ex.y - dh / 2, dw, dh);
    }

    // Score popups
    for (const p of this.popups) {
      const alpha = Math.max(0, 1 - p.timer / p.duration);
      ctx.save();
      ctx.globalAlpha = alpha;
      this.pixelText(ctx, p.text, p.x, p.y, 10.5, p.color, 'center', true);
      ctx.restore();
    }

    // Center announcements
    if (this.bannerTimer > 0 && this.bannerText) {
      this.pixelText(ctx, this.bannerText, SCREEN_W / 2, 200, 17, this.bannerColor, 'center', true);
      if (this.bannerSub) {
        this.pixelText(ctx, this.bannerSub, SCREEN_W / 2, 224, 11, '#eaf2ff', 'center', true);
      }
    }
  }

  private drawTractorBeam(ctx: CanvasRenderingContext2D, beam: TractorBeam): void {
    const bx = beam.x;
    const by = beam.y + 12;
    const fullH = PLAYER_Y + 6 - by;

    let lengthRatio = 1;
    if (beam.phase === 'expand') {
      lengthRatio = Math.min(1, beam.timer / 0.78);
    } else if (beam.phase === 'retract') {
      lengthRatio = Math.max(0, 1 - beam.timer / 0.6);
    }

    const drawH = Math.max(8, fullH * lengthRatio);
    const botHalfW = 9 + (drawH / fullH) * 32;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Volumetric cone fill
    const coneGrad = ctx.createLinearGradient(bx, by, bx, by + drawH);
    coneGrad.addColorStop(0, 'rgba(130, 245, 255, 0.55)');
    coneGrad.addColorStop(0.5, 'rgba(42, 168, 255, 0.28)');
    coneGrad.addColorStop(1, 'rgba(72, 232, 255, 0.08)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(bx - 7, by);
    ctx.lineTo(bx + 7, by);
    ctx.lineTo(bx + botHalfW, by + drawH);
    ctx.lineTo(bx - botHalfW, by + drawH);
    ctx.closePath();
    ctx.fill();

    // Glowing cone side rails
    ctx.strokeStyle = 'rgba(120, 245, 255, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(bx - 7, by);
    ctx.lineTo(bx - botHalfW, by + drawH);
    ctx.moveTo(bx + 7, by);
    ctx.lineTo(bx + botHalfW, by + drawH);
    ctx.stroke();

    // Animated pulsing energy rings
    const ringCount = 6;
    for (let i = 0; i < ringCount; i++) {
      const p = ((i / ringCount + beam.waveOffset / 96) % 1 + 1) % 1;
      const ry = by + p * drawH;
      const rw = 8 + (ry - by) / fullH * 30;
      const alpha = Math.sin(p * Math.PI) * 0.75;
      ctx.strokeStyle = `rgba(180, 250, 255, ${alpha})`;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(bx, ry, rw, 3.8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawAttractTitle(ctx: CanvasRenderingContext2D): void {
    // Sleek radiant title header
    const glow = ctx.createRadialGradient(SCREEN_W / 2, 102, 8, SCREEN_W / 2, 102, 128);
    glow.addColorStop(0, 'rgba(56, 214, 255, 0.28)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 48, SCREEN_W, 110);

    this.pixelText(ctx, 'GALACTIC 81', SCREEN_W / 2, 92, 26, '#ffe66d', 'center', true);
    this.pixelText(ctx, 'NEO ARCADE EDITION', SCREEN_W / 2, 118, 9.5, '#5ce8ff', 'center', true);

    // Sleek glass score table panel
    ctx.fillStyle = 'rgba(10, 20, 46, 0.56)';
    ctx.strokeStyle = 'rgba(92, 232, 255, 0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(42, 148, SCREEN_W - 84, 168, 12);
    ctx.fill();
    ctx.stroke();

    this.pixelText(ctx, 'TARGET SCORES', SCREEN_W / 2, 165, 9, '#b8d4ff', 'center');
    const wing = Math.floor(this.clock * 3) % 2;

    drawEnemySprite(ctx, this.atlas, 'boss', 2, 96, 198, 0, wing);
    this.pixelText(ctx, '150 / 400 PTS', 132, 199, 10.5, '#5ce8ff', 'left');

    drawEnemySprite(ctx, this.atlas, 'butterfly', 1, 96, 230, 0, wing);
    this.pixelText(ctx, '80 / 160 PTS', 132, 231, 10.5, '#ff6ea8', 'left');

    drawEnemySprite(ctx, this.atlas, 'bee', 1, 96, 262, 0, wing);
    this.pixelText(ctx, '50 / 100 PTS', 132, 263, 10.5, '#ffe66d', 'left');

    drawEnemySprite(ctx, this.atlas, 'scorpion', 1, 96, 294, 0, wing);
    this.pixelText(ctx, '1000 BONUS', 132, 295, 10.5, '#7effb8', 'left');

    // Blinking prompt
    const pulse = 0.55 + Math.sin(this.clock * 5) * 0.45;
    ctx.save();
    ctx.globalAlpha = pulse;
    this.pixelText(
      ctx,
      this.credits > 0 ? 'PRESS START' : 'INSERT COIN / START',
      SCREEN_W / 2,
      348,
      11.5,
      '#eaf6ff',
      'center',
      true
    );
    ctx.restore();

    this.pixelText(ctx, 'EXTRA SHIP  20,000 PTS', SCREEN_W / 2, 376, 8.5, '#ff9f43', 'center');
  }

  private drawAttractCast(ctx: CanvasRenderingContext2D): void {
    this.pixelText(ctx, 'ENEMY INTEL', SCREEN_W / 2, 78, 16, '#ffe66d', 'center', true);
    this.pixelText(ctx, 'HIGH-RES · 16-ANGLE', SCREEN_W / 2, 100, 8.5, '#5ce8ff', 'center');

    const rot16 = Math.floor(this.castPreviewClock * 4.5) % 16;
    const wing = Math.floor(this.castPreviewClock * 3) % 2;

    const cast: { type: EnemyType; hp: number; label: string; sub: string; y: number; col: string }[] = [
      { type: 'boss', hp: 2, label: 'BOSS GALAGA', sub: '2 HITS · TRACTOR BEAM', y: 150, col: '#48ff98' },
      { type: 'butterfly', hp: 1, label: 'BUTTERFLY', sub: 'ESCORT SWOOP SQUAD', y: 202, col: '#ff6ea8' },
      { type: 'bee', hp: 1, label: 'BEE DRONE', sub: 'U-TURN LOOP DIVER', y: 254, col: '#ffe66d' },
      { type: 'stingray', hp: 1, label: 'STINGRAY', sub: 'MORPH BONUS 2000', y: 306, col: '#5ce8ff' },
      { type: 'galboss', hp: 1, label: 'FLAGSHIP', sub: 'MORPH BONUS 3000', y: 358, col: '#ffbe42' },
    ];

    for (const c of cast) {
      ctx.fillStyle = 'rgba(10, 20, 46, 0.45)';
      ctx.strokeStyle = 'rgba(92, 232, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(28, c.y - 22, SCREEN_W - 56, 44, 10);
      ctx.fill();
      ctx.stroke();

      drawEnemySprite(ctx, this.atlas, c.type, c.hp, 64, c.y, rot16, wing);
      this.pixelText(ctx, c.label, 98, c.y - 6, 10.5, c.col, 'left', true);
      this.pixelText(ctx, c.sub, 98, c.y + 10, 8, '#c6d6f0', 'left');
    }
  }

  private drawChallengeResult(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(10, 20, 46, 0.65)';
    ctx.strokeStyle = 'rgba(92, 232, 255, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(30, 114, SCREEN_W - 60, 214, 14);
    ctx.fill();
    ctx.stroke();

    this.pixelText(ctx, 'STAGE RESULTS', SCREEN_W / 2, 142, 14, '#ff5c8a', 'center', true);
    this.pixelText(ctx, 'NUMBER OF HITS', 50, 196, 10, '#5ce8ff', 'left');
    this.pixelText(
      ctx,
      String(this.challengeDisplayHits),
      SCREEN_W - 50,
      196,
      13,
      '#ffe66d',
      'right',
      true
    );

    if (this.challengeDisplayHits >= this.challengeHits) {
      if (this.challengeHits >= 40) {
        this.pixelText(ctx, 'PERFECT!', SCREEN_W / 2, 246, 20, '#ff5c8a', 'center', true);
        this.pixelText(ctx, 'SPECIAL BONUS', SCREEN_W / 2, 276, 10, '#ffe66d', 'center');
        this.pixelText(ctx, '10,000 PTS', SCREEN_W / 2, 300, 14, '#f2f7ff', 'center', true);
      } else {
        this.pixelText(ctx, 'BONUS', 50, 252, 11, '#5ce8ff', 'left');
        this.pixelText(
          ctx,
          `${this.challengeHits * SCORE_TABLE.challengeHit}`,
          SCREEN_W - 50,
          252,
          13,
          '#ffe66d',
          'right',
          true
        );
      }
    }
  }

  private drawGameOver(ctx: CanvasRenderingContext2D): void {
    const ratio = this.shotsFired > 0 ? ((this.hits / this.shotsFired) * 100).toFixed(1) : '0.0';

    ctx.fillStyle = 'rgba(10, 18, 42, 0.72)';
    ctx.strokeStyle = 'rgba(255, 76, 120, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(28, 96, SCREEN_W - 56, 218, 14);
    ctx.fill();
    ctx.stroke();

    this.pixelText(ctx, 'GAME OVER', SCREEN_W / 2, 128, 20, '#ff4d7d', 'center', true);
    this.pixelText(ctx, 'COMBAT SUMMARY', SCREEN_W / 2, 168, 9, '#b8d4ff', 'center');

    this.pixelText(ctx, 'SHOTS FIRED', 48, 208, 10, '#5ce8ff', 'left');
    this.pixelText(ctx, String(this.shotsFired), SCREEN_W - 48, 208, 11, '#f2f7ff', 'right');

    this.pixelText(ctx, 'NUMBER OF HITS', 48, 242, 10, '#5ce8ff', 'left');
    this.pixelText(ctx, String(this.hits), SCREEN_W - 48, 242, 11, '#f2f7ff', 'right');

    this.pixelText(ctx, 'HIT RATIO', 48, 276, 10, '#ffe66d', 'left');
    this.pixelText(ctx, `${ratio}%`, SCREEN_W - 48, 276, 12, '#ffe66d', 'right', true);

    const pulse = 0.55 + Math.sin(this.clock * 5) * 0.45;
    ctx.save();
    ctx.globalAlpha = pulse;
    this.pixelText(ctx, 'PRESS START', SCREEN_W / 2, 352, 12, '#eaf6ff', 'center', true);
    ctx.restore();
  }

  private pixelText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    size: number,
    color: string,
    align: CanvasTextAlign = 'left',
    glow = false
  ): void {
    ctx.save();
    ctx.font = `700 ${size}px "Orbitron", "Noto Sans KR", sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    if (glow) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
    } else {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1;
    }
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }
}
