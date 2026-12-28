import baseLightSrc from '../../assets/images/face_base_light_1798453025027.jpg';
import baseDeepSrc from '../../assets/images/face_base_deep_1798453026171.jpg';
import eyesGridSrc from '../../assets/images/face_eyes_grid_1798453027337.jpg';
import mouthsGridSrc from '../../assets/images/face_mouths_grid_1798453029253.jpg';
import hairGridSrc from '../../assets/images/face_hair_grid_1798453028456.jpg';
import beardsGridSrc from '../../assets/images/face_beards_grid_1798453030506.jpg';

export interface FaceParams {
  id: string;
  name?: string;
  nationality?: string;
  age?: number;
  positionGroup?: 'GK' | 'DEF' | 'MID' | 'FWD';
  primaryColor?: string;
  secondaryColor?: string;
  gkColor?: string;
}

// Per-base anatomical anchors inside each quadrant (0..1 normalized)
interface BaseFaceMeta {
  atlas: 'light' | 'deep';
  col: number;
  row: number;
  tone: 'fair' | 'nordic' | 'olive' | 'asian' | 'tan' | 'brown' | 'dark' | 'ebony';
  eyeY: number;
  eyeSpan: number;
  eyeHalfDist: number;
  mouthY: number;
  mouthWidth: number;
  chinY: number;
  crownY: number;
  templeLeft: number;
  templeRight: number;
  shoulderTopY: number;
}

const BASE_FACES: BaseFaceMeta[] = [
  // Light atlas (2x2)
  { atlas: 'light', col: 0, row: 0, tone: 'fair',   eyeY: 0.402, eyeSpan: 0.415, eyeHalfDist: 0.118, mouthY: 0.652, mouthWidth: 0.195, chinY: 0.790, crownY: 0.055, templeLeft: 0.258, templeRight: 0.742, shoulderTopY: 0.885 },
  { atlas: 'light', col: 1, row: 0, tone: 'nordic', eyeY: 0.402, eyeSpan: 0.415, eyeHalfDist: 0.118, mouthY: 0.646, mouthWidth: 0.195, chinY: 0.800, crownY: 0.055, templeLeft: 0.258, templeRight: 0.742, shoulderTopY: 0.890 },
  { atlas: 'light', col: 0, row: 1, tone: 'olive',  eyeY: 0.400, eyeSpan: 0.420, eyeHalfDist: 0.120, mouthY: 0.656, mouthWidth: 0.205, chinY: 0.790, crownY: 0.055, templeLeft: 0.258, templeRight: 0.742, shoulderTopY: 0.890 },
  { atlas: 'light', col: 1, row: 1, tone: 'asian',  eyeY: 0.405, eyeSpan: 0.410, eyeHalfDist: 0.116, mouthY: 0.665, mouthWidth: 0.185, chinY: 0.790, crownY: 0.055, templeLeft: 0.262, templeRight: 0.738, shoulderTopY: 0.890 },
  // Deep atlas (2x2)
  { atlas: 'deep',  col: 0, row: 0, tone: 'tan',    eyeY: 0.405, eyeSpan: 0.425, eyeHalfDist: 0.121, mouthY: 0.660, mouthWidth: 0.205, chinY: 0.815, crownY: 0.045, templeLeft: 0.258, templeRight: 0.742, shoulderTopY: 0.900 },
  { atlas: 'deep',  col: 1, row: 0, tone: 'brown',  eyeY: 0.402, eyeSpan: 0.425, eyeHalfDist: 0.121, mouthY: 0.660, mouthWidth: 0.215, chinY: 0.825, crownY: 0.045, templeLeft: 0.256, templeRight: 0.744, shoulderTopY: 0.900 },
  { atlas: 'deep',  col: 0, row: 1, tone: 'dark',   eyeY: 0.404, eyeSpan: 0.430, eyeHalfDist: 0.123, mouthY: 0.666, mouthWidth: 0.218, chinY: 0.820, crownY: 0.045, templeLeft: 0.256, templeRight: 0.744, shoulderTopY: 0.900 },
  { atlas: 'deep',  col: 1, row: 1, tone: 'ebony',  eyeY: 0.404, eyeSpan: 0.430, eyeHalfDist: 0.123, mouthY: 0.672, mouthWidth: 0.225, chinY: 0.820, crownY: 0.045, templeLeft: 0.256, templeRight: 0.744, shoulderTopY: 0.900 },
];

const HAIR_STYLE_ANCHORS: Array<{ widthMult: number; topOffset: number; yStretch: number }> = [
  { widthMult: 1.06, topOffset: 0.022, yStretch: 0.90 }, // 0 high-fade short crop
  { widthMult: 1.15, topOffset: 0.052, yStretch: 0.96 }, // 1 rounded afro taper
  { widthMult: 1.12, topOffset: 0.036, yStretch: 0.94 }, // 2 classic side part
  { widthMult: 1.17, topOffset: 0.042, yStretch: 1.02 }, // 3 messy fringe crop
  { widthMult: 1.12, topOffset: 0.070, yStretch: 0.98 }, // 4 curly high-top
  { widthMult: 1.10, topOffset: 0.035, yStretch: 0.96 }, // 5 slicked-back
  { widthMult: 1.26, topOffset: 0.032, yStretch: 1.12 }, // 6 curtain flow
  { widthMult: 1.07, topOffset: 0.026, yStretch: 0.94 }, // 7 braided cornrows
  { widthMult: 1.13, topOffset: 0.054, yStretch: 0.96 }, // 8 swept quiff
];

