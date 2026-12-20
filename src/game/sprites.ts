import { EnemyType } from './types';

const LOGICAL_SIZE = 36;
const SUPERSAMPLE = 3;
const ATLAS_PX = LOGICAL_SIZE * SUPERSAMPLE; // 108px smooth vector backing per frame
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

type VectorDrawer = (ctx: CanvasRenderingContext2D, wingFrame: number) => void;

function bakeRotatedVector(drawer: VectorDrawer, wingFrame: number, angleIndex: number): HTMLCanvasElement {
  const canvas = makeCanvas(ATLAS_PX, ATLAS_PX);
  const ctx = canvas.getContext('2d')!;
  const theta = (angleIndex * Math.PI * 2) / NUM_ANGLES;
  ctx.save();
  ctx.translate(ATLAS_PX / 2, ATLAS_PX / 2);
  ctx.scale(SUPERSAMPLE, SUPERSAMPLE);
  ctx.rotate(theta);
  drawer(ctx, wingFrame);
  ctx.restore();
  return canvas;
}

function buildVectorSet(drawer: VectorDrawer, frameCount: number): RotatedSpriteSet {
  const frames: HTMLCanvasElement[][] = [];
  for (let f = 0; f < frameCount; f++) {
    const angles: HTMLCanvasElement[] = [];
    for (let a = 0; a < NUM_ANGLES; a++) {
      angles.push(bakeRotatedVector(drawer, f, a));
    }
    frames.push(angles);
  }
  return { frames };
}

function drawMirrorPath(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
  close = true
): void {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const [x, y] = pts[i];
    ctx.lineTo(-x, y);
  }
  if (close) ctx.closePath();
}

function drawGlowHalo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  inner: string,
  outer = 'rgba(0,0,0,0)'
): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// ==================== MODERN SCI-FI CRAFT DESIGNS ====================
// Coordinate frame: centered at (0,0), nose pointing UP (-Y), fits within [-15, 15]

