import { EnemyType } from './types';

type Palette = Record<string, string>;

interface SpriteSpec {
  palette: Palette;
  frames: string[][];
}

const W = '#f5f7ff';
const S = '#c6d2ef'; // cool highlight/shade for extra 24x24 depth
const R = '#ff2a3c';
const K = '#a81224'; // dark crimson edge
const B = '#2a8cff';
const N = '#1854b8'; // deep cobalt
const C = '#5ce8ff';
const Y = '#ffd82e';
const A = '#d99814'; // amber shade
const G = '#25e070';
const D = '#148c46';
const M = '#ff5ea8';
const O = '#ff8a24';

const FIGHTER_PALETTE: Palette = { W, S, R, K, B, C, Y };
const CAPTURED_PALETTE: Palette = {
  W: '#ff3444',
  S: '#ff7078',
  R: '#fff0f2',
  K: '#b01222',
  B: '#ffd447',
  C: '#ff9090',
  Y: '#ffe45e',
};

// 24x24 authentic Galaga Fighter with cockpit canopy, shading, wingtip guns & thruster notches
const FIGHTER_ART: string[] = [
  '...........WW...........',
  '...........WW...........',
  '..........WWWW..........',
  '..........WSSW..........',
  '..........WBBW..........',
  '.........WWCCWW.........',
  '.........WWBBWW.........',
  '.........WWRRWW.........',
  '...W....WWWRRWWW....W...',
  '...W....WWWRRWWW....W...',
  '..RW....WWWWWWWW....WR..',
  '..WW...WWWRWWRWWW...WW..',
  '..WW...WWRWWWWWRW...WW..',
  '.RWW..WWWRWSSWRWWW..WWR.',
  '.RWW.WWWRWWBBWWRWWW.WWR.',
  '.WWW.WWWRWWBBWWRWWW.WWW.',
  'WWKWWWWRRWWBBWWRRWWWWKWW',
  'WWRWWWWWRWWWWWWWRWWWWWRW',
  'WWWWWWWWWWWRRWWWWWWWWWWW',
  'WWWWWWWWWWW..WWWWWWWWWWW',
  'WW..WWWWWWW..WWWWWWW..WW',
  'WW..WWW..WW..WW..WWW..WW',
  'W...WW...W....W...WW...W',
  '....W..............W....',
];

const BOSS_GREEN_PALETTE: Palette = { G, D, Y, A, R, W, B, C };
const BOSS_BLUE_PALETTE: Palette = {
  G: '#32b8ff',
  D: '#1764d8',
  Y: '#e0f8ff',
  A: '#80d8ff',
  R: '#ff4270',
  W: '#ffffff',
  B: '#70f0ff',
  C: '#c4faff',
};

// 24x24 Boss Galaga (2 wing frames: spread vs tucked)
const BOSS_FRAMES: string[][] = [
  // Frame 0: wide wings spread
  [
    '.....YY..........YY.....',
    '....YGGY........YGGY....',
    '...YGGDDY..GG..YDDGGY...',
    '....GGGYYGGGGGGYYGGG....',
    '....GGGGGGGGGGGGGGGG....',
    '...GGGDDRGGGGGGRDDGGG...',
    '...GGDDWWGGGGGGWWDDGG...',
    '..GGGDDWWWGGGGWWWDDGGG..',
    '..GGGGGWWWWWWWWWWGGGGG..',
    '.GGGDDWWYYYYYYYYWWDDGGG.',
    'GGGGDDWWYYAAAAYYWWDDGGGG',
    'GGDDDGGGYYAAAAYYGGGDDDGG',
    'GGDDGGGGGGGGGGGGGGGGDDGG',
    'GDDGGGGRRRGGGGGRRRGGGDDG',
    'GDGGGRRWWGGGGGGWWRRGGGDG',
    'GG..GRGGGGGGGGGGGGRG..GG',
    '....GGG..GG..GG..GGG....',
    '....GG...GG..GG...GG....',
    '...GG....GG..GG....GG...',
    '...G.....GG..GG.....G...',
    '.........G....G.........',
    '........................',
    '........................',
    '........................',
  ],
  // Frame 1: wings tucked inward
  [
    '......YY........YY......',
    '.....YGGY......YGGY.....',
    '....YGGDDY.GG.YDDGGY....',
    '.....GGYYGGGGGGYYGG.....',
    '....GGGGGGGGGGGGGGGG....',
    '...GGGDDRGGGGGGRDDGGG...',
    '...GGDDWWGGGGGGWWDDGG...',
    '...GGDDWWWGGGGWWWDDGG...',
    '..GGGGWWWWWWWWWWWWGGGG..',
    '..GGGWWYYYYYYYYYYWWGGG..',
    '..GGDWWYYAAAAAAYYWWDGG..',
    '..GGDDGGYYAAAAYYGGDDGG..',
    '..GGDGGGGGGGGGGGGGGDGG..',
    '...GGGRRRGGGGGGGRRRGG...',
    '...GGRRWWGGGGGGWWRRGG...',
    '...GGRGGGGGGGGGGGGRGG...',
    '....GGGG.GG..GG.GGGG....',
    '....GGG..GG..GG..GGG....',
    '....GG...GG..GG...GG....',
    '....G....GG..GG....G....',
    '.........G....G.........',
    '........................',
    '........................',
    '........................',
  ],
];