// Hair tints expressed as dark-root + highlight RGB targets (zero flat milky lift!)
const HAIR_TINTS: Array<{ name: string; base: [number, number, number]; hi: [number, number, number] }> = [
  { name: 'jet',      base: [16, 16, 18],    hi: [54, 52, 56] },
  { name: 'espresso', base: [30, 21, 15],    hi: [86, 63, 46] },
  { name: 'chestnut', base: [52, 30, 17],    hi: [130, 82, 48] },
  { name: 'ltbrown',  base: [72, 48, 28],    hi: [162, 118, 72] },
  { name: 'blonde',   base: [108, 82, 40],   hi: [204, 168, 96] },
  { name: 'ashblond', base: [92, 82, 62],    hi: [176, 162, 128] },
  { name: 'auburn',   base: [76, 28, 15],    hi: [168, 72, 36] },
  { name: 'saltpep',  base: [58, 60, 64],    hi: [172, 176, 182] },
];

const BEARD_SCALES: Array<{ wMult: number; yTopFrac: number; hFrac: number; alpha: number }> = [
  { wMult: 0.86, yTopFrac: 0.528, hFrac: 0.275, alpha: 0.62 },
  { wMult: 0.90, yTopFrac: 0.528, hFrac: 0.285, alpha: 0.78 },
  { wMult: 0.93, yTopFrac: 0.522, hFrac: 0.295, alpha: 0.90 },
  { wMult: 0.97, yTopFrac: 0.522, hFrac: 0.315, alpha: 0.92 },
  { wMult: 0.44, yTopFrac: 0.595, hFrac: 0.215, alpha: 0.90 },
  { wMult: 0.40, yTopFrac: 0.595, hFrac: 0.135, alpha: 0.88 },
  { wMult: 0.88, yTopFrac: 0.568, hFrac: 0.235, alpha: 0.82 },
  { wMult: 0.96, yTopFrac: 0.522, hFrac: 0.315, alpha: 0.90 },
  { wMult: 0.42, yTopFrac: 0.606, hFrac: 0.195, alpha: 0.88 },
];

const PORTRAIT_SIZE = 160;
const MAX_PORTRAIT_CACHE = 600;

// ---- Helpers ----

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed: number): () => number {
  let s = seed || 1;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function pick<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function parseHex(hex?: string, fallback: [number, number, number] = [42, 52, 61]): [number, number, number] {
  if (!hex || typeof hex !== 'string') return fallback;
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || fallback[0],
      parseInt(clean[1] + clean[1], 16) || fallback[1],
      parseInt(clean[2] + clean[2], 16) || fallback[2],
    ];
  }
  if (clean.length >= 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || fallback[0],
      parseInt(clean.slice(2, 4), 16) || fallback[1],
      parseInt(clean.slice(4, 6), 16) || fallback[2],
    ];
  }
  return fallback;
}

function yieldTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

// ---- Atlas Extraction (Compact resolution + 100% clean alpha!) ----

interface PatchCanvas {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

interface EyePairFeature {
  eyeballs: HTMLCanvasElement;
  brows: HTMLCanvasElement;
  w: number;
  h: number;
  leftCenterX: number;
  rightCenterX: number;
  eyeCenterY: number;
}

interface MouthFeature {
  lips: HTMLCanvasElement;
  w: number;
  h: number;
  srcLipRGB: [number, number, number];
}

interface BaseSamples {
  skinRGB: [number, number, number];
  lipRGB: [number, number, number];
}

interface AtlasBundle {
  baseCanvases: HTMLCanvasElement[];
  baseSamples: BaseSamples[];
  eyes: EyePairFeature[];
  mouths: MouthFeature[];
  hairs: PatchCanvas[];
  beards: PatchCanvas[];
}

let atlasPromise: Promise<AtlasBundle> | null = null;
const portraitCache = new Map<string, string>();
const tintedHairCache = new Map<string, HTMLCanvasElement>();
const tintedBeardCache = new Map<string, HTMLCanvasElement>();
const tintedBrowCache = new Map<string, HTMLCanvasElement>();
const tintedMouthCache = new Map<string, HTMLCanvasElement>();
const hairShadowCache = new Map<number, HTMLCanvasElement>();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/**
 * Extract pure dark hair or facial hair strands from a white backdrop.
 * Removes 100% of off-white JPEG noise, curl gaps, braid scalp partings,
 * mouth-hole white, and soft gray halos by encoding strand coverage in alpha
 * and normalizing strand luminance into a clean dark-to-highlight range.
 */
function extractHairOrBeardPatch(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  targetMaxDim: number,
  opts: {
    lowCut: number;
    highCut: number;
    whiteKillOffset: number;
    gamma?: number;
    isBeard?: boolean;
  }
): PatchCanvas {
  const scale = Math.min(1, targetMaxDim / Math.max(sw, sh));
  const dw = Math.max(16, Math.round(sw * scale));
  const dh = Math.max(16, Math.round(sh * scale));

  const tmp = makeCanvas(dw, dh);
  const tctx = tmp.getContext('2d', { willReadFrequently: true })!;
  tctx.imageSmoothingEnabled = true;
  tctx.imageSmoothingQuality = 'high';
  tctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);

  const id = tctx.getImageData(0, 0, dw, dh);
  const d = id.data;