function drawFighterVector(ctx: CanvasRenderingContext2D, rogue: boolean): void {
  // Subtle engine aura
  drawGlowHalo(ctx, -4, 11, 5.5, rogue ? 'rgba(255,80,70,0.55)' : 'rgba(56,220,255,0.65)');
  drawGlowHalo(ctx, 4, 11, 5.5, rogue ? 'rgba(255,80,70,0.55)' : 'rgba(56,220,255,0.65)');

  // Swept wing hull
  drawMirrorPath(ctx, [
    [0, -14.5],
    [2.6, -7.5],
    [4.4, -2.2],
    [11.2, 4.2],
    [13.4, 8.6],
    [11.8, 11.4],
    [8.2, 8.8],
    [5.8, 10.6],
    [2.8, 10.8],
    [1.6, 8.4],
    [0, 9.8],
  ]);
  const hullGrad = ctx.createLinearGradient(0, -14, 0, 12);
  if (rogue) {
    hullGrad.addColorStop(0, '#ff8e96');
    hullGrad.addColorStop(0.32, '#e0243f');
    hullGrad.addColorStop(0.75, '#7c1028');
    hullGrad.addColorStop(1, '#3d0919');
  } else {
    hullGrad.addColorStop(0, '#ffffff');
    hullGrad.addColorStop(0.34, '#d8e9ff');
    hullGrad.addColorStop(0.74, '#7d98c4');
    hullGrad.addColorStop(1, '#3c4d70');
  }
  ctx.fillStyle = hullGrad;
  ctx.fill();
  ctx.strokeStyle = rogue ? 'rgba(255,190,190,0.75)' : 'rgba(180,235,255,0.85)';
  ctx.lineWidth = 0.65;
  ctx.stroke();

  // Wingtip cannon pods & accent blades
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);

    // Outer wing blade stripe
    ctx.beginPath();
    ctx.moveTo(4.2, -0.5);
    ctx.lineTo(10.8, 5.2);
    ctx.lineTo(11.9, 8.8);
    ctx.lineTo(8.8, 7.2);
    ctx.lineTo(4.5, 3.4);
    ctx.closePath();
    ctx.fillStyle = rogue ? '#ffd85c' : '#ff2e58';
    ctx.fill();

    // Forward cannon tip
    ctx.beginPath();
    ctx.moveTo(10.4, 2.0);
    ctx.lineTo(11.6, 2.0);
    ctx.lineTo(11.9, 7.4);
    ctx.lineTo(10.1, 7.4);
    ctx.closePath();
    ctx.fillStyle = rogue ? '#ffe58f' : '#e6f7ff';
    ctx.fill();

    // Glowing cannon emitter tip
    drawGlowHalo(ctx, 11.0, 2.1, 2.2, rogue ? 'rgba(255,215,90,0.9)' : 'rgba(72,240,255,0.95)');

    // Inner wing neon strip
    ctx.beginPath();
    ctx.moveTo(2.9, 1.5);
    ctx.lineTo(4.0, 1.8);
    ctx.lineTo(4.4, 8.2);
    ctx.lineTo(3.1, 8.2);
    ctx.closePath();
    ctx.fillStyle = rogue ? '#ffaa33' : '#38d6ff';
    ctx.fill();

    // Engine nozzle
    ctx.fillStyle = '#182338';
    ctx.fillRect(2.7, 9.6, 2.6, 1.8);
    ctx.fillStyle = rogue ? '#ffaa44' : '#7ef3ff';
    ctx.fillRect(3.0, 10.6, 2.0, 1.1);

    ctx.restore();
  }

  // Sculpted cockpit canopy
  ctx.beginPath();
  ctx.ellipse(0, -3.6, 2.15, 4.9, 0, 0, Math.PI * 2);
  const canopy = ctx.createLinearGradient(-2, -8, 2, 1);
  if (rogue) {
    canopy.addColorStop(0, '#ffe89c');
    canopy.addColorStop(0.55, '#ff881a');
    canopy.addColorStop(1, '#5e1a05');
  } else {
    canopy.addColorStop(0, '#ccfaff');
    canopy.addColorStop(0.45, '#1ca6ff');
    canopy.addColorStop(1, '#08265c');
  }
  ctx.fillStyle = canopy;
  ctx.fill();
  ctx.strokeStyle = rogue ? '#fff0c2' : '#d2f7ff';
  ctx.lineWidth = 0.55;
  ctx.stroke();

  // Canopy specular highlight
  ctx.beginPath();
  ctx.ellipse(-0.65, -5.2, 0.55, 2.0, 0.16, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fill();

  // Nose needle highlight
  ctx.beginPath();
  ctx.moveTo(0, -14.2);
  ctx.lineTo(0.85, -8.8);
  ctx.lineTo(-0.85, -8.8);
  ctx.closePath();
  ctx.fillStyle = rogue ? '#ffd85c' : '#ff3c62';
  ctx.fill();
}