const BUTTERFLY_PALETTE: Palette = { R, K, W, S, B, N, C, Y };

// 24x24 Butterfly (2 crisp flapping wing frames)
const BUTTERFLY_FRAMES: string[][] = [
  // Frame 0: wings wide
  [
    '.......R........R.......',
    '......RR........RR......',
    '.....RR..BBBBBB..RR.....',
    '...RRR..BBCCCCBB..RRR...',
    '..RRRRWWBBBBBBBBWWRRRR..',
    '.RRRRRWWBWWBBWWBWWRRRRR.',
    'RRRRRWWWBWWWWWWBWWWRRRRR',
    'RRRRKWWWWWWWWWWWWWWKRRRR',
    '.RRRKWWWRRRRRRRRWWWKRRR.',
    '..RRRWWWRRKKKKRRWWWRRR..',
    '...RRRWWWRRRRRRWWWRRR...',
    '....RRWWWRRRRRRWWWRR....',
    '...RRRWWWWRRRRWWWWRRR...',
    '..RRRRWWWWWWWWWWWWRRRR..',
    '.RRRRWWWRRRRRRRRWWWRRRR.',
    '.RRRWWW.RRRRRRRR.WWWRRR.',
    '.RRWWK...RR..RR...KWWWR.',
    '..RR......R..R......RR..',
    '..R.......R..R.......R..',
    '........................',
    '........................',
    '........................',
    '........................',
    '........................',
  ],
  // Frame 1: wings folded
  [
    '.......R........R.......',
    '.......R........R.......',
    '......RRBBBBBBBBRR......',
    '.....RRBBCCCCCCBBRR.....',
    '....RRRWWBBBBBBWWRRR....',
    '...RRRRWBWWBBWWBWRRRR...',
    '...RRRKWBWWWWWWBWKRRR...',
    '...RRRWWWWWWWWWWWWRRR...',
    '....RRWWWRRRRRRWWWRR....',
    '....RRWWWRKKKKRWWWRR....',
    '.....RRWWRRRRRRWWRR.....',
    '.....RRWWRRRRRRWWRR.....',
    '....RRWWWRRRRRRWWWRR....',
    '....RRWWWWWWWWWWWWRR....',
    '....RRWWWRRRRRRWWWRR....',
    '.....RWWRRRRRRRRWWR.....',
    '.....RR..RR..RR..RR.....',
    '......R..RR..RR..R......',
    '..........R..R..........',
    '........................',
    '........................',
    '........................',
    '........................',
    '........................',
  ],
];

const BEE_PALETTE: Palette = { Y, A, B, N, C, W, S, R, K };