  // Measure actual corner white luminance so subtle off-white JPEG backdrops vanish cleanly
  let bgSum = 0;
  let bgCount = 0;
  const sampleMargin = 3;
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      if (
        (x < sampleMargin || x >= dw - sampleMargin) &&
        (y < sampleMargin || y >= dh - sampleMargin)
      ) {
        const i = (y * dw + x) * 4;
        bgSum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        bgCount++;
      }
    }
  }
  const bgLuma = bgCount > 0 ? clamp(bgSum / bgCount, 232, 255) : 252;
  const whiteKill = bgLuma - opts.whiteKillOffset;
  const gamma = opts.gamma ?? 1.0;

  let minX = dw, minY = dh, maxX = 0, maxY = 0;

  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const i = (y * dw + x) * 4;
      // Guard outermost 1px edge so stray grid-line residue can never survive
      if (x === 0 || y === 0 || x === dw - 1 || y === dh - 1) {
        d[i + 3] = 0;
        continue;
      }

      const r = d[i], g = d[i + 1], b = d[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;

      // Hard-kill bright low-saturation backdrop pixels (eliminates ALL haze & curl/scalp pockets)
      if (luma >= whiteKill && sat < 24) {
        d[i + 3] = 0;
        continue;
      }

      // Compute clean strand coverage directly from darkness relative to white backdrop
      const metric = luma * 0.62 + maxC * 0.38;
      let a = 1 - smoothstep(opts.lowCut, opts.highCut, metric);
      if (gamma !== 1.0 && a > 0) {
        a = Math.pow(a, gamma);
      }
      // Trim ultra-faint background dust completely
      if (a < (opts.isBeard ? 0.08 : 0.11)) {
        d[i + 3] = 0;
        continue;
      }

      // Un-matte strictly to recover natural dark hair tone & sheen WITHOUT bright white fringes
      const denom = Math.max(0.28, a);
      const rawTone = clamp((luma - bgLuma * (1 - a)) / denom, 8, 155);
      // Compress into neutral dark-to-glossy luminance (0..255) for clean tint mapping
      const normShade = clampByte(smoothstep(10, 128, rawTone) * 235);

      d[i] = normShade;
      d[i + 1] = normShade;
      d[i + 2] = normShade;
      d[i + 3] = Math.round(clamp(a, 0, 1) * 255);

      if (d[i + 3] > 28) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  tctx.putImageData(id, 0, 0);

  if (maxX <= minX || maxY <= minY) return { canvas: tmp, w: dw, h: dh };
  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const out = makeCanvas(cw, ch);
  out.getContext('2d')!.drawImage(tmp, minX, minY, cw, ch, 0, 0, cw, ch);
  return { canvas: out, w: cw, h: ch };
}

function makeDarkSilhouette(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#0B0E11';
  ctx.fillRect(0, 0, src.width, src.height);
  return c;
}

// Separate eye cell into compact eyeball apertures + eyebrow hair mask
function extractEyePairFeature(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number
): EyePairFeature {
  const scale = Math.min(1, 168 / Math.max(sw, sh));
  const dw = Math.max(24, Math.round(sw * scale));
  const dh = Math.max(24, Math.round(sh * scale));

  const tmp = makeCanvas(dw, dh);
  const tctx = tmp.getContext('2d', { willReadFrequently: true })!;
  tctx.imageSmoothingEnabled = true;
  tctx.imageSmoothingQuality = 'high';
  tctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
  const sd = tctx.getImageData(0, 0, dw, dh).data;

  // Find non-white band containing the eyes + brows
  let minX = dw, minY = dh, maxX = 0, maxY = 0;
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const i = (y * dw + x) * 4;
      if (Math.min(sd[i], sd[i + 1], sd[i + 2]) < 236) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  const cw = Math.max(1, maxX - minX + 1);
  const ch = Math.max(1, maxY - minY + 1);

  const crop = makeCanvas(cw, ch);
  const cctx = crop.getContext('2d', { willReadFrequently: true })!;
  cctx.drawImage(tmp, minX, minY, cw, ch, 0, 0, cw, ch);
  const cData = cctx.getImageData(0, 0, cw, ch).data;

  // Bridge skin luminance
  let skinLumaSum = 0;
  let skinCount = 0;
  for (let y = Math.floor(ch * 0.42); y < Math.floor(ch * 0.85); y++) {
    for (let x = Math.floor(cw * 0.44); x < Math.floor(cw * 0.56); x++) {
      const i = (y * cw + x) * 4;
      const l = 0.299 * cData[i] + 0.587 * cData[i + 1] + 0.114 * cData[i + 2];
      if (l > 55 && l < 238) {
        skinLumaSum += l;
        skinCount++;
      }
    }
  }
  const skinLuma = skinCount > 0 ? skinLumaSum / skinCount : 170;

  // Proportional pupil search offsets (resolution-independent)
  const kRad = Math.max(2, Math.round(cw * 0.02));
  const scleraA = Math.max(4, Math.round(cw * 0.045));
  const scleraB = Math.max(7, Math.round(cw * 0.068));

  const findPupil = (x0: number, x1: number) => {
    let bestX = Math.round((x0 + x1) / 2);
    let bestY = Math.round(ch * 0.62);
    let bestScore = -1e9;
    const yStart = Math.floor(ch * 0.44);
    const yEnd = Math.floor(ch * 0.86);
    for (let y = yStart; y < yEnd; y++) {
      for (let x = x0; x < x1; x++) {
        let sumL = 0;
        let cnt = 0;
        for (let dy = -kRad; dy <= kRad; dy += Math.max(1, kRad)) {
          for (let dx = -kRad; dx <= kRad; dx += Math.max(1, kRad)) {
            const xx = clamp(x + dx, 0, cw - 1);
            const yy = clamp(y + dy, 0, ch - 1);
            const idx = (yy * cw + xx) * 4;
            sumL += 0.299 * cData[idx] + 0.587 * cData[idx + 1] + 0.114 * cData[idx + 2];
            cnt++;
          }
        }
        let brightNearby = 0;
        for (const ox of [-scleraB, -scleraA, scleraA, scleraB]) {
          const xx = clamp(x + ox, 0, cw - 1);
          const idx = (y * cw + xx) * 4;
          const l = 0.299 * cData[idx] + 0.587 * cData[idx + 1] + 0.114 * cData[idx + 2];
          if (l > skinLuma * 0.96) brightNearby += l;
        }
        const score = (255 - sumL / cnt) * 1.6 + brightNearby * 0.35;
        if (score > bestScore) {
          bestScore = score;
          bestX = x;
          bestY = y;
        }
      }
    }
    return { x: bestX, y: bestY };
  };

  const leftPupil = findPupil(Math.floor(cw * 0.10), Math.floor(cw * 0.42));
  const rightPupil = findPupil(Math.floor(cw * 0.58), Math.floor(cw * 0.90));
  const eyeY = (leftPupil.y + rightPupil.y) / 2;

  const interDist = Math.max(cw * 0.35, rightPupil.x - leftPupil.x);
  const eyeRx = interDist * 0.265;
  const eyeRy = eyeRx * 0.46;

  const eyeballs = makeCanvas(cw, ch);
  const ebCtx = eyeballs.getContext('2d')!;
  const ebId = ebCtx.createImageData(cw, ch);
  const ebd = ebId.data;

  const brows = makeCanvas(cw, ch);
  const brCtx = brows.getContext('2d')!;
  const brId = brCtx.createImageData(cw, ch);
  const brd = brId.data;

  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const i = (y * cw + x) * 4;
      const r = cData[i], g = cData[i + 1], b = cData[i + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxC = Math.max(r, g, b);

      const testEye = (px: number, py: number) => {
        const dx = (x - px) / eyeRx;
        const dy = (y - py) / eyeRy;
        const cornerPinch = Math.max(0.28, 1 - Math.abs(dx) * 0.58);
        const ad = Math.sqrt(dx * dx + (dy / cornerPinch) * (dy / cornerPinch));
        const lashBoost = y < py && Math.abs(dx) < 0.92 && luma < skinLuma * 0.65 ? 0.14 : 0;
        return 1 - smoothstep(0.66 + lashBoost, 1.0 + lashBoost, ad);
      };

      const eyeAlpha = Math.max(testEye(leftPupil.x, leftPupil.y), testEye(rightPupil.x, rightPupil.y));
      if (eyeAlpha > 0.02) {
        ebd[i] = r;
        ebd[i + 1] = g;
        ebd[i + 2] = b;
        ebd[i + 3] = Math.round(eyeAlpha * 255);
      }

      const inBrowY = y > ch * 0.04 && y < eyeY - eyeRy * 0.85;
      const isWhiteBg = maxC > 236 && Math.abs(r - g) < 14 && Math.abs(g - b) < 14;
      const distFromBridge = Math.abs(x - cw * 0.5) / (cw * 0.5);
      const inBrowX = distFromBridge > 0.08 && distFromBridge < 0.96;

      if (inBrowY && inBrowX && !isWhiteBg) {
        const darkness = (skinLuma - luma) / Math.max(45, skinLuma);
        const ba = smoothstep(0.16, 0.54, darkness);
        if (ba > 0.08) {
          // Neutral normalized shade (0..220) matching our clean hair tint function
          const normShade = clampByte((1 - darkness) * 180);
          brd[i] = normShade;
          brd[i + 1] = normShade;
          brd[i + 2] = normShade;
          brd[i + 3] = Math.round(ba * 235);
        }
      }
    }
  }

  ebCtx.putImageData(ebId, 0, 0);
  brCtx.putImageData(brId, 0, 0);

  return {
    eyeballs,
    brows,
    w: cw,
    h: ch,
    leftCenterX: leftPupil.x,
    rightCenterX: rightPupil.x,
    eyeCenterY: eyeY,
  };
}

