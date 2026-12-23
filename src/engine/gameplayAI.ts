import { HALF_WIDTH, PITCH_LENGTH, PITCH_WIDTH } from './types.ts';
import { clamp } from './rng.ts';

/**
 * Pure headless TypeScript port of the public-domain (Unlicense) AI algorithms
 * from BazkieBumpercar/GameplayFootball (AIfunctions.cpp & elizacontroller.cpp):
 *  1. MentalImage reaction-delay perception snapshot
 *  2. AI_CalculatePassingOdds stepped threat-cone lane evaluator
 *  3. AI_GetBestDribbleMovement force-field dribble steering
 *  4. GetSupportPosition_ForceField cover-shadow anti-magnet lane clearing
 *
 * Designed for zero per-tick heap allocations inside the 10 Hz hot loop.
 */

export interface Vec2Out {
  x: number;
  y: number;
}

export interface MentalImageSnapshot {
  tick: number;
  px: Float64Array;
  py: Float64Array;
  pvx: Float64Array;
  pvy: Float64Array;
  active: Uint8Array;
  bx: number;
  by: number;
  bvx: number;
  bvy: number;
}

export interface MentalImageBuffer {
  current: MentalImageSnapshot;
  delayed: MentalImageSnapshot;
  lastCaptureTick: number;
}

export interface PlayerKinematicsLike {
  x: number;
  y: number;
  vx: number;
  vy: number;
  redCard: boolean;
}

function createSnapshot(): MentalImageSnapshot {
  return {
    tick: -1,
    px: new Float64Array(22),
    py: new Float64Array(22),
    pvx: new Float64Array(22),
    pvy: new Float64Array(22),
    active: new Uint8Array(22),
    bx: PITCH_LENGTH * 0.5,
    by: HALF_WIDTH,
    bvx: 0,
    bvy: 0,
  };
}

export function createMentalImageBuffer(): MentalImageBuffer {
  return {
    current: createSnapshot(),
    delayed: createSnapshot(),
    lastCaptureTick: -999,
  };
}

function copyIntoSnapshot(
  snap: MentalImageSnapshot,
  players: readonly PlayerKinematicsLike[],
  bx: number,
  by: number,
  bvx: number,
  bvy: number,
  tick: number
): void {
  snap.tick = tick;
  snap.bx = bx;
  snap.by = by;
  snap.bvx = bvx;
  snap.bvy = bvy;
  for (let i = 0; i < 22; i++) {
    const p = players[i];
    snap.px[i] = p.x;
    snap.py[i] = p.y;
    snap.pvx[i] = p.vx;
    snap.pvy[i] = p.vy;
    snap.active[i] = p.redCard ? 0 : 1;
  }
}

/** Force-resets both current and delayed snapshots (e.g. kickoff / restart). */
export function resetMentalImage(
  buf: MentalImageBuffer,
  players: readonly PlayerKinematicsLike[],
  bx: number,
  by: number,
  bvx: number,
  bvy: number,
  tick: number
): void {
  copyIntoSnapshot(buf.current, players, bx, by, bvx, bvy, tick);
  copyIntoSnapshot(buf.delayed, players, bx, by, bvx, bvy, tick);
  buf.lastCaptureTick = tick;
}

/**
 * Refreshes perception buffer every `intervalTicks` (default 2 ticks = 0.2s),
 * rotating `current` -> `delayed` so `delayed` lags by ~0.2–0.4s like human reaction time.
 */
export function maybeCaptureMentalImage(
  buf: MentalImageBuffer,
  players: readonly PlayerKinematicsLike[],
  bx: number,
  by: number,
  bvx: number,
  bvy: number,
  tick: number,
  intervalTicks = 2
): void {
  if (tick - buf.lastCaptureTick < intervalTicks) return;
  const oldDelayed = buf.delayed;
  buf.delayed = buf.current;
  buf.current = oldDelayed;
  copyIntoSnapshot(buf.current, players, bx, by, bvx, bvy, tick);
  buf.lastCaptureTick = tick;
}

/**
 * Preallocated scratch buffers used by GameplayFootball force-field solvers.
 * One instance per MatchSimulation guarantees zero GC in worker pools.
 */
export class GameplayAIScratch {
  public readonly topIdx = new Int8Array(5);
  public readonly topDistSq = new Float64Array(5);
  public forceSum = 0;
}