// 24x24 Bee / Zako (2 wing frames with crisp stripes and eyes)
const BEE_FRAMES: string[][] = [
  // Frame 0: wings wide
  [
    '......YY........YY......',
    '......YYY......YYY......',
    '........BBBBBBBB........',
    '......BBBBBBBBBBBB......',
    '....BBBBNNBBBBNNBBBB....',
    '..CCWWBBWWWWWWWWBBWWCC..',
    '.CCCWWBBWYYYYYYWBBWWCCC.',
    'CCCWWWWYYYYYYYYYYWWWWCCC',
    'CCWWWWYYYYAAAAYYYYWWWWCC',
    '.CCWWWYYYYYYYYYYYYWWWCC.',
    '..CCWW.RRRRRRRRRR.WWCC..',
    '...CC..RRKYYYYKRR..CC...',
    '......RRYYYYYYYYRR......',
    '.......RRRYYYYRRR.......',
    '.......YYYYYYYYYY.......',
    '........RRRRRRRR........',
    '........RRAAAAAR........',
    '.........YYYYYY.........',
    '.........YYAAYY.........',
    '..........YYYY..........',
    '..........YYYY..........',
    '...........YY...........',
    '........................',
    '........................',
  ],
  // Frame 1: wings tucked
  [
    '.......Y........Y.......',
    '.......YY......YY.......',
    '........BBBBBBBB........',
    '......BBBBBBBBBBBB......',
    '....BBBBNNBBBBNNBBBB....',
    '....WWBBWWWWWWWWBBWW....',
    '...CCWBBWYYYYYYWBBWCC...',
    '..CCWWWYYYYYYYYYYWWWCC..',
    '..CCWWYYYYAAAAYYYYWWCC..',
    '...CCWYYYYYYYYYYYYWCC...',
    '....CC.RRRRRRRRRR.CC....',
    '.......RRKYYYYKRR.......',
    '......RRYYYYYYYYRR......',
    '.......RRRYYYYRRR.......',
    '.......YYYYYYYYYY.......',
    '........RRRRRRRR........',
    '........RRAAAAAR........',
    '.........YYYYYY.........',
    '.........YYAAYY.........',
    '..........YYYY..........',
    '..........YYYY..........',
    '...........YY...........',
    '........................',
    '........................',
  ],
];

const SCORPION_PALETTE: Palette = { R, K, Y, A, G, D, W, O };

// 24x24 Scorpion (Sasori) morph enemy
const SCORPION_FRAMES: string[][] = [
  [
    '...RR..............RR...',
    '..RRRR............RRRR..',
    '..RRKR............RKRR..',
    '..RRR....YYYYYY....RRR..',
    '..RRRR..YYWWWWYY..RRRR..',
    '...RRRRRYYAAAAYYRRRRR...',
    '....RRRRGGGGGGGGRRRR....',
    '.....RRGGYYYYYYGGRR.....',
    '...RRRGGYYYYYYYYGGRRR...',
    '....RRGGYYYYYYYYGGRR....',
    '...RRR.GGDGGGGDGG.RRR...',
    '........YYYYYYYY........',
    '.......RRRYYYYRRR.......',
    '........RRKAAKRR........',
    '.........RRRRRR.........',
    '..........OOOO...RR.....',
    '..........OOAOO.RRRR....',
    '..........OOOOOORRRR....',
    '...........OOOOOOOO.....',
    '............RRRRRR......',
    '.............RRRR.......',
    '........................',
    '........................',
    '........................',
  ],
  [
    '....RR............RR....',
    '...RRRR..........RRRR...',
    '...RRKR..........RKRR...',
    '...RRR...YYYYYY...RRR...',
    '...RRRR.YYWWWWYY.RRRR...',
    '....RRRRYYAAAAYYRRRR....',
    '....RRRRGGGGGGGGRRRR....',
    '.....RGGYYYYYYYYGGR.....',
    '....RRGGYYYYYYYYGGRR....',
    '....RRGGYYYYYYYYGGRR....',
    '....RR.GGDGGGGDGG.RR....',
    '........YYYYYYYY........',
    '.......RRRYYYYRRR.......',
    '........RRKAAKRR........',
    '.........RRRRRR.........',
    '.....RR...OOOO..........',
    '....RRRR.OOAOO..........',
    '....RRRROOOOOO..........',
    '.....OOOOOOOO...........',
    '......RRRRRR............',
    '.......RRRR.............',
    '........................',
    '........................',
    '........................',
  ],
];

const STINGRAY_PALETTE: Palette = { G, D, C, W, B, N, Y };