// Extract ONLY lips, mouth crease, and teeth — downscaled cleanly once at boot!
function extractMouthFeature(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number
): MouthFeature {
  const scale = Math.min(1, 96 / Math.max(sw, sh));
  const dw = Math.max(24, Math.round(sw * scale));
  const dh = Math.max(24, Math.round(sh * scale));

  const c = makeCanvas(dw, dh);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
  const d = ctx.getImageData(0, 0, dw, dh).data;

  const corners = [[3, 3], [dw - 4, 3], [3, dh - 4], [dw - 4, dh - 4]];
  let br = 0, bg = 0, bb = 0;
  for (const [x, y] of corners) {
    const i = (y * dw + x) * 4;
    br += d[i]; bg += d[i + 1]; bb += d[i + 2];
  }
  br /= 4; bg /= 4; bb /= 4;
  const bgLuma = 0.299 * br + 0.587 * bg + 0.114 * bb;
  const bgRedness = br - bg;

  let lr = 0, lg = 0, lb = 0, lc = 0;
  const out = makeCanvas(dw, dh);
  const octx = out.getContext('2d')!;
  const oid = octx.createImageData(dw, dh);
  const od = oid.data;

  const cx = dw * 0.5;
  const cy = dh * 0.5;
  const maxRx = dw * 0.42;
  const maxRy = dh * 0.20;

  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const i = (y * dw + x) * 4;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const redness = (r - g) - bgRedness;
      const darkness = bgLuma - luma;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);

      const dx = (x - cx) / maxRx;
      const dy = (y - cy) / maxRy;
      const spatial = 1 - smoothstep(0.62, 1.0, Math.sqrt(dx * dx + dy * dy));
      if (spatial <= 0.01) continue;

      const isTeeth = luma > bgLuma - 12 && sat < 26 && Math.abs(dy) < 0.42 && Math.abs(dx) < 0.58;
      const lipSignal = Math.max(
        smoothstep(5, 22, redness),
        smoothstep(14, 52, darkness),
        isTeeth ? 1 : 0
      );

      const a = lipSignal * spatial;
      if (a > 0.06) {
        od[i] = r;
        od[i + 1] = g;
        od[i + 2] = b;
        od[i + 3] = Math.round(a * 255);
        if (a > 0.72 && !isTeeth && darkness < 60) {
          lr += r; lg += g; lb += b; lc++;
        }
      }
    }
  }
  octx.putImageData(oid, 0, 0);

  const srcLipRGB: [number, number, number] = lc > 0 ? [lr / lc, lg / lc, lb / lc] : [188, 128, 118];
  return { lips: out, w: dw, h: dh, srcLipRGB };
}