function drawBossVector(ctx: CanvasRenderingContext2D, wingFrame: number, armored: boolean): void {
  const spread = wingFrame === 0 ? 1 : 0.84;

  // Ambient aura
  drawGlowHalo(
    ctx,
    0,
    0,
    16,
    armored ? 'rgba(38,242,140,0.34)' : 'rgba(56,216,255,0.40)'
  );

  // Outer armored carapace wings
  drawMirrorPath(ctx, [
    [0, -12.6],
    [3.6, -10.8],
    [6.6 * spread, -13.2],
    [10.2 * spread, -9.8],
    [14.2 * spread, -4.4],
    [15.0 * spread, 1.8],
    [11.4 * spread, 7.6],
    [7.4 * spread, 11.4],
    [4.4, 9.2],
    [2.6, 12.6],
    [0, 10.6],
  ]);
  const shellGrad = ctx.createLinearGradient(0, -13, 0, 13);
  if (armored) {
    shellGrad.addColorStop(0, '#9dffbe');
    shellGrad.addColorStop(0.32, '#22d474');
    shellGrad.addColorStop(0.75, '#0c7848');
    shellGrad.addColorStop(1, '#063d28');
  } else {
    shellGrad.addColorStop(0, '#ccf7ff');
    shellGrad.addColorStop(0.35, '#28b4ff');
    shellGrad.addColorStop(0.75, '#1458c4');
    shellGrad.addColorStop(1, '#082568');
  }
  ctx.fillStyle = shellGrad;
  ctx.fill();
  ctx.strokeStyle = armored ? 'rgba(170,255,212,0.85)' : 'rgba(180,240,255,0.9)';
  ctx.lineWidth = 0.7;
  ctx.stroke();

  // Inner metallic armor plates & mandibles
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);

    // Wing energy fin
    ctx.beginPath();
    ctx.moveTo(4.4, -7.2);
    ctx.lineTo(12.2 * spread, -3.4);
    ctx.lineTo(12.5 * spread, 1.4);
    ctx.lineTo(6.2 * spread, 3.6);
    ctx.closePath();
    ctx.fillStyle = armored ? '#ffd645' : '#6af0ff';
    ctx.globalAlpha = 0.9;
    ctx.fill();
    ctx.globalAlpha = 1;

    // Wing dark vent groove
    ctx.beginPath();
    ctx.moveTo(5.6 * spread, -3.8);
    ctx.lineTo(10.8 * spread, -1.6);
    ctx.lineTo(10.4 * spread, 0.4);
    ctx.lineTo(5.8 * spread, 0.9);
    ctx.closePath();
    ctx.fillStyle = '#091826';
    ctx.fill();

    // Forward claw mandible
    ctx.beginPath();
    ctx.moveTo(2.4, -10.8);
    ctx.lineTo(4.9, -13.8);
    ctx.lineTo(6.4, -11.4);
    ctx.lineTo(4.3, -8.8);
    ctx.closePath();
    ctx.fillStyle = armored ? '#ffe052' : '#d6f9ff';
    ctx.fill();

    // Crimson eye optic
    ctx.beginPath();
    ctx.ellipse(3.6, -4.6, 1.4, 2.0, -0.25, 0, Math.PI * 2);
    ctx.fillStyle = armored ? '#ff3458' : '#ff5ea8';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(3.3, -5.2, 0.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.restore();
  }

  // Central reactor core
  drawGlowHalo(ctx, 0, 1.4, 6.2, armored ? 'rgba(255,228,88,0.85)' : 'rgba(130,248,255,0.9)');
  ctx.beginPath();
  ctx.moveTo(0, -4.8);
  ctx.lineTo(4.4, 1.0);
  ctx.lineTo(0, 6.8);
  ctx.lineTo(-4.4, 1.0);
  ctx.closePath();
  const coreGrad = ctx.createRadialGradient(0, 0.6, 0.5, 0, 1.0, 5.5);
  coreGrad.addColorStop(0, '#ffffff');
  coreGrad.addColorStop(0.45, armored ? '#ffe047' : '#6af6ff');
  coreGrad.addColorStop(1, armored ? '#ff6a1a' : '#1864e8');
  ctx.fillStyle = coreGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 0.6;
  ctx.stroke();

  // Armored shield arc ring on 2HP green boss
  if (armored) {
    ctx.beginPath();
    ctx.arc(0, 0, 14.2, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.strokeStyle = 'rgba(110, 255, 190, 0.72)';
    ctx.lineWidth = 1.0;
    ctx.stroke();
  }
}

