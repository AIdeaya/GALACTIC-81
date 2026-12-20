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
const FORMATION_CENTER_X = SCREEN_W / 2;
const COL_SPACING = 25.5;
const ROW_BASE_Y = 78;
const ROW_SPACING = 24;
const RAPID_FIRE_COOLDOWN = 0.095;
const MAX_ACTIVE_SHOT_PAIRS = 6;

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
    this.canvas.width = SCREEN_W;
    this.canvas.height = SCREEN_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D context');
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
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

    // Update explosions & popups
    for (const ex of this.explosions) ex.timer += dt;
    this.explosions = this.explosions.filter((ex) => ex.timer < ex.duration);

    for (const p of this.popups) {
      p.timer += dt;
      p.y -= 15 * dt;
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
      this.shots.push({ x: this.shipX - DUAL_OFFSET, y: PLAYER_Y - 12, vy: -455, pairId });
      this.shots.push({ x: this.shipX + DUAL_OFFSET, y: PLAYER_Y - 12, vy: -455, pairId });
      if (this.mode !== 'ATTRACT_DEMO') this.shotsFired += 2;
    } else {
      this.shots.push({ x: this.shipX, y: PLAYER_Y - 12, vy: -455, pairId });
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
            // Armored green Boss damaged -> electric blue!
            if (!isDemo) this.audio.playBossHit();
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

  private spawnExplosion(x: number, y: number, isPlayer: boolean): void {
    this.explosions.push({
      x,
      y,
      timer: 0,
      duration: isPlayer ? 0.65 : 0.36,
      isPlayer,
    });
  }

  // ==================== RENDERING ====================

  private render(): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    ctx.save();
    if (this.shakeTimer > 0) {
      const mag = this.shakeTimer > 0.15 ? 2 : 1;
      const sx = Math.round((Math.random() - 0.5) * mag * 2);
      const sy = Math.round((Math.random() - 0.5) * mag * 2);
      ctx.translate(sx, sy);
    }

    // Deep pitch-black arcade space
    ctx.fillStyle = '#000000';
    ctx.fillRect(-4, -4, SCREEN_W + 8, SCREEN_H + 8);

    // 3-layer twinkling starfield
    for (const s of this.stars) {
      const blink = Math.sin(this.clock * s.blinkRate + s.phase);
      if (blink < -0.55) continue;
      ctx.fillStyle = s.color;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size);
    }

    // Top HUD (always shown like real arcade CRT)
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
        ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
        ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
        this.pixelText(ctx, 'PAUSED', SCREEN_W / 2, 219, 15, '#ffe038', 'center');
      }
    }

    // Bottom status bar (lives & stage badges)
    this.drawBottomHud(ctx);

    ctx.restore();
  }

  private drawTopHud(ctx: CanvasRenderingContext2D): void {
    const show1Up = this.mode === 'ATTRACT_TITLE' || Math.floor(this.clock * 4) % 2 === 0 || this.mode === 'PAUSED';
    if (show1Up) {
      this.pixelText(ctx, '1UP', 45, 15, 10, '#ff2a3c', 'center');
    }
    this.pixelText(ctx, String(this.score).padStart(6, '0'), 82, 29, 10, '#f5f7ff', 'right');

    this.pixelText(ctx, 'HIGH SCORE', SCREEN_W / 2, 15, 10, '#ff2a3c', 'center');
    this.pixelText(ctx, String(this.highScore).padStart(6, '0'), SCREEN_W / 2, 29, 10, '#f5f7ff', 'center');

    if (this.mode === 'ATTRACT_DEMO') {
      this.pixelText(ctx, 'DEMO', 294, 29, 9, '#5ce8ff', 'center');
    }
  }

  private drawBottomHud(ctx: CanvasRenderingContext2D): void {
    if (this.mode === 'ATTRACT_TITLE' || this.mode === 'ATTRACT_CAST') {
      this.pixelText(
        ctx,
        `CREDIT ${String(this.credits).padStart(2, '0')}`,
        15,
        SCREEN_H - 14,
        10,
        '#f5f7ff',
        'left'
      );
      return;
    }

    // Reserve lives icons (left)
    const iconCount = Math.min(6, Math.max(0, this.lives - 1));
    for (let i = 0; i < iconCount; i++) {
      drawFighterSprite(ctx, this.atlas, 18 + i * 21, SCREEN_H - 18, 0, false, 0.72);
    }

    // Stage badges (right, greedy breakdown: 50, 30, 20, 10, 5, 1)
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

    let rx = SCREEN_W - 15;
    for (let i = 0; i < flags.length; i++) {
      const f = flags[i];
      rx -= f.width + 3;
      ctx.drawImage(f, Math.round(rx), SCREEN_H - 25);
    }
  }

  private drawPlayfield(ctx: CanvasRenderingContext2D): void {
    // Tractor beam drawn beneath fighter & boss
    if (this.beam) {
      this.drawTractorBeam(ctx, this.beam);
    }

    // Enemies
    for (const e of this.enemies) {
      if (e.hp <= 0 || e.state === 'wait' || (e.state === 'dive' && e.diveT < 0)) continue;
      const wingFrame = Math.floor(e.wingPhase) % 2;
      drawEnemySprite(ctx, this.atlas, e.type, e.hp, e.x, e.y, e.angle16, wingFrame);

      if (e.morphFlashTimer > 0 && Math.floor(this.clock * 20) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.fillRect(Math.round(e.x - 11), Math.round(e.y - 11), 22, 22);
      }

      if (e.hasCaptive) {
        drawFighterSprite(ctx, this.atlas, e.x, e.y - 20, 0, true, 0.92);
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

    // Player shots (crisp arcade red/white bolt)
    for (const s of this.shots) {
      const sx = Math.round(s.x);
      const sy = Math.round(s.y);
      ctx.fillStyle = '#f5f7ff';
      ctx.fillRect(sx - 1, sy - 6, 3, 10);
      ctx.fillStyle = '#ff2a3c';
      ctx.fillRect(sx - 1, sy - 6, 3, 3);
      ctx.fillStyle = '#38b6ff';
      ctx.fillRect(sx - 1, sy + 3, 3, 3);
    }

    // Enemy bombs
    for (const b of this.bombs) {
      const bx = Math.round(b.x);
      const by = Math.round(b.y);
      ctx.fillStyle = '#f5f7ff';
      ctx.fillRect(bx - 1, by - 4, 3, 9);
      ctx.fillStyle = '#38b6ff';
      ctx.fillRect(bx - 3, by - 1, 6, 3);
    }

    // Active player fighter(s)
    const drawPlayer =
      !this.playerHidden &&
      !this.captureSeq &&
      (this.invulnTimer <= 0 || Math.floor(this.clock * 14) % 2 === 0);
    if (drawPlayer) {
      if (this.dual) {
        drawFighterSprite(ctx, this.atlas, this.shipX - DUAL_OFFSET, PLAYER_Y, 0, false, 1);
        drawFighterSprite(ctx, this.atlas, this.shipX + DUAL_OFFSET, PLAYER_Y, 0, false, 1);
      } else {
        drawFighterSprite(ctx, this.atlas, this.shipX, PLAYER_Y, 0, false, 1);
      }
    }

    // 4-frame arcade explosions
    for (const ex of this.explosions) {
      const frames = ex.isPlayer ? this.atlas.playerExplosion : this.atlas.enemyExplosion;
      const idx = Math.min(frames.length - 1, Math.floor((ex.timer / ex.duration) * frames.length));
      const img = frames[idx];
      ctx.drawImage(img, Math.round(ex.x - img.width / 2), Math.round(ex.y - img.height / 2));
    }

    // Score popups (400 / 800 / 1600 / 1000 / 2000 / 3000)
    for (const p of this.popups) {
      this.pixelText(ctx, p.text, p.x, p.y, 9, p.color, 'center');
    }

    // Center arcade announcements
    if (this.bannerTimer > 0 && this.bannerText) {
      this.pixelText(ctx, this.bannerText, SCREEN_W / 2, 201, 12, this.bannerColor, 'center');
      if (this.bannerSub) {
        this.pixelText(ctx, this.bannerSub, SCREEN_W / 2, 225, 10, '#f5f7ff', 'center');
      }
    }
  }

  private drawTractorBeam(ctx: CanvasRenderingContext2D, beam: TractorBeam): void {
    const bx = Math.round(beam.x);
    const by = Math.round(beam.y + 12);
    const fullH = PLAYER_Y + 6 - by;

    let lengthRatio = 1;
    if (beam.phase === 'expand') {
      lengthRatio = Math.min(1, beam.timer / 0.78);
    } else if (beam.phase === 'retract') {
      lengthRatio = Math.max(0, 1 - beam.timer / 0.6);
    }

    const drawH = Math.max(6, Math.floor(fullH * lengthRatio));
    const bandColors = ['#2a8cff', '#5ce8ff', '#e8faff', '#2a8cff'];

    for (let dy = 0; dy < drawH; dy += 4) {
      const progress = dy / fullH;
      const halfW = 8 + progress * 29;
      const waveIdx = Math.floor((dy - beam.waveOffset) / 9);
      const color = bandColors[((waveIdx % bandColors.length) + bandColors.length) % bandColors.length];
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(bx - halfW), by + dy, Math.round(halfW * 2), 3);
    }
  }

  private drawAttractTitle(ctx: CanvasRenderingContext2D): void {
    // Crisp iconic emblem title
    this.pixelText(ctx, 'GALACTIC 81', SCREEN_W / 2, 93, 20, '#ffe038', 'center');
    this.pixelText(ctx, '1981 ARCADE EDITION', SCREEN_W / 2, 118, 9, '#5ce8ff', 'center');

    // Score table with live animated 24x24 sprites
    this.pixelText(ctx, '- SCORE -', SCREEN_W / 2, 162, 10, '#f5f7ff', 'center');
    const wing = Math.floor(this.clock * 3) % 2;

    drawEnemySprite(ctx, this.atlas, 'boss', 2, 92, 196, 0, wing);
    this.pixelText(ctx, '150 / 400', 128, 198, 9, '#5ce8ff', 'left');

    drawEnemySprite(ctx, this.atlas, 'butterfly', 1, 92, 229, 0, wing);
    this.pixelText(ctx, ' 80 / 160', 128, 231, 9, '#5ce8ff', 'left');

    drawEnemySprite(ctx, this.atlas, 'bee', 1, 92, 262, 0, wing);
    this.pixelText(ctx, ' 50 / 100', 128, 264, 9, '#5ce8ff', 'left');

    drawEnemySprite(ctx, this.atlas, 'scorpion', 1, 92, 295, 0, wing);
    this.pixelText(ctx, '1000 BONUS', 128, 297, 9, '#ffe038', 'left');

    // Blinking prompt
    if (Math.floor(this.clock * 2.5) % 2 === 0) {
      this.pixelText(
        ctx,
        this.credits > 0 ? 'PRESS START BUTTON' : 'INSERT COIN / START',
        SCREEN_W / 2,
        348,
        10,
        '#f5f7ff',
        'center'
      );
    }

    this.pixelText(ctx, '1ST BONUS  20000 PTS', SCREEN_W / 2, 376, 8, '#ff8a24', 'center');
  }

  private drawAttractCast(ctx: CanvasRenderingContext2D): void {
    this.pixelText(ctx, 'ENEMY DATA', SCREEN_W / 2, 84, 12, '#ffe038', 'center');
    this.pixelText(ctx, '24x24 · 16-ANGLE', SCREEN_W / 2, 105, 8, '#5ce8ff', 'center');

    const rot16 = Math.floor(this.castPreviewClock * 4.5) % 16;
    const wing = Math.floor(this.castPreviewClock * 3) % 2;

    const cast: { type: EnemyType; hp: number; label: string; sub: string; y: number; col: string }[] = [
      { type: 'boss', hp: 2, label: 'BOSS GALAGA', sub: '2 HITS · TRACTOR BEAM', y: 153, col: '#25e070' },
      { type: 'butterfly', hp: 1, label: 'BUTTERFLY', sub: 'ESCORT SWOOP SQUAD', y: 204, col: '#ff4270' },
      { type: 'bee', hp: 1, label: 'BEE', sub: 'U-TURN LOOP DIVER', y: 255, col: '#ffd82e' },
      { type: 'stingray', hp: 1, label: 'STINGRAY', sub: 'MORPH BONUS 2000', y: 306, col: '#5ce8ff' },
      { type: 'galboss', hp: 1, label: 'FLAGSHIP', sub: 'MORPH BONUS 3000', y: 357, col: '#ffe038' },
    ];

    for (const c of cast) {
      drawEnemySprite(ctx, this.atlas, c.type, c.hp, 68, c.y, rot16, wing);
      this.pixelText(ctx, c.label, 100, c.y - 5, 9, c.col, 'left');
      this.pixelText(ctx, c.sub, 100, c.y + 11, 7, '#cbd4ec', 'left');
    }
  }

  private drawChallengeResult(ctx: CanvasRenderingContext2D): void {
    this.pixelText(ctx, 'RESULTS', SCREEN_W / 2, 138, 12, '#ff2a3c', 'center');
    this.pixelText(ctx, 'NUMBER OF HITS', SCREEN_W / 2 - 64, 192, 9, '#5ce8ff', 'left');
    this.pixelText(
      ctx,
      String(this.challengeDisplayHits),
      SCREEN_W / 2 + 114,
      192,
      10,
      '#ffe038',
      'right'
    );

    if (this.challengeDisplayHits >= this.challengeHits) {
      if (this.challengeHits >= 40) {
        this.pixelText(ctx, 'PERFECT!', SCREEN_W / 2, 244, 15, '#ff2a3c', 'center');
        this.pixelText(ctx, 'SPECIAL BONUS', SCREEN_W / 2, 276, 10, '#ffe038', 'center');
        this.pixelText(ctx, '10000 PTS', SCREEN_W / 2, 300, 12, '#f5f7ff', 'center');
      } else {
        this.pixelText(ctx, 'BONUS', SCREEN_W / 2 - 64, 248, 10, '#5ce8ff', 'left');
        this.pixelText(
          ctx,
          `${this.challengeHits * SCORE_TABLE.challengeHit}`,
          SCREEN_W / 2 + 114,
          248,
          10,
          '#ffe038',
          'right'
        );
      }
    }
  }

  private drawGameOver(ctx: CanvasRenderingContext2D): void {
    const ratio = this.shotsFired > 0 ? ((this.hits / this.shotsFired) * 100).toFixed(1) : '0.0';
    this.pixelText(ctx, 'GAME OVER', SCREEN_W / 2, 123, 16, '#ff2a3c', 'center');
    this.pixelText(ctx, '- RESULTS -', SCREEN_W / 2, 174, 10, '#ffe038', 'center');

    this.pixelText(ctx, 'SHOTS FIRED', 38, 219, 9, '#5ce8ff', 'left');
    this.pixelText(ctx, String(this.shotsFired), 298, 219, 9, '#f5f7ff', 'right');

    this.pixelText(ctx, 'NUMBER OF HITS', 38, 252, 9, '#5ce8ff', 'left');
    this.pixelText(ctx, String(this.hits), 298, 252, 9, '#f5f7ff', 'right');

    this.pixelText(ctx, 'HIT-MISS RATIO', 38, 285, 9, '#ffe038', 'left');
    this.pixelText(ctx, `${ratio}%`, 298, 285, 9, '#ffe038', 'right');

    if (Math.floor(this.clock * 2.5) % 2 === 0) {
      this.pixelText(ctx, 'PRESS START', SCREEN_W / 2, 348, 10, '#f5f7ff', 'center');
    }
  }

  private pixelText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    size: number,
    color: string,
    align: CanvasTextAlign = 'left'
  ): void {
    ctx.font = `${size}px "Press Start 2P", monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, Math.round(x), Math.round(y));
  }
}