function prebakeBaseFace(img: HTMLImageElement, meta: BaseFaceMeta): { canvas: HTMLCanvasElement; samples: BaseSamples } {
  const qw = Math.floor(img.width / 2);
  const qh = Math.floor(img.height / 2);
  const c = makeCanvas(PORTRAIT_SIZE, PORTRAIT_SIZE);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, meta.col * qw, meta.row * qh, qw, qh, 0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);

  const d = ctx.getImageData(0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE).data;
  const avgAt = (pts: Array<[number, number]>): [number, number, number] => {
    let r = 0, g = 0, b = 0;
    for (const [fx, fy] of pts) {
      const i = (Math.round(fy * (PORTRAIT_SIZE - 1)) * PORTRAIT_SIZE + Math.round(fx * (PORTRAIT_SIZE - 1))) * 4;
      r += d[i]; g += d[i + 1]; b += d[i + 2];
    }
    return [r / pts.length, g / pts.length, b / pts.length];
  };

  return {
    canvas: c,
    samples: {
      skinRGB: avgAt([[0.5, 0.25], [0.42, 0.28], [0.58, 0.28], [0.36, 0.52], [0.64, 0.52]]),
      lipRGB: avgAt([[0.48, meta.mouthY], [0.5, meta.mouthY], [0.52, meta.mouthY]]),
    },
  };
}

export function loadFaceAtlases(): Promise<AtlasBundle> {
  if (atlasPromise) return atlasPromise;
  atlasPromise = (async () => {
    const [baseLight, baseDeep, eyesImg, mouthsImg, hairImg, beardsImg] = await Promise.all([
      loadImage(baseLightSrc),
      loadImage(baseDeepSrc),
      loadImage(eyesGridSrc),
      loadImage(mouthsGridSrc),
      loadImage(hairGridSrc),
      loadImage(beardsGridSrc),
    ]);

    const baseCanvases: HTMLCanvasElement[] = [];
    const baseSamples: BaseSamples[] = [];
    for (const b of BASE_FACES) {
      const baked = prebakeBaseFace(b.atlas === 'light' ? baseLight : baseDeep, b);
      baseCanvases.push(baked.canvas);
      baseSamples.push(baked.samples);
    }
    await yieldTask();

    const eyes: EyePairFeature[] = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const cw = eyesImg.width / 3;
        const ch = eyesImg.height / 3;
        const pad = cw * 0.04;
        eyes.push(extractEyePairFeature(eyesImg, c * cw + pad, r * ch + pad, cw - pad * 2, ch - pad * 2));
      }
    }
    await yieldTask();

    const mouths: MouthFeature[] = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const cw = mouthsImg.width / 3;
        const ch = mouthsImg.height / 3;
        const pad = cw * 0.05;
        mouths.push(extractMouthFeature(mouthsImg, c * cw + pad, r * ch + pad, cw - pad * 2, ch - pad * 2));
      }
    }
    await yieldTask();

    const hairs: PatchCanvas[] = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const idx = r * 3 + c;
        const cw = hairImg.width / 3;
        const ch = hairImg.height / 3;
        const pad = cw * 0.02;
        // Curly high-top (4) and braided cornrows (7) have bright pale gaps/scalp lines between strands
        const isOpenTexture = idx === 4 || idx === 7;
        hairs.push(
          extractHairOrBeardPatch(
            hairImg,
            c * cw + pad,
            r * ch + pad,
            cw - pad * 2,
            ch - pad * 2,
            160,
            isOpenTexture
              ? { lowCut: 86, highCut: 188, whiteKillOffset: 36, gamma: 0.92 }
              : { lowCut: 92, highCut: 210, whiteKillOffset: 24, gamma: 0.96 }
          )
        );
      }
    }
    await yieldTask();

    const beards: PatchCanvas[] = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const idx = r * 3 + c;
        const cw = beardsImg.width / 3;
        const ch = beardsImg.height / 3;
        // Generous inset skips 100% of thin black 3x3 divider lines
        const pad = cw * 0.055;
        const isStubble = idx === 0;
        beards.push(
          extractHairOrBeardPatch(
            beardsImg,
            c * cw + pad,
            r * ch + pad,
            cw - pad * 2,
            ch - pad * 2,
            148,
            isStubble
              ? { lowCut: 70, highCut: 234, whiteKillOffset: 10, gamma: 0.85, isBeard: true }
              : { lowCut: 84, highCut: 212, whiteKillOffset: 22, gamma: 0.95, isBeard: true }
          )
        );
      }
    }

    return { baseCanvases, baseSamples, eyes, mouths, hairs, beards };
  })();
  return atlasPromise;
}

// ---- Cached Tinted Layer Generators (run ONCE per style+tint combo!) ----

function renderTintedStrandCanvas(
  src: HTMLCanvasElement,
  tint: { base: [number, number, number]; hi: [number, number, number] }
): HTMLCanvasElement {
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, 0, 0);
  const id = ctx.getImageData(0, 0, src.width, src.height);
  const d = id.data;
  const [br, bg, bb] = tint.base;
  const [hr, hg, hb] = tint.hi;
  const dr = hr - br;
  const dg = hg - bg;
  const db = hb - bb;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const t = d[i] / 255; // normalized strand highlight 0..1
    d[i] = clampByte(br + dr * t);
    d[i + 1] = clampByte(bg + dg * t);
    d[i + 2] = clampByte(bb + db * t);
  }
  ctx.putImageData(id, 0, 0);
  return c;
}

function getTintedHair(bundle: AtlasBundle, hairIdx: number, tintIdx: number): HTMLCanvasElement {
  const key = `${hairIdx}:${tintIdx}`;
  let cached = tintedHairCache.get(key);
  if (!cached) {
    cached = renderTintedStrandCanvas(bundle.hairs[hairIdx].canvas, HAIR_TINTS[tintIdx]);
    tintedHairCache.set(key, cached);
  }
  return cached;
}

function getHairShadow(bundle: AtlasBundle, hairIdx: number): HTMLCanvasElement {
  let cached = hairShadowCache.get(hairIdx);
  if (!cached) {
    cached = makeDarkSilhouette(bundle.hairs[hairIdx].canvas);
    hairShadowCache.set(hairIdx, cached);
  }
  return cached;
}