function drawButterflyVector(ctx: CanvasRenderingContext2D, wingFrame: number): void {
  const spread = wingFrame === 0 ? 1 : 0.76;

  drawGlowHalo(ctx, 0, 0, 13.5, 'rgba(255,56,120,0.34)');

  // Outer crimson-magenta plasma wings
  drawMirrorPath(ctx, [
    [0, -9.8],
    [3.8, -11.4],
    [10.2 * spread, -8.8],
    [14.4 * spread, -2.4],
    [11.8 * spread, 3.6],
    [13.0 * spread, 9.0],
    [7.4 * spread, 11.4],
    [3.2, 7.6],
    [0, 10.6],
  ]);
  const wingGrad = ctx.createLinearGradient(0, -11, 0, 11);
  wingGrad.addColorStop(0, '#ff9ecb');
  wingGrad.addColorStop(0.28, '#ff2e6a');
  wingGrad.addColorStop(0.7, '#b0124a');
  wingGrad.addColorStop(1, '#4c072a');
  ctx.fillStyle = wingGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 196, 224, 0.88)';
  ctx.lineWidth = 0.65;
  ctx.stroke();

  // Inner iridescent blue-white wing panels
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);

    ctx.beginPath();
    ctx.moveTo(2.4, -4.6);
    ctx.lineTo(9.8 * spread, -6.2);
    ctx.lineTo(11.4 * spread, -1.2);
    ctx.lineTo(3.4, 2.2);
    ctx.closePath();
    const panel = ctx.createLinearGradient(2, -6, 11, 2);
    panel.addColorStop(0, '#e8fbff');
    panel.addColorStop(0.5, '#5ce4ff');
    panel.addColorStop(1, '#2662ff');
    ctx.fillStyle = panel;
    ctx.fill();

    // Lower neon blade accent
    ctx.beginPath();
    ctx.moveTo(3.0, 3.4);
    ctx.lineTo(9.8 * spread, 4.6);
    ctx.lineTo(7.0 * spread, 9.2);
    ctx.lineTo(2.4, 5.8);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,220,238,0.85)';
    ctx.fill();

    // Swept antenna
    ctx.beginPath();
    ctx.moveTo(1.6, -9.2);
    ctx.quadraticCurveTo(3.6, -12.6, 5.4, -12.4);
    ctx.strokeStyle = '#ff6aa0';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.restore();
  }

  // Sculpted silver center fuselage
  ctx.beginPath();
  ctx.ellipse(0, 0.4, 2.8, 8.8, 0, 0, Math.PI * 2);
  const body = ctx.createLinearGradient(-3, -8, 3, 8);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.5, '#d6e3ff');
  body.addColorStop(1, '#5870a8');
  ctx.fillStyle = body;
  ctx.fill();

  // Visor core
  ctx.beginPath();
  ctx.ellipse(0, -3.4, 1.8, 2.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#38d8ff';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-0.5, -4.0, 0.65, 0, Math.PI * 2);
  ctx.fill();
}

function drawBeeVector(ctx: CanvasRenderingContext2D, wingFrame: number): void {
  const spread = wingFrame === 0 ? 1 : 0.72;

  drawGlowHalo(ctx, 0, 0, 12.5, 'rgba(255,212,56,0.32)');

  // Translucent cyan energy wings
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);

    ctx.beginPath();
    ctx.moveTo(2.4, -3.2);
    ctx.quadraticCurveTo(13.2 * spread, -11.4, 14.2 * spread, -1.6);
    ctx.quadraticCurveTo(11.4 * spread, 4.6, 2.8, 3.0);
    ctx.closePath();
    const wGrad = ctx.createLinearGradient(2, -8, 14, 4);
    wGrad.addColorStop(0, 'rgba(180,250,255,0.92)');
    wGrad.addColorStop(0.55, 'rgba(46,162,255,0.78)');
    wGrad.addColorStop(1, 'rgba(24,62,190,0.65)');
    ctx.fillStyle = wGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(210,250,255,0.9)';
    ctx.lineWidth = 0.6;
    ctx.stroke();

    // Antenna
    ctx.beginPath();
    ctx.moveTo(1.8, -8.8);
    ctx.lineTo(4.6, -12.6);
    ctx.strokeStyle = '#ffe052';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(4.8, -12.8, 0.9, 0, Math.PI * 2);
    ctx.fillStyle = '#fff5b8';
    ctx.fill();

    ctx.restore();
  }

  // Solar-gold armored hornet abdomen & thorax
  ctx.beginPath();
  ctx.moveTo(0, -10.8);
  ctx.bezierCurveTo(6.4, -9.2, 6.8, -1.0, 4.6, 6.6);
  ctx.lineTo(0, 12.6);
  ctx.lineTo(-4.6, 6.6);
  ctx.bezierCurveTo(-6.8, -1.0, -6.4, -9.2, 0, -10.8);
  ctx.closePath();
  const goldGrad = ctx.createLinearGradient(0, -11, 0, 13);
  goldGrad.addColorStop(0, '#fff4a6');
  goldGrad.addColorStop(0.35, '#ffd028');
  goldGrad.addColorStop(0.75, '#e88212');
  goldGrad.addColorStop(1, '#8c3208');
  ctx.fillStyle = goldGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,244,186,0.9)';
  ctx.lineWidth = 0.65;
  ctx.stroke();

  // Crimson racing stripes
  ctx.fillStyle = '#c81e3b';
  ctx.fillRect(-4.6, 0.4, 9.2, 2.0);
  ctx.fillRect(-3.6, 4.4, 7.2, 1.8);

  // Twin ruby visor eyes
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 2.5, -5.2, 1.5, 2.1, side * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ff2852';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 2.2, -5.9, 0.55, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
}