// 24x24 Stingray morph enemy
const STINGRAY_FRAMES: string[][] = [
  [
    '...........CC...........',
    '..........CWWC..........',
    '.........CWWWWC.........',
    '........CGWWWWGC........',
    '.......CGGWWWWGGC.......',
    '......CGGGGBBGGGGC......',
    '...CCCGGGGBYYBGGGGCCC...',
    '..CCGGGGGBBYYBBGGGGGCC..',
    '.CGGGGGGGBBYYBBGGGGGGGC.',
    'CGGGGDDGGBBBBBBGGDDGGGGC',
    'CCGGGDDDGGGGGGGGDDDGGGCC',
    '.CCGGDDDGGGGGGGGDDDGGCC.',
    '..CCCGGGGGGGGGGGGGGCCC..',
    '....CCCGGGGGGGGGGCCC....',
    '......CCCGGGGGGCCC......',
    '........CCGGGGCC........',
    '..........GGGG..........',
    '..........CCCC..........',
    '..........CWWC..........',
    '...........CC...........',
    '...........CC...........',
    '...........W............',
    '........................',
    '........................',
  ],
  [
    '...........CC...........',
    '..........CWWC..........',
    '.........CWWWWC.........',
    '........CGWWWWGC........',
    '.......CGGWWWWGGC.......',
    '......CGGGGBBGGGGC......',
    '....CCGGGGBYYBGGGGCC....',
    '...CGGGGGBBYYBBGGGGGC...',
    '..CGGGGGGBBYYBBGGGGGGC..',
    '..CGGDDGGBBBBBBGGDDGGC..',
    '..CCGGDDGGGGGGGGDDGGCC..',
    '...CCGGDDGGGGGGDDGGCC...',
    '....CCCGGGGGGGGGGCCC....',
    '.....CCCGGGGGGGGCCC.....',
    '.......CCGGGGGGCC.......',
    '........CCGGGGCC........',
    '..........GGGG..........',
    '..........CCCC..........',
    '.........CWWC...........',
    '..........CC............',
    '..........CC............',
    '..........W.............',
    '........................',
    '........................',
  ],
];

const GALBOSS_PALETTE: Palette = { Y, A, R, K, B, N, W, C };

// 24x24 Galaxian Flagship (Galboss) morph enemy
const GALBOSS_FRAMES: string[][] = [
  [
    '...........RR...........',
    '..........RRRR..........',
    '..........RRKR..........',
    '.........YYYYYY.........',
    '...R.....YYAAYY.....R...',
    '..RR....YYWWWWYY....RR..',
    '.RRR...YYYBBBBYYY...RRR.',
    '.RRK...YYBCCCCBYY...KRR.',
    'RRRR..YYYYBBBBYYYY..RRRR',
    'RRRRRYYYYYYYYYYYYYYRRRRR',
    'RRR.YYYYYYBBBBYYYYYY.RRR',
    'RR..YYYBBYYYYYYBBYYY..RR',
    'R...YYYYYYYYYYYYYYYY...R',
    '...RR.YYYYRRRRYYYY.RR...',
    '..RR..YYRRRRRRRRY..RR...',
    '.RR....RRRRRRRRRR...RR..',
    '.R.....RRKRRRRKRR....R..',
    '........YYYYYYYY........',
    '.........RR..RR.........',
    '.........R....R.........',
    '........................',
    '........................',
    '........................',
    '........................',
  ],
  [
    '...........RR...........',
    '..........RRRR..........',
    '..........RRKR..........',
    '.........YYYYYY.........',
    '....R....YYAAYY....R....',
    '...RR...YYWWWWYY...RR...',
    '..RRR..YYYBBBBYYY..RRR..',
    '..RRK..YYBCCCCBYY..KRR..',
    '..RRR.YYYYBBBBYYYY.RRR..',
    '..RRRYYYYYYYYYYYYYYRRR..',
    '..R.YYYYYYBBBBYYYYYY.R..',
    '....YYYBBYYYYYYBBYYY....',
    '....YYYYYYYYYYYYYYYY....',
    '....R.YYYYRRRRYYYY.R....',
    '...RR.YYRRRRRRRRY..RR...',
    '...R...RRRRRRRRRR...R...',
    '.......RRKRRRRKRR.......',
    '........YYYYYYYY........',
    '.........RR..RR.........',
    '.........R....R.........',
    '........................',
    '........................',
    '........................',
    '........................',
  ],
];

const ENEMY_EXPLOSION_PALETTE: Palette = { W, R, Y, C, O };
const PLAYER_EXPLOSION_PALETTE: Palette = { W, R, Y, O, C, M };

const ATLAS_SIZE = 36; // padded so 24x24 rotated 45 deg (diag ~16.3px) never clips corners
const NUM_ANGLES = 16;