function getTintedBeard(bundle: AtlasBundle, beardIdx: number, tintIdx: number): HTMLCanvasElement {
  const key = `${beardIdx}:${tintIdx}`;
  let cached = tintedBeardCache.get(key);
  if (!cached) {
    cached = renderTintedStrandCanvas(bundle.beards[beardIdx].canvas, HAIR_TINTS[tintIdx]);
    tintedBeardCache.set(key, cached);
  }
  return cached;
}

function getTintedBrows(bundle: AtlasBundle, eyeIdx: number, tintIdx: number): HTMLCanvasElement {
  const key = `${eyeIdx}:${tintIdx}`;
  let cached = tintedBrowCache.get(key);
  if (!cached) {
    cached = renderTintedStrandCanvas(bundle.eyes[eyeIdx].brows, HAIR_TINTS[tintIdx]);
    tintedBrowCache.set(key, cached);
  }
  return cached;
}

function getTintedMouth(bundle: AtlasBundle, mouthIdx: number, baseIdx: number): HTMLCanvasElement {
  const key = `${mouthIdx}:${baseIdx}`;
  let cached = tintedMouthCache.get(key);
  if (cached) return cached;

  const mouth = bundle.mouths[mouthIdx];
  const targetLip = bundle.baseSamples[baseIdx].lipRGB;
  const srcLip = mouth.srcLipRGB;
  const rRatio = clamp(targetLip[0] / Math.max(45, srcLip[0]), 0.36, 1.35);
  const gRatio = clamp(targetLip[1] / Math.max(40, srcLip[1]), 0.32, 1.30);
  const bRatio = clamp(targetLip[2] / Math.max(38, srcLip[2]), 0.32, 1.30);

  const c = makeCanvas(mouth.w, mouth.h);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(mouth.lips, 0, 0);
  const id = ctx.getImageData(0, 0, mouth.w, mouth.h);
  const d = id.data;

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    if (luma > 186 && sat < 26) {
      d[i] = clampByte(r * 0.94);
      d[i + 1] = clampByte(g * 0.93);
      d[i + 2] = clampByte(b * 0.91);
      continue;
    }
    d[i] = clampByte(r * rRatio);
    d[i + 1] = clampByte(g * gRatio);
    d[i + 2] = clampByte(b * bRatio);
  }
  ctx.putImageData(id, 0, 0);
  tintedMouthCache.set(key, c);
  return c;
}

// Realistic shaded club jersey overlay over bare shoulders
function drawKitOverlay(
  ctx: CanvasRenderingContext2D,
  S: number,
  primaryHex?: string,
  secondaryHex?: string,
  shoulderTopY = 0.89
) {
  const [pr, pg, pb] = parseHex(primaryHex, [42, 52, 61]);
  const [sr, sg, sb] = parseHex(secondaryHex, [230, 236, 241]);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, S * 0.965);
  ctx.quadraticCurveTo(S * 0.20, S * shoulderTopY, S * 0.345, S * (shoulderTopY - 0.025));
  ctx.quadraticCurveTo(S * 0.50, S * (shoulderTopY + 0.075), S * 0.655, S * (shoulderTopY - 0.025));
  ctx.quadraticCurveTo(S * 0.80, S * shoulderTopY, S, S * 0.965);
  ctx.lineTo(S, S);
  ctx.lineTo(0, S);
  ctx.closePath();

  const jGrad = ctx.createLinearGradient(0, S * shoulderTopY, S, S);
  jGrad.addColorStop(0, `rgb(${clampByte(pr * 0.78)}, ${clampByte(pg * 0.78)}, ${clampByte(pb * 0.78)})`);
  jGrad.addColorStop(0.5, `rgb(${pr}, ${pg}, ${pb})`);
  jGrad.addColorStop(1, `rgb(${clampByte(pr * 0.65)}, ${clampByte(pg * 0.65)}, ${clampByte(pb * 0.65)})`);
  ctx.fillStyle = jGrad;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(S * 0.345, S * (shoulderTopY - 0.025));
  ctx.quadraticCurveTo(S * 0.50, S * (shoulderTopY + 0.075), S * 0.655, S * (shoulderTopY - 0.025));
  ctx.strokeStyle = `rgba(${sr}, ${sg}, ${sb}, 0.88)`;
  ctx.lineWidth = Math.max(2, S * 0.014);
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(S * 0.05, S);
  ctx.quadraticCurveTo(S * 0.16, S * (shoulderTopY + 0.03), S * 0.32, S * (shoulderTopY - 0.01));
  ctx.moveTo(S * 0.95, S);
  ctx.quadraticCurveTo(S * 0.84, S * (shoulderTopY + 0.03), S * 0.68, S * (shoulderTopY - 0.01));
  ctx.strokeStyle = `rgba(${sr}, ${sg}, ${sb}, 0.24)`;
  ctx.lineWidth = Math.max(1.2, S * 0.008);
  ctx.stroke();

  ctx.restore();
}

// ---- Deterministic trait picking ----

