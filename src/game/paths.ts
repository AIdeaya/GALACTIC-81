import { SamplePoint, SCREEN_H, SCREEN_W, SPRITE_SCALE, Vec2 } from './types';

interface CubicSeg {
  p0: Vec2;
  p1: Vec2;
  p2: Vec2;
  p3: Vec2;
}

const S = SPRITE_SCALE;
const bx = (v: number) => v * S;
const by = (v: number) => v * S;

function evalCubic(seg: CubicSeg, t: number): Vec2 {
  const u = 1 - t;
  const uu = u * u;
  const uuu = uu * u;
  const tt = t * t;
  const ttt = tt * t;
  return {
    x: uuu * seg.p0.x + 3 * uu * t * seg.p1.x + 3 * u * tt * seg.p2.x + ttt * seg.p3.x,
    y: uuu * seg.p0.y + 3 * uu * t * seg.p1.y + 3 * u * tt * seg.p2.y + ttt * seg.p3.y,
  };
}

/**
 * Sample a sequence of cubic Bézier segments into an arc-length-uniform polyline
 * with precomputed tangent heading angles (0 = facing up -Y, clockwise positive).
 */
export function buildSplinePath(segments: CubicSeg[], samplesPerSeg = 26): SamplePoint[] {
  const raw: Vec2[] = [];
  for (let s = 0; s < segments.length; s++) {
    const start = s === 0 ? 0 : 1;
    for (let i = start; i <= samplesPerSeg; i++) {
      raw.push(evalCubic(segments[s], i / samplesPerSeg));
    }
  }

  const cumLen: number[] = [0];
  let total = 0;
  for (let i = 1; i < raw.length; i++) {
    const dx = raw[i].x - raw[i - 1].x;
    const dy = raw[i].y - raw[i - 1].y;
    total += Math.hypot(dx, dy);
    cumLen.push(total);
  }

  if (total < 1e-3) {
    return [{ x: raw[0].x, y: raw[0].y, angle: 0, t: 0 }];
  }

  const count = Math.max(46, Math.round(total / 2.6));
  const out: SamplePoint[] = [];
  let rawIdx = 0;
  for (let i = 0; i <= count; i++) {
    const target = (i / count) * total;
    while (rawIdx < cumLen.length - 2 && cumLen[rawIdx + 1] < target) {
      rawIdx++;
    }
    const segLen = Math.max(1e-5, cumLen[rawIdx + 1] - cumLen[rawIdx]);
    const localT = (target - cumLen[rawIdx]) / segLen;
    const x = raw[rawIdx].x + (raw[rawIdx + 1].x - raw[rawIdx].x) * localT;
    const y = raw[rawIdx].y + (raw[rawIdx + 1].y - raw[rawIdx].y) * localT;
    out.push({ x, y, angle: 0, t: i / count });
  }

  for (let i = 0; i < out.length; i++) {
    const prev = out[Math.max(0, i - 1)];
    const next = out[Math.min(out.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    if (Math.hypot(dx, dy) > 1e-4) {
      out[i].angle = Math.atan2(dx, -dy);
    } else if (i > 0) {
      out[i].angle = out[i - 1].angle;
    }
  }

  return out;
}

export function samplePathAt(path: SamplePoint[], t: number): SamplePoint {
  if (path.length === 0) return { x: SCREEN_W / 2, y: 0, angle: 0, t: 0 };
  if (t <= 0) return path[0];
  if (t >= 1) return path[path.length - 1];
  const f = t * (path.length - 1);
  const i = Math.floor(f);
  const frac = f - i;
  const a = path[i];
  const b = path[Math.min(path.length - 1, i + 1)];

  let diff = b.angle - a.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  return {
    x: a.x + (b.x - a.x) * frac,
    y: a.y + (b.y - a.y) * frac,
    angle: a.angle + diff * frac,
    t,
  };
}

function mirrorX(segs: CubicSeg[]): CubicSeg[] {
  return segs.map((s) => ({
    p0: { x: SCREEN_W - s.p0.x, y: s.p0.y },
    p1: { x: SCREEN_W - s.p1.x, y: s.p1.y },
    p2: { x: SCREEN_W - s.p2.x, y: s.p2.y },
    p3: { x: SCREEN_W - s.p3.x, y: s.p3.y },
  }));
}

/**
 * 5 authentic Galaga 1981 formation entry waves scaled to 336x432 world coordinates.
 * (hx, hy) are already in world coordinates.
 */
export function buildEntryPath(
  wave: number,
  fromLeft: boolean,
  hx: number,
  hy: number
): SamplePoint[] {
  let base: CubicSeg[];

  if (wave === 0) {
    base = [
      { p0: { x: bx(96), y: by(-18) }, p1: { x: bx(96), y: by(58) }, p2: { x: bx(186), y: by(84) }, p3: { x: bx(176), y: by(148) } },
      { p0: { x: bx(176), y: by(148) }, p1: { x: bx(168), y: by(196) }, p2: { x: bx(96), y: by(196) }, p3: { x: bx(94), y: by(146) } },
      { p0: { x: bx(94), y: by(146) }, p1: { x: bx(92), y: by(112) }, p2: { x: hx, y: hy + by(34) }, p3: { x: hx, y: hy } },
    ];
    if (!fromLeft) {
      base = [
        { p0: { x: bx(128), y: by(-18) }, p1: { x: bx(128), y: by(58) }, p2: { x: bx(38), y: by(84) }, p3: { x: bx(48), y: by(148) } },
        { p0: { x: bx(48), y: by(148) }, p1: { x: bx(56), y: by(196) }, p2: { x: bx(128), y: by(196) }, p3: { x: bx(130), y: by(146) } },
        { p0: { x: bx(130), y: by(146) }, p1: { x: bx(132), y: by(112) }, p2: { x: hx, y: hy + by(34) }, p3: { x: hx, y: hy } },
      ];
    }
    return buildSplinePath(base, 24);
  }

  if (wave === 1 || wave === 2) {
    const segs: CubicSeg[] = [
      { p0: { x: bx(-18), y: by(222) }, p1: { x: bx(48), y: by(214) }, p2: { x: bx(118), y: by(192) }, p3: { x: bx(124), y: by(144) } },
      { p0: { x: bx(124), y: by(144) }, p1: { x: bx(130), y: by(98) }, p2: { x: bx(64), y: by(96) }, p3: { x: bx(64), y: by(144) } },
      { p0: { x: bx(64), y: by(144) }, p1: { x: bx(64), y: by(184) }, p2: { x: bx(112), y: by(190) }, p3: { x: bx(118), y: by(142) } },
      { p0: { x: bx(118), y: by(142) }, p1: { x: bx(122), y: by(108) }, p2: { x: hx, y: hy + by(30) }, p3: { x: hx, y: hy } },
    ];
    if (wave === 2) {
      const m = mirrorX(segs);
      m[m.length - 1].p2 = { x: hx, y: hy + by(30) };
      m[m.length - 1].p3 = { x: hx, y: hy };
      return buildSplinePath(m, 22);
    }
    return buildSplinePath(segs, 22);
  }

  const highSegs: CubicSeg[] = [
    { p0: { x: bx(40), y: by(-18) }, p1: { x: bx(40), y: by(66) }, p2: { x: bx(170), y: by(92) }, p3: { x: bx(162), y: by(158) } },
    { p0: { x: bx(162), y: by(158) }, p1: { x: bx(154), y: by(204) }, p2: { x: bx(86), y: by(202) }, p3: { x: bx(78), y: by(152) } },
    { p0: { x: bx(78), y: by(152) }, p1: { x: bx(72), y: by(118) }, p2: { x: hx, y: hy + by(30) }, p3: { x: hx, y: hy } },
  ];
  if (wave === 4) {
    const m = mirrorX(highSegs);
    m[m.length - 1].p2 = { x: hx, y: hy + by(30) };
    m[m.length - 1].p3 = { x: hx, y: hy };
    return buildSplinePath(m, 24);
  }
  return buildSplinePath(highSegs, 24);
}

/**
 * Challenging Stage choreography waves scaled to 336x432
 */
export function buildChallengeWavePath(
  stage: number,
  wave: number,
  fromLeft: boolean
): SamplePoint[] {
  const variant = Math.floor((stage - 3) / 4) % 3;
  let segs: CubicSeg[];

  if (wave === 0) {
    segs = [
      { p0: { x: bx(96), y: by(-18) }, p1: { x: bx(96), y: by(62) }, p2: { x: bx(180), y: by(80) }, p3: { x: bx(178), y: by(148) } },
      { p0: { x: bx(178), y: by(148) }, p1: { x: bx(176), y: by(214) }, p2: { x: bx(74), y: by(224) }, p3: { x: bx(56), y: by(158) } },
      { p0: { x: bx(56), y: by(158) }, p1: { x: bx(40), y: by(98) }, p2: { x: bx(112), y: by(74) }, p3: { x: bx(248), y: by(18) } },
    ];
    if (!fromLeft) segs = mirrorX(segs);
  } else if (wave === 1 || wave === 2) {
    segs = [
      { p0: { x: bx(-18), y: by(204) }, p1: { x: bx(52), y: by(188) }, p2: { x: bx(120), y: by(150) }, p3: { x: bx(122), y: by(102) } },
      { p0: { x: bx(122), y: by(102) }, p1: { x: bx(124), y: by(54) }, p2: { x: bx(64), y: by(56) }, p3: { x: bx(62), y: by(108) } },
      { p0: { x: bx(62), y: by(108) }, p1: { x: bx(60), y: by(172) }, p2: { x: bx(162), y: by(188) }, p3: { x: bx(252), y: by(116) } },
    ];
    if (wave === 2) segs = mirrorX(segs);
  } else if (wave === 3) {
    segs =
      variant === 1
        ? [
            { p0: { x: bx(112), y: by(-18) }, p1: { x: bx(30), y: by(60) }, p2: { x: bx(202), y: by(120) }, p3: { x: bx(112), y: by(184) } },
            { p0: { x: bx(112), y: by(184) }, p1: { x: bx(28), y: by(242) }, p2: { x: bx(30), y: by(110) }, p3: { x: bx(252), y: by(40) } },
          ]
        : [
            { p0: { x: bx(42), y: by(-18) }, p1: { x: bx(36), y: by(80) }, p2: { x: bx(156), y: by(92) }, p3: { x: bx(166), y: by(168) } },
            { p0: { x: bx(166), y: by(168) }, p1: { x: bx(174), y: by(224) }, p2: { x: bx(74), y: by(234) }, p3: { x: bx(42), y: by(174) } },
            { p0: { x: bx(42), y: by(174) }, p1: { x: bx(20), y: by(132) }, p2: { x: bx(68), y: by(44) }, p3: { x: bx(146), y: by(-24) } },
          ];
  } else {
    segs = [
      { p0: { x: bx(182), y: by(-18) }, p1: { x: bx(188), y: by(80) }, p2: { x: bx(68), y: by(92) }, p3: { x: bx(58), y: by(168) } },
      { p0: { x: bx(58), y: by(168) }, p1: { x: bx(50), y: by(224) }, p2: { x: bx(150), y: by(234) }, p3: { x: bx(182), y: by(174) } },
      { p0: { x: bx(182), y: by(174) }, p1: { x: bx(204), y: by(132) }, p2: { x: bx(156), y: by(44) }, p3: { x: bx(78), y: by(-24) } },
    ];
  }

  return buildSplinePath(segs, 26);
}

export function buildBeeDivePath(
  startX: number,
  startY: number,
  targetX: number,
  side: number
): SamplePoint[] {
  const loopX = Math.max(bx(18), Math.min(SCREEN_W - bx(18), startX + side * bx(38)));
  const midX = Math.max(bx(20), Math.min(SCREEN_W - bx(20), targetX + side * bx(12)));
  const exitX = Math.max(bx(14), Math.min(SCREEN_W - bx(14), targetX - side * bx(26)));
  const segs: CubicSeg[] = [
    {
      p0: { x: startX, y: startY },
      p1: { x: startX + side * bx(18), y: startY - by(34) },
      p2: { x: loopX + side * bx(14), y: startY - by(12) },
      p3: { x: loopX, y: startY + by(26) },
    },
    {
      p0: { x: loopX, y: startY + by(26) },
      p1: { x: loopX - side * bx(12), y: startY + by(72) },
      p2: { x: midX + side * bx(32), y: by(192) },
      p3: { x: midX, y: by(232) },
    },
    {
      p0: { x: midX, y: by(232) },
      p1: { x: midX - side * bx(18), y: by(256) },
      p2: { x: exitX, y: by(274) },
      p3: { x: exitX, y: SCREEN_H + by(22) },
    },
  ];
  return buildSplinePath(segs, 22);
}

export function buildButterflyDivePath(
  startX: number,
  startY: number,
  targetX: number,
  side: number
): SamplePoint[] {
  const swing1 = Math.max(bx(20), Math.min(SCREEN_W - bx(20), startX + side * bx(46)));
  const swing2 = Math.max(bx(22), Math.min(SCREEN_W - bx(22), (startX + targetX) * 0.5 - side * bx(44)));
  const exitX = Math.max(bx(16), Math.min(SCREEN_W - bx(16), targetX + side * bx(22)));
  const segs: CubicSeg[] = [
    {
      p0: { x: startX, y: startY },
      p1: { x: startX + side * bx(24), y: startY - by(30) },
      p2: { x: swing1 + side * bx(8), y: startY + by(20) },
      p3: { x: swing1 - side * bx(12), y: startY + by(66) },
    },
    {
      p0: { x: swing1 - side * bx(12), y: startY + by(66) },
      p1: { x: swing1 - side * bx(50), y: startY + by(114) },
      p2: { x: swing2 - side * bx(18), y: by(178) },
      p3: { x: swing2 + side * bx(18), y: by(214) },
    },
    {
      p0: { x: swing2 + side * bx(18), y: by(214) },
      p1: { x: targetX, y: by(242) },
      p2: { x: exitX, y: by(266) },
      p3: { x: exitX, y: SCREEN_H + by(22) },
    },
  ];
  return buildSplinePath(segs, 22);
}

export function buildBossDivePath(
  startX: number,
  startY: number,
  targetX: number,
  side: number
): SamplePoint[] {
  const arcX = Math.max(bx(26), Math.min(SCREEN_W - bx(26), startX + side * bx(54)));
  const swoopX = Math.max(bx(30), Math.min(SCREEN_W - bx(30), targetX));
  const segs: CubicSeg[] = [
    {
      p0: { x: startX, y: startY },
      p1: { x: startX + side * bx(26), y: startY - by(32) },
      p2: { x: arcX + side * bx(16), y: startY + by(24) },
      p3: { x: arcX - side * bx(10), y: startY + by(76) },
    },
    {
      p0: { x: arcX - side * bx(10), y: startY + by(76) },
      p1: { x: arcX - side * bx(64), y: by(162) },
      p2: { x: swoopX + side * bx(34), y: by(204) },
      p3: { x: swoopX, y: by(248) },
    },
    {
      p0: { x: swoopX, y: by(248) },
      p1: { x: swoopX - side * bx(16), y: by(270) },
      p2: { x: swoopX - side * bx(20), y: SCREEN_H + by(8) },
      p3: { x: swoopX - side * bx(24), y: SCREEN_H + by(24) },
    },
  ];
  return buildSplinePath(segs, 24);
}

export function buildBeamDivePath(
  startX: number,
  startY: number,
  beamX: number,
  beamY = by(158)
): SamplePoint[] {
  const side = startX < SCREEN_W / 2 ? 1 : -1;
  const clampedX = Math.max(bx(36), Math.min(SCREEN_W - bx(36), beamX));
  const segs: CubicSeg[] = [
    {
      p0: { x: startX, y: startY },
      p1: { x: startX + side * bx(26), y: startY - by(28) },
      p2: { x: startX + side * bx(52), y: startY + by(34) },
      p3: { x: (startX + clampedX) * 0.5 + side * bx(16), y: by(112) },
    },
    {
      p0: { x: (startX + clampedX) * 0.5 + side * bx(16), y: by(112) },
      p1: { x: clampedX + side * bx(34), y: by(136) },
      p2: { x: clampedX, y: beamY - by(20) },
      p3: { x: clampedX, y: beamY },
    },
  ];
  return buildSplinePath(segs, 22);
}

export function buildMorphDivePath(
  startX: number,
  startY: number,
  targetX: number,
  side: number,
  offsetIdx: number
): SamplePoint[] {
  const spread = (offsetIdx - 1) * bx(18);
  const loopX = Math.max(bx(24), Math.min(SCREEN_W - bx(24), startX + side * bx(58) + spread * 0.4));
  const segs: CubicSeg[] = [
    {
      p0: { x: startX, y: startY },
      p1: { x: startX - side * bx(24), y: startY - by(26) },
      p2: { x: loopX, y: startY - by(20) },
      p3: { x: loopX, y: startY + by(42) },
    },
    {
      p0: { x: loopX, y: startY + by(42) },
      p1: { x: loopX - side * bx(72), y: by(162) },
      p2: { x: targetX + spread + side * bx(36), y: by(196) },
      p3: { x: targetX + spread, y: by(242) },
    },
    {
      p0: { x: targetX + spread, y: by(242) },
      p1: { x: targetX + spread - side * bx(18), y: by(266) },
      p2: { x: targetX + spread, y: SCREEN_H + by(10) },
      p3: { x: targetX + spread, y: SCREEN_H + by(24) },
    },
  ];
  return buildSplinePath(segs, 24);
}