function drawScorpionVector(ctx: CanvasRenderingContext2D, wingFrame: number): void {
  const sway = wingFrame === 0 ? 1 : -1;
  drawGlowHalo(ctx, 0, 0, 14, 'rgba(255,96,48,0.34)');

  // Articulated glowing tail
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.quadraticCurveTo(sway * 7.5, 8.8, sway * 6.4, 13.4);
  ctx.strokeStyle = '#ff5a24';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.stroke();
  drawGlowHalo(ctx, sway * 6.4, 13.2, 3.2, 'rgba(255,230,90,0.95)');

  // Pincers
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(4.0, -2.6);
    ctx.quadraticCurveTo(13.2, -5.8, 11.4, -12.6 + (wingFrame === 0 ? 0 : 1.6));
    ctx.quadraticCurveTo(7.4, -10.4, 6.2, -6.2);
    ctx.closePath();
    const pincer = ctx.createLinearGradient(4, -13, 12, -2);
    pincer.addColorStop(0, '#ff8e5c');
    pincer.addColorStop(0.5, '#ff2644');
    pincer.addColorStop(1, '#700820');
    ctx.fillStyle = pincer;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,212,188,0.85)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
    ctx.restore();
  }

  // Emerald-gold armored carapace
  drawMirrorPath(ctx, [
    [0, -9.8],
    [4.6, -6.4],
    [6.6, -0.4],
    [4.8, 6.2],
    [0, 9.0],
  ]);
  const body = ctx.createLinearGradient(0, -10, 0, 9);
  body.addColorStop(0, '#a8ff8c');
  body.addColorStop(0.4, '#24cc68');
  body.addColorStop(1, '#0e522e');
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = '#ffe052';
  ctx.lineWidth = 0.7;
  ctx.stroke();

  // Golden reactor spine
  ctx.beginPath();
  ctx.ellipse(0, -1.6, 2.2, 5.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe047';
  ctx.fill();
}

