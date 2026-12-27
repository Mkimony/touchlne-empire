import {
  HALF_WIDTH,
  PENALTY_BOX_LENGTH,
  PENALTY_BOX_WIDTH,
  PITCH_LENGTH,
  PITCH_WIDTH,
} from './types.ts';
import { clamp } from './rng.ts';
import { computeShotGeometry } from './xg.ts';

export type PitchZone =
  | 'own_box'
  | 'own_third'
  | 'middle_third'
  | 'attacking_third'
  | 'opp_box';

export type EscapeSide = 'front' | 'left' | 'right' | 'back';

export interface CarrierPlayerLite {
  readonly index: number;
  readonly teamIdx: 0 | 1;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly isGK: boolean;
  readonly redCard: boolean;
}

export interface NearestTeammateInfo {
  idx: number;
  dist: number;
  gainX: number;
  lateralDist: number;
  spaceAround: number;
  laneClear: number;
  isAhead: boolean;
  inOppBox: boolean;
}

/**
 * Zero-GC structured spatial awareness snapshot computed for the ball carrier
 * every time they think (< 1 second decision cycle).
 */
export interface CarrierSituation {
  // 1. Pitch position & zone
  normX: number;
  normY: number;
  zone: PitchZone;
  isWideLeft: boolean;
  isWideRight: boolean;
  isCentral: boolean;

  // 2. Directional open-space rays around carrier (meters, capped at 18 m)
  frontSpace: number;
  leftSpace: number;
  rightSpace: number;
  backSpace: number;
  bestEscape: EscapeSide;
  escapeWorldX: number;
  escapeWorldY: number;

  // 3. Nearest defenders
  nearestDefIdx: number;
  nearestDefDist: number;
  nearestDefNormX: number;
  nearestDefNormY: number;
  secondDefDist: number;
  defendersWithin6m: number;
  defendersWithin14m: number;
  defendersInShotCone: number;
  closingFromFront: boolean;
  isDoubleTeamed: boolean;
  pressure: number;

  // 4. Opponent goal geometry
  goalDist: number;
  goalAngle: number;

  // 5. Opponent goalkeeper awareness
  gkDistFromGoal: number;
  gkDistToCarrier: number;
  gkNormX: number;
  gkNormY: number;
  gkLateralOffset: number;
  /** +1 if far/right side of goal (higher y) is more open, -1 if left side (lower y) is more open */
  gkOpenSideSign: 1 | -1;
  gkRushingOut: boolean;

  // 6. Nearest teammates (sorted closest-first, up to 5 slots reused zero-GC)
  teammateCount: number;
  teammates: NearestTeammateInfo[];
}

export function createCarrierSituation(): CarrierSituation {
  const teammates: NearestTeammateInfo[] = [];
  for (let i = 0; i < 5; i++) {
    teammates.push({
      idx: -1,
      dist: 999,
      gainX: 0,
      lateralDist: 0,
      spaceAround: 0,
      laneClear: 0,
      isAhead: false,
      inOppBox: false,
    });
  }
  return {
    normX: 52.5,
    normY: 34,
    zone: 'middle_third',
    isWideLeft: false,
    isWideRight: false,
    isCentral: true,
    frontSpace: 18,
    leftSpace: 18,
    rightSpace: 18,
    backSpace: 18,
    bestEscape: 'front',
    escapeWorldX: 60,
    escapeWorldY: 34,
    nearestDefIdx: -1,
    nearestDefDist: 99,
    nearestDefNormX: 105,
    nearestDefNormY: 34,
    secondDefDist: 99,
    defendersWithin6m: 0,
    defendersWithin14m: 0,
    defendersInShotCone: 0,
    closingFromFront: false,
    isDoubleTeamed: false,
    pressure: 0,
    goalDist: 52.5,
    goalAngle: 0.1,
    gkDistFromGoal: 2,
    gkDistToCarrier: 50,
    gkNormX: 103,
    gkNormY: 34,
    gkLateralOffset: 0,
    gkOpenSideSign: 1,
    gkRushingOut: false,
    teammateCount: 0,
    teammates,
  };
}

/**
 * Evaluates full spatial awareness around the ball carrier into `out` with zero heap allocations:
 * pitch zone, left/right/front/back space, nearest defenders, opponent goal, opponent keeper,
 * and nearest 5 teammates with lane openness.
 */