/**
 * Adds a single GameplayFootball ForceSpot vector contribution directly into (accumX, accumY, accumForce)
 * without allocating a spot array.
 */
function accumulateForceSpot(
  curX: number,
  curY: number,
  spotX: number,
  spotY: number,
  isRepel: boolean,
  isConstant: boolean,
  power: number,
  scale: number,
  exp: number,
  attractorDampingDist: number,
  out: Vec2Out,
  scratch: GameplayAIScratch
): void {
  const dx = isRepel ? curX - spotX : spotX - curX;
  const dy = isRepel ? curY - spotY : spotY - curY;
  const distSq = dx * dx + dy * dy;
  if (distSq < 1e-6) return;
  const dist = Math.sqrt(distSq);

  let intensity = 1.0;
  if (!isConstant) {
    if (dist >= scale) return;
    intensity = Math.pow(1.0 - dist / scale, exp);
  }
  if (!isRepel && dist < attractorDampingDist) {
    intensity *= dist / attractorDampingDist;
  }

  const weight = power * intensity;
  if (weight <= 1e-5) return;
  out.x += (dx / dist) * weight;
  out.y += (dy / dist) * weight;
  scratch.forceSum += weight;
}

/**
 * Port of GameplayFootball `AI_CalculatePassingOdds`.
 * Steps from predicted passer origin (+0.1s) toward predicted target (+0.5s * 0.96)
 * using an expanding interception cone: `maxOppDist = 0.5 + currentDist * 0.25`.
 * Returns minimum clearance odds in [0, 1].
 */
export function calculatePassingOdds(
  snap: MentalImageSnapshot,
  passerIdx: number,
  targetIdx: number,
  oppTeamStartIdx: number
): number {
  const ox = snap.px[passerIdx] + snap.pvx[passerIdx] * 0.1;
  const oy = snap.py[passerIdx] + snap.pvy[passerIdx] * 0.1;
  const tx = snap.px[targetIdx] + snap.pvx[targetIdx] * 0.5;
  const ty = snap.py[targetIdx] + snap.pvy[targetIdx] * 0.5;

  const fullDx = (tx - ox) * 0.96;
  const fullDy = (ty - oy) * 0.96;
  const targetDist = Math.hypot(fullDx, fullDy);
  if (targetDist < 0.5) return 1.0;

  // Cap check steps at 28 on very long switches for hot-loop speed while keeping ~1.5–2m fidelity
  const checkCount = Math.min(28, 1 + Math.ceil(targetDist));
  const stepX = fullDx / checkCount;
  const stepY = fullDy / checkCount;
  const distStep = targetDist / checkCount;

  // Pre-filter active opponents whose bounding box can reach the corridor
  const minLineX = Math.min(ox, ox + fullDx);
  const maxLineX = Math.max(ox, ox + fullDx);
  const minLineY = Math.min(oy, oy + fullDy);
  const maxLineY = Math.max(oy, oy + fullDy);
  const maxConePad = 0.5 + targetDist * 0.25 + 1.5;

  let minOdds = 1.0;

  for (let o = 0; o < 11; o++) {
    const oi = oppTeamStartIdx + o;
    if (snap.active[oi] === 0) continue;
    const opX = snap.px[oi] + snap.pvx[oi] * 0.2;
    const opY = snap.py[oi] + snap.pvy[oi] * 0.2;

    if (
      opX < minLineX - maxConePad ||
      opX > maxLineX + maxConePad ||
      opY < minLineY - maxConePad ||
      opY > maxLineY + maxConePad
    ) {
      continue;
    }

    let checkX = ox;
    let checkY = oy;
    let currentDist = 0;
    for (let i = 1; i <= checkCount; i++) {
      checkX += stepX;
      checkY += stepY;
      currentDist += distStep;

      const maxOppDist = 0.5 + currentDist * 0.25;
      const dx = opX - checkX;
      const dy = opY - checkY;
      const dSq = dx * dx + dy * dy;
      if (dSq >= maxOppDist * maxOppDist) continue;

      const odds = Math.sqrt(dSq) / maxOppDist;
      if (odds < minOdds) {
        minOdds = odds;
        if (minOdds < 0.04) return 0.0;
      }
    }
  }

  return clamp(minOdds, 0, 1);
}