export interface RotatedSpriteSet {
  frames: HTMLCanvasElement[][]; // [frameIndex][angle16]
}

export interface SpriteAtlas {
  fighter: RotatedSpriteSet;
  captured: RotatedSpriteSet;
  bossGreen: RotatedSpriteSet;
  bossBlue: RotatedSpriteSet;
  butterfly: RotatedSpriteSet;
  bee: RotatedSpriteSet;
  scorpion: RotatedSpriteSet;
  stingray: RotatedSpriteSet;
  galboss: RotatedSpriteSet;
  enemyExplosion: HTMLCanvasElement[];
  playerExplosion: HTMLCanvasElement[];
  stageFlags: {
    f1: HTMLCanvasElement;
    f5: HTMLCanvasElement;
    f10: HTMLCanvasElement;
    f20: HTMLCanvasElement;
    f30: HTMLCanvasElement;
    f50: HTMLCanvasElement;
  };
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function bakeRotatedBitmap(
  art: string[],
  palette: Palette,
  angleIndex: number
): HTMLCanvasElement {
  const canvas = makeCanvas(ATLAS_SIZE, ATLAS_SIZE);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const h = art.length;
  const w = art[0].length;
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  const ocx = (ATLAS_SIZE - 1) / 2;
  const ocy = (ATLAS_SIZE - 1) / 2;

  const theta = (angleIndex * Math.PI * 2) / NUM_ANGLES;
  const cos = Math.cos(-theta);
  const sin = Math.sin(-theta);

  for (let dy = 0; dy < ATLAS_SIZE; dy++) {
    for (let dx = 0; dx < ATLAS_SIZE; dx++) {
      let sx: number;
      let sy: number;

      if (angleIndex === 0) {
        sx = Math.round(dx - ocx + cx);
        sy = Math.round(dy - ocy + cy);
      } else if (angleIndex === 4) {
        sx = Math.round(dy - ocy + cx);
        sy = Math.round(-(dx - ocx) + cy);
      } else if (angleIndex === 8) {
        sx = Math.round(-(dx - ocx) + cx);
        sy = Math.round(-(dy - ocy) + cy);
      } else if (angleIndex === 12) {
        sx = Math.round(-(dy - ocy) + cx);
        sy = Math.round(dx - ocx + cy);
      } else {
        const rx = dx - ocx;
        const ry = dy - ocy;
        sx = Math.round(rx * cos - ry * sin + cx);
        sy = Math.round(rx * sin + ry * cos + cy);
      }

      if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
        const ch = art[sy][sx];
        if (ch !== '.' && palette[ch]) {
          ctx.fillStyle = palette[ch];
          ctx.fillRect(dx, dy, 1, 1);
        }
      }
    }
  }

  return canvas;
}

function buildRotatedSet(spec: SpriteSpec): RotatedSpriteSet {
  const frames: HTMLCanvasElement[][] = [];
  for (const frameArt of spec.frames) {
    const angles: HTMLCanvasElement[] = [];
    for (let a = 0; a < NUM_ANGLES; a++) {
      angles.push(bakeRotatedBitmap(frameArt, spec.palette, a));
    }
    frames.push(angles);
  }
  return { frames };
}

function buildRawBitmap(art: string[], palette: Palette, scale = 1): HTMLCanvasElement {
  const h = art.length;
  const w = art[0].length;
  const canvas = makeCanvas(Math.ceil(w * scale), Math.ceil(h * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = art[y][x];
      if (ch !== '.' && palette[ch]) {
        ctx.fillStyle = palette[ch];
        const x0 = Math.round(x * scale);
        const y0 = Math.round(y * scale);
        const x1 = Math.round((x + 1) * scale);
        const y1 = Math.round((y + 1) * scale);
        ctx.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
      }
    }
  }
  return canvas;
}

function buildEnemyExplosionFrames(): HTMLCanvasElement[] {
  const sizes = [22, 26, 30, 30];
  return sizes.map((sz, idx) => {
    const c = makeCanvas(sz, sz);
    const ctx = c.getContext('2d')!;
    const cx = sz / 2;
    const cy = sz / 2;

    if (idx === 0) {
      drawBurstBlob(ctx, cx, cy, 6, W, Y, C);
      drawSparkPoints(ctx, cx, cy, 8, 8, W);
    } else if (idx === 1) {
      drawBurstBlob(ctx, cx, cy, 9, W, R, C);
      drawSparkPoints(ctx, cx, cy, 11, 10, Y);
    } else if (idx === 2) {
      drawRingSparks(ctx, cx, cy, 10, 14, R, W, Y);
      drawRingSparks(ctx, cx, cy, 5, 8, C, O, W);
    } else {
      drawRingSparks(ctx, cx, cy, 12, 12, C, R, W);
      drawRingSparks(ctx, cx, cy, 7, 6, Y, W, C);
    }
    return c;
  });
}