function choosePlayerRecipe(params: FaceParams) {
  const seed = hashString(`${params.id}|${params.name ?? ''}|${params.nationality ?? ''}`);
  const rng = makeRng(seed);
  const nat = (params.nationality ?? '').toLowerCase();
  const age = params.age ?? 24;

  const isWestEastAfrica = /nigeria|ghana|senegal|ivory|cameroon|kenya|congo|mali|gambia|guinea|angola|togo|benin|gabon|jamaica|trinidad|haiti/.test(nat);
  const isNorthAfricaMidEast = /morocco|egypt|algeria|tunisia|turkey|iran|iraq|saudi|qatar|uae|syria|lebanon|jordan|israel/.test(nat);
  const isLatin = /brazil|argentina|colombia|uruguay|chile|mexico|peru|ecuador|venezuela|paraguay|bolivia|costa|panama|spain|portugal/.test(nat);
  const isEastAsia = /japan|korea|china|taiwan|thailand|vietnam|philippines/.test(nat);
  const isNordic = /sweden|norway|denmark|finland|iceland/.test(nat);

  let baseIdx: number;
  let eyeIdx: number;
  let hairIdx: number;
  let hairTintIdx: number;
  const r = rng();

  if (isWestEastAfrica) {
    baseIdx = r < 0.35 ? 7 : r < 0.72 ? 6 : 5;
    eyeIdx = pick([0, 5, 8], rng);
    hairIdx = pick([-1, 0, 1, 1, 4, 4, 7, 7], rng);
    hairTintIdx = 0;
  } else if (isEastAsia) {
    baseIdx = 3;
    eyeIdx = pick([5, 5, 0, 8], rng);
    hairIdx = pick([0, 2, 3, 5, 6, 8], rng);
    hairTintIdx = pick([0, 0, 1], rng);
  } else if (isNorthAfricaMidEast) {
    baseIdx = r < 0.55 ? 2 : 4;
    eyeIdx = pick([0, 3, 8, 2], rng);
    hairIdx = pick([0, 2, 3, 5, 8], rng);
    hairTintIdx = pick([0, 0, 1], rng);
  } else if (isLatin) {
    baseIdx = r < 0.32 ? 4 : r < 0.62 ? 2 : r < 0.8 ? 5 : r < 0.92 ? 0 : 6;
    eyeIdx = baseIdx >= 5 ? pick([0, 3, 8], rng) : pick([0, 2, 3, 8, 5], rng);
    hairIdx = baseIdx >= 6 ? pick([0, 1, 4, 7], rng) : pick([0, 2, 3, 5, 6, 8], rng);
    hairTintIdx = baseIdx >= 5 ? 0 : pick([0, 0, 1, 2], rng);
  } else if (isNordic) {
    baseIdx = r < 0.65 ? 1 : 0;
    eyeIdx = pick([1, 4, 7, 2, 6], rng);
    hairIdx = pick([0, 2, 3, 5, 6, 8], rng);
    hairTintIdx = pick([4, 5, 3, 6], rng);
  } else {
    if (r < 0.34) {
      baseIdx = 0;
      eyeIdx = pick([1, 2, 3, 4, 6, 7], rng);
      hairIdx = pick([0, 2, 3, 5, 6, 8], rng);
      hairTintIdx = pick([1, 2, 3, 4, 5, 6, 0], rng);
    } else if (r < 0.56) {
      baseIdx = 1;
      eyeIdx = pick([1, 4, 7, 2], rng);
      hairIdx = pick([0, 2, 3, 5, 8], rng);
      hairTintIdx = pick([2, 3, 4, 5, 6], rng);
    } else if (r < 0.72) {
      baseIdx = 2;
      eyeIdx = pick([0, 2, 3, 8], rng);
      hairIdx = pick([0, 2, 3, 5, 6, 8], rng);
      hairTintIdx = pick([0, 1, 2], rng);
    } else if (r < 0.84) {
      baseIdx = 4;
      eyeIdx = pick([0, 3, 8], rng);
      hairIdx = pick([0, 1, 3, 4, 8], rng);
      hairTintIdx = pick([0, 1], rng);
    } else if (r < 0.94) {
      baseIdx = 5;
      eyeIdx = pick([0, 5, 8], rng);
      hairIdx = pick([0, 1, 4, 7], rng);
      hairTintIdx = 0;
    } else {
      baseIdx = pick([6, 7], rng);
      eyeIdx = pick([0, 5, 8], rng);
      hairIdx = pick([0, 1, 4, 7], rng);
      hairTintIdx = 0;
    }
  }

  if (age >= 32 && rng() < 0.22) hairIdx = -1;
  if (age >= 31 && rng() < 0.28 && baseIdx <= 2) hairTintIdx = 7;

  const mouthIdx = rng() < 0.32 ? -1 : Math.floor(rng() * 9);

  let beardIdx = -1;
  const beardChance = age <= 18 ? 0.08 : age <= 21 ? 0.25 : age <= 26 ? 0.48 : 0.65;
  if (rng() < beardChance) {
    beardIdx = isEastAsia
      ? pick([0, 4, 5], rng)
      : pick([0, 0, 1, 1, 2, 3, 4, 5, 6, 7, 8], rng);
  }

  const eyeYOffset = (rng() - 0.5) * 0.005;
  const mouthYOffset = (rng() - 0.5) * 0.004;

  return { baseIdx, eyeIdx, mouthIdx, hairIdx, hairTintIdx, beardIdx, eyeYOffset, mouthYOffset };
}

function buildCacheKey(params: FaceParams): string {
  const kitPrimary =
    params.positionGroup === 'GK' && params.gkColor ? params.gkColor : params.primaryColor;
  return `v3|${params.id}|${params.nationality ?? ''}|${params.age ?? 24}|${kitPrimary ?? ''}|${params.secondaryColor ?? ''}`;
}

export function getCachedPortraitSync(params: FaceParams): string | null {
  return portraitCache.get(buildCacheKey(params)) ?? null;
}

// Frame-budgeted render queue so opening a 30-row squad/transfer table never stalls UI!
interface QueueTask {
  params: FaceParams;
  cacheKey: string;
  resolvers: Array<{ resolve: (url: string) => void; reject: (err: unknown) => void }>;
}

const pendingQueue: QueueTask[] = [];
const pendingMap = new Map<string, QueueTask>();
let queueScheduled = false;