/**
 * Port of GameplayFootball `AI_GetBestDribbleMovement`.
 * Combines:
 *  - Repulsion from nearest 5 predicted opponents (+0.25s, power=2.0, scale=10.0, exp=1.0)
 *  - Strong sideline & endline repulsion (power=4.0, scale=20.0, exp=0.7)
 *  - Constant attraction toward opponent goal (with slight center pull near the backline)
 *
 * Writes normalized direction vector into `out` and returns `nearestOppDist`.
 */
export function computeForceFieldDribble(
  snap: MentalImageSnapshot,
  scratch: GameplayAIScratch,
  curX: number,
  curY: number,
  oppTeamStartIdx: number,
  attacksRight: boolean,
  offenseFactor: number,
  out: Vec2Out
): number {
  const topIdx = scratch.topIdx;
  const topDistSq = scratch.topDistSq;
  for (let k = 0; k < 5; k++) {
    topIdx[k] = -1;
    topDistSq[k] = 1e9;
  }

  // Find nearest 5 active opponents using predicted (+0.25s) positions
  for (let o = 0; o < 11; o++) {
    const oi = oppTeamStartIdx + o;
    if (snap.active[oi] === 0) continue;
    const ox = snap.px[oi] + snap.pvx[oi] * 0.25;
    const oy = snap.py[oi] + snap.pvy[oi] * 0.25;
    const dx = ox - curX;
    const dy = oy - curY;
    const dSq = dx * dx + dy * dy;

    if (dSq >= topDistSq[4]) continue;
    let ins = 4;
    while (ins > 0 && dSq < topDistSq[ins - 1]) {
      topDistSq[ins] = topDistSq[ins - 1];
      topIdx[ins] = topIdx[ins - 1];
      ins--;
    }
    topDistSq[ins] = dSq;
    topIdx[ins] = oi;
  }

  out.x = 0;
  out.y = 0;
  scratch.forceSum = 0;

  // Repel nearest 5 predicted opponents
  for (let k = 0; k < 5; k++) {
    const oi = topIdx[k];
    if (oi < 0) break;
    const ox = snap.px[oi] + snap.pvx[oi] * 0.25;
    const oy = snap.py[oi] + snap.pvy[oi] * 0.25;
    accumulateForceSpot(curX, curY, ox, oy, true, false, 2.0, 10.0, 1.0, 1.0, out, scratch);
  }

  // Boundary repulsion (virtual walls 5m outside pitch lines, matching GameplayFootball margins)
  const nearTouchY = curY < HALF_WIDTH ? -5.0 : PITCH_WIDTH + 5.0;
  accumulateForceSpot(curX, curY, curX, nearTouchY, true, false, 4.0, 20.0, 0.7, 1.0, out, scratch);

  const nearEndX = curX < PITCH_LENGTH * 0.5 ? -5.0 : PITCH_LENGTH + 5.0;
  accumulateForceSpot(curX, curY, nearEndX, curY, true, false, 3.6, 18.0, 0.7, 1.0, out, scratch);

  // Constant goal attraction, pulling inward near the attacking backline
  const goalX = attacksRight ? PITCH_LENGTH : 0;
  const distToOppEnd = Math.abs(goalX - curX);
  const centerPull = clamp(1.0 - distToOppEnd / 26.0, 0.25, 1.0);
  const goalY = HALF_WIDTH + (curY - HALF_WIDTH) * (1.0 - centerPull * 0.75);
  accumulateForceSpot(curX, curY, goalX, goalY, false, true, offenseFactor, 1.0, 1.0, 1.0, out, scratch);

  const mag = Math.hypot(out.x, out.y);
  if (mag > 1e-5) {
    out.x /= mag;
    out.y /= mag;
  } else {
    out.x = attacksRight ? 1 : -1;
    out.y = 0;
  }

  return topIdx[0] >= 0 ? Math.sqrt(topDistSq[0]) : 999;
}

/**
 * Port of GameplayFootball `GetSupportPosition_ForceField`.
 * Moves an off-the-ball teammate smoothly out of defender cover shadows by placing
 * an anti-magnet 2.0 m behind each of the 3 nearest opponents along the carrier -> opponent ray,
 * plus teammate spacing repulsion and ball-trajectory avoidance.
 *
 * Writes the resulting world target offset `(out.x, out.y)` (already clamped to maxShift meters).
 */