function drawStingrayVector(ctx: CanvasRenderingContext2D, wingFrame: number): void {
  const spread = wingFrame === 0 ? 1 : 0.82;
  drawGlowHalo(ctx, 0, -1, 15, 'rgba(32,240,210,0.36)');

  // Luminous whip tail
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.quadraticCurveTo(wingFrame === 0 ? 2.2 : -2.2, 10.5, 0, 14.6);
  ctx.strokeStyle = '#8efcff';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Swept hydrodynamic manta wings
  drawMirrorPath(ctx, [
    [0, -13.2],
    [4.2, -5.6],
    [14.8 * spread, 0.2],
    [10.2 * spread, 5.2],
    [4.4, 5.8],
    [0, 9.2],
  ]);
  const grad = ctx.createRadialGradient(0, -2, 1.5, 0, 0, 15);
  grad.addColorStop(0, '#e6ffff');
  grad.addColorStop(0.32, '#28f0d2');
  grad.addColorStop(0.7, '#0f86b8');
  grad.addColorStop(1, '#073264');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,255,248,0.92)';
  ctx.lineWidth = 0.7;
  ctx.stroke();

  // Glowing wing veins
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.quadraticCurveTo(side * 6.5 * spread, -1.8, side * 11.4 * spread, 0.8);
    ctx.strokeStyle = 'rgba(190,255,255,0.75)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  // Cobalt cockpit jewel
  ctx.beginPath();
  ctx.ellipse(0, -3.2, 2.4, 4.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe047';
  ctx.fill();
  ctx.fillStyle = '#1854ff';
  ctx.beginPath();
  ctx.ellipse(0, -3.2, 1.3, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawGalbossVector(ctx: CanvasRenderingContext2D, wingFrame: number): void {
  const spread = wingFrame === 0 ? 1 : 0.86;
  drawGlowHalo(ctx, 0, -1, 15.5, 'rgba(255,212,64,0.4)');

  // Imperial golden flagship wings
  drawMirrorPath(ctx, [
    [0, -13.6],
    [2.6, -8.8],
    [7.2 * spread, -7.2],
    [14.2 * spread, -1.6],
    [12.6 * spread, 3.8],
    [6.6 * spread, 2.8],
    [8.2 * spread, 9.2],
    [3.8, 11.4],
    [0, 8.6],
  ]);
  const grad = ctx.createLinearGradient(0, -13, 0, 11);
  grad.addColorStop(0, '#fff7ba');
  grad.addColorStop(0.32, '#ffd024');
  grad.addColorStop(0.72, '#d86e10');
  grad.addColorStop(1, '#7c1a14');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,248,200,0.92)';
  ctx.lineWidth = 0.7;
  ctx.stroke();

  // Crimson crests
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(4.2, -5.8);
    ctx.lineTo(12.2 * spread, -1.4);
    ctx.lineTo(10.8 * spread, 1.8);
    ctx.lineTo(4.2, 0.2);
    ctx.closePath();
    ctx.fillStyle = '#ff284c';
    ctx.fill();
    ctx.restore();
  }

  // Sapphire bridge core
  ctx.beginPath();
  ctx.moveTo(0, -6.2);
  ctx.lineTo(3.4, -0.4);
  ctx.lineTo(0, 4.6);
  ctx.lineTo(-3.4, -0.4);
  ctx.closePath();
  ctx.fillStyle = '#38d8ff';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 0.6;
  ctx.stroke();
}

// ==================== MODERN EXPLOSIONS & BADGES ====================