function buildPlayerExplosionFrames(): HTMLCanvasElement[] {
  const sizes = [34, 42, 48, 48];
  return sizes.map((sz, idx) => {
    const c = makeCanvas(sz, sz);
    const ctx = c.getContext('2d')!;
    const cx = sz / 2;
    const cy = sz / 2;

    if (idx === 0) {
      drawBurstBlob(ctx, cx, cy, 10, W, Y, R);
      drawSparkPoints(ctx, cx, cy, 13, 8, W);
    } else if (idx === 1) {
      drawBurstBlob(ctx, cx, cy, 15, Y, R, O);
      drawBurstBlob(ctx, cx, cy, 7, W, C, Y);
      drawSparkPoints(ctx, cx, cy, 18, 12, R);
    } else if (idx === 2) {
      drawRingSparks(ctx, cx, cy, 16, 18, R, W, Y);
      drawRingSparks(ctx, cx, cy, 9, 10, C, M, W);
    } else {
      drawRingSparks(ctx, cx, cy, 20, 16, R, Y, C);
      drawRingSparks(ctx, cx, cy, 12, 8, O, W, R);
    }
    return c;
  });
}

function drawBurstBlob(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  c1: string,
  c2: string,
  c3: string
) {
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y);
      const jitter = Math.sin(x * 1.45 + y * 1.15) * 1.4;
      if (d <= r + jitter) {
        ctx.fillStyle = d < r * 0.42 ? c1 : d < r * 0.72 ? c2 : c3;
        ctx.fillRect(Math.round(cx + x), Math.round(cy + y), 1, 1);
      }
    }
  }
}

function drawSparkPoints(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  count: number,
  color: string
) {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(a) * radius);
    const y = Math.round(cy + Math.sin(a) * radius);
    ctx.fillRect(x, y, 2, 2);
  }
}

function drawRingSparks(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  count: number,
  c1: string,
  c2: string,
  c3: string
) {
  const palette = [c1, c2, c3];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.15;
    const rr = radius + ((i % 3) - 1) * 2.1;
    const x = Math.round(cx + Math.cos(a) * rr);
    const y = Math.round(cy + Math.sin(a) * rr);
    ctx.fillStyle = palette[i % palette.length];
    ctx.fillRect(x, y, i % 2 === 0 ? 3 : 2, i % 2 === 0 ? 3 : 2);
  }
}

const FLAG_PALETTE: Palette = {
  B: '#3898ff',
  R: '#ff2b3b',
  Y: '#ffe038',
  G: '#28df74',
  W: '#f5f7ff',
};

const FLAG_1 = [
  'B.....',
  'BBB...',
  'BBBBB.',
  'BBB...',
  'B.....',
  'W.....',
  'W.....',
  'W.....',
  'W.....',
  'W.....',
  'W.....',
  'W.....',
];

const FLAG_5 = [
  'RR......',
  'RRRRR...',
  'RRRRRRR.',
  'RRRRR...',
  'RR......',
  'W.......',
  'W.......',
  'W.......',
  'W.......',
  'W.......',
  'W.......',
  'W.......',
];

const FLAG_10 = [
  'YY..YY...',
  'YYYYYYYY.',
  'YYYYYYYYY',
  'YYBBYYYY.',
  'YY..YY...',
  'W........',
  'W........',
  'W........',
  'W........',
  'W........',
  'W........',
  'W........',
];

const FLAG_20 = [
  'GG..GG..G',
  'GGGGGGGGG',
  'GGYGGGYGG',
  'GGGGGGGGG',
  'GG..GG..G',
  'W........',
  'W........',
  'W........',
  'W........',
  'W........',
  'W........',
  'W........',
];