export function computeForceFieldSupport(
  snap: MentalImageSnapshot,
  scratch: GameplayAIScratch,
  playerIdx: number,
  curX: number,
  curY: number,
  anchorX: number,
  anchorY: number,
  carrierIdx: number,
  teamStartIdx: number,
  oppTeamStartIdx: number,
  isPassTarget: boolean,
  isMakingRun: boolean,
  roleLaneWeight: number,
  maxShift: number,
  out: Vec2Out
): void {
  const topIdx = scratch.topIdx;
  const topDistSq = scratch.topDistSq;
  for (let k = 0; k < 3; k++) {
    topIdx[k] = -1;
    topDistSq[k] = 1e9;
  }

  // Nearest 3 opponents to this supporting player
  for (let o = 0; o < 11; o++) {
    const oi = oppTeamStartIdx + o;
    if (snap.active[oi] === 0) continue;
    const dx = snap.px[oi] - curX;
    const dy = snap.py[oi] - curY;
    const dSq = dx * dx + dy * dy;
    if (dSq >= topDistSq[2]) continue;
    let ins = 2;
    while (ins > 0 && dSq < topDistSq[ins - 1]) {
      topDistSq[ins] = topDistSq[ins - 1];
      topIdx[ins] = topIdx[ins - 1];
      ins--;
    }
    topDistSq[ins] = dSq;
    topIdx[ins] = oi;
  }

  out.x = 0;
  out.y = 0;
  scratch.forceSum = 0;

  // 1. Anchor attraction (0.7 * (0.3 + 0.7 * clamp(dist/20, 0, 1)))
  const anchorDist = Math.hypot(anchorX - curX, anchorY - curY);
  const anchorPower = 0.7 * (0.3 + 0.7 * clamp(anchorDist / 20.0, 0, 1));
  accumulateForceSpot(curX, curY, anchorX, anchorY, false, true, anchorPower, 1.0, 1.0, 1.0, out, scratch);

  // 2. Cover-shadow anti-magnets: 2.0 m behind each of the 3 nearest opponents relative to carrier
  const refX = carrierIdx >= 0 ? snap.px[carrierIdx] : snap.bx;
  const refY = carrierIdx >= 0 ? snap.py[carrierIdx] : snap.by;
  const shadowScale = isMakingRun ? 2.0 : 5.0;

  for (let k = 0; k < 3; k++) {
    const oi = topIdx[k];
    if (oi < 0) break;
    const ox = snap.px[oi];
    const oy = snap.py[oi];
    const rx = ox - refX;
    const ry = oy - refY;
    const rLen = Math.hypot(rx, ry);
    if (rLen < 0.5) continue;

    const shadowX = ox + (rx / rLen) * 2.0;
    const shadowY = oy + (ry / rLen) * 2.0;
    accumulateForceSpot(
      curX,
      curY,
      shadowX,
      shadowY,
      true,
      false,
      roleLaneWeight,
      shadowScale,
      0.7,
      1.0,
      out,
      scratch
    );
  }

  // 3. Teammate spacing repulsion in possession so teammates don't bunch on the same lane
  for (let m = 1; m < 11; m++) {
    const mi = teamStartIdx + m;
    if (mi === playerIdx || snap.active[mi] === 0) continue;
    accumulateForceSpot(curX, curY, snap.px[mi], snap.py[mi], true, false, 0.4, 10.5, 1.0, 1.0, out, scratch);
  }

  // 4. Ball-path repulsion so non-target teammates step out of active passing lanes
  if (!isPassTarget && carrierIdx < 0) {
    const speedSq = snap.bvx * snap.bvx + snap.bvy * snap.bvy;
    if (speedSq > 4.0) {
      accumulateForceSpot(
        curX,
        curY,
        snap.bx + snap.bvx * 0.2,
        snap.by + snap.bvy * 0.2,
        true,
        false,
        0.95,
        2.6,
        0.5,
        1.0,
        out,
        scratch
      );
      accumulateForceSpot(
        curX,
        curY,
        snap.bx + snap.bvx * 0.35,
        snap.by + snap.bvy * 0.35,
        true,
        false,
        0.75,
        2.6,
        0.5,
        1.0,
        out,
        scratch
      );
    }
  }

  // Normalize as a gentle displacement vector from anchor, capped to maxShift
  const mag = Math.hypot(out.x, out.y);
  if (mag > 1e-5 && scratch.forceSum > 1e-5) {
    const strength = clamp(scratch.forceSum * 0.72, 0, maxShift);
    out.x = (out.x / mag) * strength;
    out.y = (out.y / mag) * strength;
  } else {
    out.x = 0;
    out.y = 0;
  }
}