function composeSync(bundle: AtlasBundle, params: FaceParams): string {
  const kitPrimary =
    params.positionGroup === 'GK' && params.gkColor ? params.gkColor : params.primaryColor;
  const recipe = choosePlayerRecipe(params);
  const base = BASE_FACES[recipe.baseIdx];
  const S = PORTRAIT_SIZE;

  const out = makeCanvas(S, S);
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Pre-baked photorealistic base face (pure player skin, sculpted nose, ears, jaw)
  ctx.drawImage(bundle.baseCanvases[recipe.baseIdx], 0, 0);

  // 2. Pure eyeballs + cached tinted eyebrows
  {
    const eye = bundle.eyes[recipe.eyeIdx];
    const srcInterDist = Math.max(1, eye.rightCenterX - eye.leftCenterX);
    const targetInterDist = base.eyeHalfDist * 2 * S;
    const scale = targetInterDist / srcInterDist;
    const dw = eye.w * scale;
    const dh = eye.h * scale;
    const srcMidX = (eye.leftCenterX + eye.rightCenterX) / 2;
    const dx = S * 0.5 - srcMidX * scale;
    const dy = S * (base.eyeY + recipe.eyeYOffset) - eye.eyeCenterY * scale;

    ctx.drawImage(eye.eyeballs, dx, dy, dw, dh);

    const browTintIdx = base.tone === 'ebony' || base.tone === 'dark' ? 0 : recipe.hairTintIdx;
    const tintedBrows = getTintedBrows(bundle, recipe.eyeIdx, browTintIdx);
    ctx.save();
    ctx.globalAlpha = base.tone === 'ebony' ? 0.92 : 0.86;
    ctx.drawImage(tintedBrows, dx, dy, dw, dh);
    ctx.restore();
  }

  // 3. Cached lip-only mouth tinted to the base face's own lip tone
  if (recipe.mouthIdx >= 0) {
    const mouth = bundle.mouths[recipe.mouthIdx];
    const tintedMouth = getTintedMouth(bundle, recipe.mouthIdx, recipe.baseIdx);
    const dw = S * (base.mouthWidth * 1.48);
    const dh = dw * (mouth.h / Math.max(1, mouth.w));
    const dx = S * 0.5 - dw / 2;
    const dy = S * (base.mouthY + recipe.mouthYOffset) - dh * 0.5;
    ctx.drawImage(tintedMouth, dx, dy, dw, dh);
  }

  // 4. Cached transparent facial hair (ZERO white backdrop or edge halo!)
  if (recipe.beardIdx >= 0) {
    const bMeta = BEARD_SCALES[recipe.beardIdx];
    const beardTintIdx = base.tone === 'ebony' || base.tone === 'dark' ? 0 : recipe.hairTintIdx;
    const tintedBeard = getTintedBeard(bundle, recipe.beardIdx, beardTintIdx);
    const headW = (base.templeRight - base.templeLeft) * S;
    const dw = headW * bMeta.wMult;
    const dh = bMeta.hFrac * S;
    const dx = S * 0.5 - dw / 2;
    const dy = S * bMeta.yTopFrac;
    ctx.save();
    ctx.globalAlpha = bMeta.alpha;
    ctx.drawImage(tintedBeard, dx, dy, dw, dh);
    ctx.restore();
  }

  // 5. Cached transparent hairstyle + true dark hairline grounding shadow (never blonde halo!)
  if (recipe.hairIdx >= 0) {
    const hPatch = bundle.hairs[recipe.hairIdx];
    const hMeta = HAIR_STYLE_ANCHORS[recipe.hairIdx];
    const tintedHair = getTintedHair(bundle, recipe.hairIdx, recipe.hairTintIdx);
    const hairShadow = getHairShadow(bundle, recipe.hairIdx);
    const headW = (base.templeRight - base.templeLeft) * S;
    const dw = headW * hMeta.widthMult;
    const dh = dw * (hPatch.h / Math.max(1, hPatch.w)) * hMeta.yStretch;
    const dx = S * 0.5 - dw / 2;
    const dy = Math.max(0, S * (base.crownY - hMeta.topOffset));

    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.drawImage(hairShadow, dx, dy + 1.8, dw, dh);
    ctx.restore();

    ctx.drawImage(tintedHair, dx, dy, dw, dh);
  }

  // 6. Shaded club kit overlay
  drawKitOverlay(ctx, S, kitPrimary, params.secondaryColor, base.shoulderTopY);

  return out.toDataURL('image/jpeg', 0.84);
}

function flushQueue() {
  queueScheduled = false;
  if (pendingQueue.length === 0) return;

  loadFaceAtlases()
    .then((bundle) => {
      const start = performance.now();
      let count = 0;
      while (pendingQueue.length > 0 && count < 4 && performance.now() - start < 7) {
        const task = pendingQueue.shift()!;
        pendingMap.delete(task.cacheKey);
        try {
          let url = portraitCache.get(task.cacheKey);
          if (!url) {
            url = composeSync(bundle, task.params);
            if (portraitCache.size >= MAX_PORTRAIT_CACHE) {
              const firstKey = portraitCache.keys().next().value;
              if (firstKey) portraitCache.delete(firstKey);
            }
            portraitCache.set(task.cacheKey, url);
          }
          for (const r of task.resolvers) r.resolve(url);
        } catch (err) {
          for (const r of task.resolvers) r.reject(err);
        }
        count++;
      }
      if (pendingQueue.length > 0 && !queueScheduled) {
        queueScheduled = true;
        requestAnimationFrame(flushQueue);
      }
    })
    .catch((err) => {
      while (pendingQueue.length > 0) {
        const task = pendingQueue.shift()!;
        pendingMap.delete(task.cacheKey);
        for (const r of task.resolvers) r.reject(err);
      }
    });
}

export function renderPlayerPortrait(params: FaceParams): Promise<string> {
  const cacheKey = buildCacheKey(params);
  const cached = portraitCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  const existing = pendingMap.get(cacheKey);
  if (existing) {
    return new Promise((resolve, reject) => existing.resolvers.push({ resolve, reject }));
  }

  return new Promise((resolve, reject) => {
    const task: QueueTask = { params, cacheKey, resolvers: [{ resolve, reject }] };
    pendingMap.set(cacheKey, task);
    pendingQueue.push(task);
    if (!queueScheduled) {
      queueScheduled = true;
      requestAnimationFrame(flushQueue);
    }
  });
}