const FLAG_30 = [
  'BB..RR..B',
  'BBBBBBBB.',
  'RRYYYYRR.',
  'BBBBBBBB.',
  'BB..RR..B',
  'W........',
  'W........',
  'W........',
  'W........',
  'W........',
  'W........',
  'W........',
];

const FLAG_50 = [
  'WWYYYYYWW',
  'YYYYRYYYY',
  'YYRRRRRYY',
  'YYYYRYYYY',
  'WWYYYYYWW',
  'W........',
  'W........',
  'W........',
  'W........',
  'W........',
  'W........',
  'W........',
];

let cachedAtlas: SpriteAtlas | null = null;

export function getSpriteAtlas(): SpriteAtlas {
  if (cachedAtlas) return cachedAtlas;

  cachedAtlas = {
    fighter: buildRotatedSet({ palette: FIGHTER_PALETTE, frames: [FIGHTER_ART] }),
    captured: buildRotatedSet({ palette: CAPTURED_PALETTE, frames: [FIGHTER_ART] }),
    bossGreen: buildRotatedSet({ palette: BOSS_GREEN_PALETTE, frames: BOSS_FRAMES }),
    bossBlue: buildRotatedSet({ palette: BOSS_BLUE_PALETTE, frames: BOSS_FRAMES }),
    butterfly: buildRotatedSet({ palette: BUTTERFLY_PALETTE, frames: BUTTERFLY_FRAMES }),
    bee: buildRotatedSet({ palette: BEE_PALETTE, frames: BEE_FRAMES }),
    scorpion: buildRotatedSet({ palette: SCORPION_PALETTE, frames: SCORPION_FRAMES }),
    stingray: buildRotatedSet({ palette: STINGRAY_PALETTE, frames: STINGRAY_FRAMES }),
    galboss: buildRotatedSet({ palette: GALBOSS_PALETTE, frames: GALBOSS_FRAMES }),
    enemyExplosion: buildEnemyExplosionFrames(),
    playerExplosion: buildPlayerExplosionFrames(),
    stageFlags: {
      f1: buildRawBitmap(FLAG_1, FLAG_PALETTE, 1.5),
      f5: buildRawBitmap(FLAG_5, FLAG_PALETTE, 1.5),
      f10: buildRawBitmap(FLAG_10, FLAG_PALETTE, 1.5),
      f20: buildRawBitmap(FLAG_20, FLAG_PALETTE, 1.5),
      f30: buildRawBitmap(FLAG_30, FLAG_PALETTE, 1.5),
      f50: buildRawBitmap(FLAG_50, FLAG_PALETTE, 1.5),
    },
  };

  return cachedAtlas;
}

export function angleToQuantized16(rad: number): number {
  const twoPi = Math.PI * 2;
  const normalized = ((rad % twoPi) + twoPi) % twoPi;
  return Math.round((normalized / twoPi) * 16) % 16;
}

export function drawEnemySprite(
  ctx: CanvasRenderingContext2D,
  atlas: SpriteAtlas,
  type: EnemyType,
  hp: number,
  x: number,
  y: number,
  angle16: number,
  wingFrame: number
): void {
  let set: RotatedSpriteSet;
  switch (type) {
    case 'boss':
      set = hp >= 2 ? atlas.bossGreen : atlas.bossBlue;
      break;
    case 'butterfly':
      set = atlas.butterfly;
      break;
    case 'bee':
      set = atlas.bee;
      break;
    case 'scorpion':
      set = atlas.scorpion;
      break;
    case 'stingray':
      set = atlas.stingray;
      break;
    case 'galboss':
      set = atlas.galboss;
      break;
    case 'captured':
      set = atlas.captured;
      break;
  }

  const fIdx = wingFrame % set.frames.length;
  const aIdx = ((angle16 % 16) + 16) % 16;
  const img = set.frames[fIdx][aIdx];
  ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2));
}

export function drawFighterSprite(
  ctx: CanvasRenderingContext2D,
  atlas: SpriteAtlas,
  x: number,
  y: number,
  angle16 = 0,
  captured = false,
  scale = 1
): void {
  const set = captured ? atlas.captured : atlas.fighter;
  const aIdx = ((angle16 % 16) + 16) % 16;
  const img = set.frames[0][aIdx];
  if (scale === 1) {
    ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2));
  } else {
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);
    ctx.drawImage(img, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
  }
}

export { ENEMY_EXPLOSION_PALETTE, PLAYER_EXPLOSION_PALETTE };