function buildExplosionFrames(isPlayer: boolean): HTMLCanvasElement[] {
  const count = 6;
  const maxLogical = isPlayer ? 56 : 38;
  const pxSize = maxLogical * 2;
  const frames: HTMLCanvasElement[] = [];

  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const c = makeCanvas(pxSize, pxSize);
    const ctx = c.getContext('2d')!;
    const cx = pxSize / 2;
    const cy = pxSize / 2;

    // Expanding shockwave ring
    const ringR = pxSize * (0.14 + t * 0.34);
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = isPlayer
      ? `rgba(110, 232, 255, ${(1 - t) * 0.85})`
      : `rgba(255, 224, 120, ${(1 - t) * 0.85})`;
    ctx.lineWidth = Math.max(1.5, (1 - t) * 7);
    ctx.stroke();

    // Incandescent core fireball
    const coreR = pxSize * (0.34 - Math.abs(t - 0.25) * 0.26);
    if (coreR > 1 && t < 0.85) {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
      g.addColorStop(0, `rgba(255, 255, 255, ${(1 - t * 0.85)})`);
      g.addColorStop(
        0.38,
        isPlayer
          ? `rgba(255, 198, 72, ${(1 - t * 0.8)})`
          : `rgba(255, 212, 82, ${(1 - t * 0.8)})`
      );
      g.addColorStop(
        0.72,
        isPlayer
          ? `rgba(255, 62, 92, ${(1 - t) * 0.85})`
          : `rgba(255, 72, 122, ${(1 - t) * 0.85})`
      );
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Directional radial flare spikes
    const spikes = isPlayer ? 12 : 8;
    for (let s = 0; s < spikes; s++) {
      const a = (s / spikes) * Math.PI * 2 + i * 0.14;
      const inner = pxSize * (0.08 + t * 0.22);
      const outer = pxSize * (0.24 + t * 0.24);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
      ctx.strokeStyle =
        s % 2 === 0
          ? `rgba(255, 245, 200, ${(1 - t) * 0.9})`
          : `rgba(92, 232, 255, ${(1 - t) * 0.85})`;
      ctx.lineWidth = Math.max(1.2, (1 - t) * 3.5);
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    frames.push(c);
  }

  return frames;
}

function buildModernBadge(colorTop: string, colorBottom: string, accent: string, bars: number): HTMLCanvasElement {
  const w = 14;
  const h = 18;
  const scale = 2;
  const c = makeCanvas(w * scale, h * scale);
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);

  // Subtle pole
  ctx.fillStyle = 'rgba(220,235,255,0.85)';
  ctx.fillRect(1.5, 2, 1.4, 14);

  // Sleek angled pennant
  ctx.beginPath();
  ctx.moveTo(2.8, 2);
  ctx.lineTo(12.8, 5.2);
  ctx.lineTo(9.4, 8.6);
  ctx.lineTo(2.8, 10.6);
  ctx.closePath();
  const grad = ctx.createLinearGradient(2.8, 2, 12.8, 10.6);
  grad.addColorStop(0, colorTop);
  grad.addColorStop(1, colorBottom);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 0.5;
  ctx.stroke();

  // Accent chevron/bars
  ctx.fillStyle = accent;
  for (let i = 0; i < bars; i++) {
    ctx.fillRect(4.2 + i * 2.0, 5.2, 1.1, 2.2);
  }

  return c;
}

let cachedAtlas: SpriteAtlas | null = null;

export function getSpriteAtlas(): SpriteAtlas {
  if (cachedAtlas) return cachedAtlas;

  cachedAtlas = {
    fighter: buildVectorSet((ctx) => drawFighterVector(ctx, false), 1),
    captured: buildVectorSet((ctx) => drawFighterVector(ctx, true), 1),
    bossGreen: buildVectorSet((ctx, wf) => drawBossVector(ctx, wf, true), 2),
    bossBlue: buildVectorSet((ctx, wf) => drawBossVector(ctx, wf, false), 2),
    butterfly: buildVectorSet((ctx, wf) => drawButterflyVector(ctx, wf), 2),
    bee: buildVectorSet((ctx, wf) => drawBeeVector(ctx, wf), 2),
    scorpion: buildVectorSet((ctx, wf) => drawScorpionVector(ctx, wf), 2),
    stingray: buildVectorSet((ctx, wf) => drawStingrayVector(ctx, wf), 2),
    galboss: buildVectorSet((ctx, wf) => drawGalbossVector(ctx, wf), 2),
    enemyExplosion: buildExplosionFrames(false),
    playerExplosion: buildExplosionFrames(true),
    stageFlags: {
      f1: buildModernBadge('#5ce8ff', '#1c74ff', '#ffffff', 0),
      f5: buildModernBadge('#ff6e88', '#d4163e', '#ffe052', 1),
      f10: buildModernBadge('#fff07a', '#eb9612', '#183c88', 2),
      f20: buildModernBadge('#7affbe', '#12b862', '#fff07a', 2),
      f30: buildModernBadge('#94c2ff', '#4852ff', '#ff5488', 3),
      f50: buildModernBadge('#ffffff', '#ffd028', '#ff2852', 3),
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
  const half = LOGICAL_SIZE / 2;
  ctx.drawImage(img, x - half, y - half, LOGICAL_SIZE, LOGICAL_SIZE);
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
  const size = LOGICAL_SIZE * scale;
  ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
}