export function assessCarrierSituation(
  carrier: CarrierPlayerLite,
  players: readonly CarrierPlayerLite[],
  attacksRight: boolean,
  defendersInShotCone: number,
  pressure: number,
  out: CarrierSituation
): CarrierSituation {
  const t = carrier.teamIdx;
  const oppIdx: 0 | 1 = t === 0 ? 1 : 0;
  const toNormX = (wx: number) => (attacksRight ? wx : PITCH_LENGTH - wx);
  const toNormY = (wy: number) => (attacksRight ? wy : PITCH_WIDTH - wy);
  const fromNormX = (nx: number) => (attacksRight ? nx : PITCH_LENGTH - nx);
  const fromNormY = (ny: number) => (attacksRight ? ny : PITCH_WIDTH - ny);

  const nx = toNormX(carrier.x);
  const ny = toNormY(carrier.y);
  out.normX = nx;
  out.normY = ny;

  // 1. Pitch zone
  const inBoxY = Math.abs(ny - HALF_WIDTH) <= PENALTY_BOX_WIDTH * 0.5;
  if (nx <= PENALTY_BOX_LENGTH && inBoxY) out.zone = 'own_box';
  else if (nx >= PITCH_LENGTH - PENALTY_BOX_LENGTH && inBoxY) out.zone = 'opp_box';
  else if (nx < 35) out.zone = 'own_third';
  else if (nx < 70) out.zone = 'middle_third';
  else out.zone = 'attacking_third';

  out.isWideLeft = ny < 18;
  out.isWideRight = ny > PITCH_WIDTH - 18;
  out.isCentral = Math.abs(ny - HALF_WIDTH) < 16;

  // 2. Opponent goal geometry
  const geom = computeShotGeometry(nx, ny);
  out.goalDist = geom.dist;
  out.goalAngle = geom.angle;
  out.defendersInShotCone = defendersInShotCone;
  out.pressure = pressure;

  // 3. Opponent goalkeeper position & open-side read
  const gk = players[oppIdx * 11];
  const gkNx = toNormX(gk.x);
  const gkNy = toNormY(gk.y);
  out.gkNormX = gkNx;
  out.gkNormY = gkNy;
  out.gkDistFromGoal = Math.hypot(PITCH_LENGTH - gkNx, HALF_WIDTH - gkNy);
  out.gkDistToCarrier = Math.hypot(gk.x - carrier.x, gk.y - carrier.y);
  out.gkLateralOffset = gkNy - HALF_WIDTH;
  // If GK shifts left (negative offset), shoot right (+1); if shifted right, shoot left (-1)
  out.gkOpenSideSign = out.gkLateralOffset > 0.25 ? -1 : 1;
  out.gkRushingOut =
    out.gkDistFromGoal > 7.8 && out.gkDistToCarrier < 15.0 && nx > 78;

  // 4. Space rays + nearest defender scan
  const MAX_RAY = 18;
  let frontSpace = Math.min(MAX_RAY, PITCH_LENGTH - nx);
  let backSpace = Math.min(MAX_RAY, nx);
  let leftSpace = Math.min(MAX_RAY, ny);
  let rightSpace = Math.min(MAX_RAY, PITCH_WIDTH - ny);

  let nearestDefIdx = -1;
  let nearestDefDist = 999;
  let nearestDefNx = PITCH_LENGTH;
  let nearestDefNy = HALF_WIDTH;
  let secondDefDist = 999;
  let within6 = 0;
  let within14 = 0;
  let closingFront = false;

  const oppStart = oppIdx * 11;
  for (let i = 0; i < 11; i++) {
    const opp = players[oppStart + i];
    if (opp.redCard) continue;
    const onx = toNormX(opp.x);
    const ony = toNormY(opp.y);
    const dx = onx - nx;
    const dy = ony - ny;
    const dist = Math.hypot(dx, dy);

    if (dist < nearestDefDist) {
      secondDefDist = nearestDefDist;
      nearestDefDist = dist;
      nearestDefIdx = opp.index;
      nearestDefNx = onx;
      nearestDefNy = ony;
    } else if (dist < secondDefDist) {
      secondDefDist = dist;
    }

    if (dist <= 6.2) within6++;
    if (dist <= 14.0) within14++;
    if (dist < 8.5 && dx > 0.8 && Math.abs(dy) < 5.5) closingFront = true;

    // Directional cone clearance checks (skip GK for open-space carry ray unless very close)
    if (!opp.isGK || dist < 9) {
      if (dx > 0.5 && Math.abs(dy) < 4.5 + dx * 0.42) {
        if (dx < frontSpace) frontSpace = dx;
      }
      if (dx < -0.5 && Math.abs(dy) < 4.5 + Math.abs(dx) * 0.42) {
        if (-dx < backSpace) backSpace = -dx;
      }
      if (dy < -0.5 && Math.abs(dx) < 5.0 + Math.abs(dy) * 0.45) {
        if (-dy < leftSpace) leftSpace = -dy;
      }
      if (dy > 0.5 && Math.abs(dx) < 5.0 + dy * 0.45) {
        if (dy < rightSpace) rightSpace = dy;
      }
    }
  }

  out.frontSpace = clamp(frontSpace, 0, MAX_RAY);
  out.backSpace = clamp(backSpace, 0, MAX_RAY);
  out.leftSpace = clamp(leftSpace, 0, MAX_RAY);
  out.rightSpace = clamp(rightSpace, 0, MAX_RAY);
  out.nearestDefIdx = nearestDefIdx;
  out.nearestDefDist = nearestDefDist;
  out.nearestDefNormX = nearestDefNx;
  out.nearestDefNormY = nearestDefNy;
  out.secondDefDist = secondDefDist;
  out.defendersWithin6m = within6;
  out.defendersWithin14m = within14;
  out.closingFromFront = closingFront;
  out.isDoubleTeamed = secondDefDist < 5.0 || within6 >= 3;

  // Choose widest open escape direction (with mild forward goal bias)
  const fScore = out.frontSpace * (nx < 84 ? 1.18 : 0.72);
  const lScore = out.leftSpace * (ny > 6 ? 1.0 : 0.45);
  const rScore = out.rightSpace * (ny < PITCH_WIDTH - 6 ? 1.0 : 0.45);
  const bScore = out.backSpace * 0.72;

  let escNx = nx;
  let escNy = ny;
  if (fScore >= lScore && fScore >= rScore && fScore >= bScore) {
    out.bestEscape = 'front';
    escNx = clamp(nx + Math.min(8, Math.max(2.5, out.frontSpace)), 2, PITCH_LENGTH - 2);
    // Subtle drift away from closest defender while going forward
    if (nearestDefDist < 10 && nearestDefNx > nx - 1) {
      escNy = clamp(ny + (nearestDefNy >= ny ? -2.2 : 2.2), 2.5, PITCH_WIDTH - 2.5);
    }
  } else if (lScore >= rScore && lScore >= bScore) {
    out.bestEscape = 'left';
    escNx = clamp(nx + (nx < 82 && out.frontSpace > 3.2 ? 2.5 : -0.5), 2, PITCH_LENGTH - 2);
    escNy = clamp(ny - Math.min(7, Math.max(3, out.leftSpace)), 2.5, PITCH_WIDTH - 2.5);
  } else if (rScore >= bScore) {
    out.bestEscape = 'right';
    escNx = clamp(nx + (nx < 82 && out.frontSpace > 3.2 ? 2.5 : -0.5), 2, PITCH_LENGTH - 2);
    escNy = clamp(ny + Math.min(7, Math.max(3, out.rightSpace)), 2.5, PITCH_WIDTH - 2.5);
  } else {
    out.bestEscape = 'back';
    escNx = clamp(nx - Math.min(6, Math.max(2.5, out.backSpace)), 2, PITCH_LENGTH - 2);
    escNy = clamp(ny + (out.leftSpace > out.rightSpace ? -1.8 : 1.8), 2.5, PITCH_WIDTH - 2.5);
  }
  out.escapeWorldX = fromNormX(escNx);
  out.escapeWorldY = fromNormY(escNy);

  // 5. Nearest 5 teammates with space & passing lane clearance
  const ownStart = t * 11;
  let count = 0;
  for (let i = 0; i < 5; i++) {
    out.teammates[i].idx = -1;
    out.teammates[i].dist = 999;
  }

  for (let i = 0; i < 11; i++) {
    const tm = players[ownStart + i];
    if (tm.redCard || tm.index === carrier.index) continue;
    const tnx = toNormX(tm.x);
    const tny = toNormY(tm.y);
    const d = Math.hypot(tnx - nx, tny - ny);

    // Insert sorted into top 5 closest
    let insertAt = -1;
    for (let s = 0; s < 5; s++) {
      if (d < out.teammates[s].dist) {
        insertAt = s;
        break;
      }
    }
    if (insertAt < 0) continue;

    for (let s = 4; s > insertAt; s--) {
      const dst = out.teammates[s];
      const src = out.teammates[s - 1];
      dst.idx = src.idx;
      dst.dist = src.dist;
      dst.gainX = src.gainX;
      dst.lateralDist = src.lateralDist;
      dst.spaceAround = src.spaceAround;
      dst.laneClear = src.laneClear;
      dst.isAhead = src.isAhead;
      dst.inOppBox = src.inOppBox;
    }

    // Space around teammate & pass-lane perpendicular clearance
    let minOppTm = 99;
    let minLanePerp = 99;
    const ldx = tm.x - carrier.x;
    const ldy = tm.y - carrier.y;
    const lLenSq = Math.max(0.5, ldx * ldx + ldy * ldy);
    for (let j = 0; j < 11; j++) {
      const opp = players[oppStart + j];
      if (opp.redCard) continue;
      const dt = Math.hypot(opp.x - tm.x, opp.y - tm.y);
      if (dt < minOppTm) minOppTm = dt;
      const proj = ((opp.x - carrier.x) * ldx + (opp.y - carrier.y) * ldy) / lLenSq;
      if (proj > 0.08 && proj < 0.96) {
        const px = carrier.x + ldx * proj;
        const py = carrier.y + ldy * proj;
        const perp = Math.hypot(opp.x - px, opp.y - py);
        if (perp < minLanePerp) minLanePerp = perp;
      }
    }

    const slot = out.teammates[insertAt];
    slot.idx = tm.index;
    slot.dist = d;
    slot.gainX = tnx - nx;
    slot.lateralDist = Math.abs(tny - ny);
    slot.spaceAround = minOppTm;
    slot.laneClear = clamp(minLanePerp / 5.5, 0, 1);
    slot.isAhead = tnx > nx + 1.5;
    slot.inOppBox =
      tnx >= PITCH_LENGTH - PENALTY_BOX_LENGTH &&
      Math.abs(tny - HALF_WIDTH) <= PENALTY_BOX_WIDTH * 0.5;
    if (count < 5) count++;
  }
  out.teammateCount = count;
  return out;
}

/**
 * Computes next ball-carrier thinking interval strictly BELOW 1.0 second!
 * Emergency / 1v1 / heavy press: 0.16-0.34 s
 * Normal open play: 0.36-0.78 s (always capped <= 0.88 s)
 */
export function computeSubSecondDecisionDelay(
  sit: CarrierSituation,
  decisionsAttr: number,
  composureAttr: number,
  effectiveTempo: number,
  isOneOnOne: boolean,
  rngMinToMax: number
): number {
  const mindFactor = 1.08 - (decisionsAttr + composureAttr) * 0.0022;
  const tempoFactor = 1.12 - clamp(effectiveTempo, 0, 100) * 0.0036;

  // Immediate instinct: 1v1, clear sight of goal, rushing keeper, or trapped in own box
  if (
    isOneOnOne ||
    sit.gkRushingOut ||
    (sit.goalDist < 13 && sit.defendersInShotCone === 0) ||
    (sit.zone === 'own_box' && sit.nearestDefDist < 6.0)
  ) {
    return clamp((0.18 + rngMinToMax * 0.14) * mindFactor, 0.16, 0.34);
  }

  // Tightly pressed or double-teamed: crisp 1-2 touch thinking
  if (sit.nearestDefDist < 4.5 || sit.isDoubleTeamed || sit.pressure > 0.6) {
    return clamp((0.24 + rngMinToMax * 0.18) * mindFactor * tempoFactor, 0.20, 0.44);
  }

  // Final third / box decision speed
  if (sit.zone === 'opp_box' || sit.zone === 'attacking_third') {
    return clamp((0.30 + rngMinToMax * 0.26) * mindFactor * tempoFactor, 0.26, 0.60);
  }

  // Normal open play — always strictly under 1 second!
  return clamp((0.40 + rngMinToMax * 0.36) * mindFactor * tempoFactor, 0.32, 0.86);
}
