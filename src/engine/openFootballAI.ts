import { HALF_WIDTH, PITCH_LENGTH, PITCH_WIDTH } from './types.ts';
import { clamp } from './rng.ts';

/**
 * Pure headless zero-GC TypeScript ports of tactical decision-making & off-ball
 * intelligence algorithms from ZOXEXIVO/open-football:
 *   1. Team phase classification & phase-aware passing valuation (passing/evaluator.rs)
 *   2. Corridor-checked through-ball lead aiming (passing/through_ball.rs)
 *   3. Predictive goal-side + box-mate ClosingPoint (states/engagement/closing.rs)
 *   4. Counter-press window & PressUnit teamwork interaction (states/engagement/counter_press.rs, defending/pressure.rs)
 *   5. Staged box-run arrival & match-clock MarkerEvasion (attacking/box_movement.rs, duels/marker_evasion.rs)
 */

export type OpenFootballPhase =
  | 'BuildUp'
  | 'Progression'
  | 'AttackingTransition'
  | 'Attack'
  | 'Defending';

export interface PhasePassMultipliers {
  forwardMult: number;
  backwardMult: number;
}

export interface OFVec2 {
  x: number;
  y: number;
}

export interface OFPlayerLike {
  index: number;
  teamIdx: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  redCard: boolean;
  isGK: boolean;
  stamina: number;
  attrs: {
    passing: number;
    technique: number;
    composure: number;
    vision: number;
    workRate: number;
    aggression: number;
    anticipation: number;
    offTheBall: number;
    acceleration: number;
    agility: number;
    positioning: number;
    decisions: number;
    pace: number;
  };
}

/**
 * Classifies a team's live tactical phase using ball ownership, normalized ball X,
 * and ticks elapsed since the last possession turnover (4.0 s transition window at 10 Hz).
 */
export function classifyTeamPhase(
  weHaveBall: boolean,
  ballNormX: number,
  tick: number,
  lastTurnoverTick: number,
  lastTurnoverWinnerTeam: number,
  teamIdx: 0 | 1
): OpenFootballPhase {
  if (!weHaveBall) return 'Defending';
  const sinceTurnover = tick - lastTurnoverTick;
  if (lastTurnoverWinnerTeam === teamIdx && sinceTurnover >= 0 && sinceTurnover <= 40) {
    return 'AttackingTransition';
  }
  if (ballNormX < 36) return 'BuildUp';
  if (ballNormX >= 68) return 'Attack';
  return 'Progression';
}

export function getPhasePassMultipliers(phase: OpenFootballPhase): PhasePassMultipliers {
  switch (phase) {
    case 'BuildUp':
      // Recycling to CB/GK is smart, forcing vertical balls less critical
      return { forwardMult: 0.7, backwardMult: 0.35 };
    case 'AttackingTransition':
      // Every forward yard is gold; backward kills the counter
      return { forwardMult: 1.45, backwardMult: 1.22 };
    case 'Attack':
      // Cutbacks and resets to the edge of the box are normal
      return { forwardMult: 1.05, backwardMult: 0.55 };
    case 'Progression':
    case 'Defending':
    default:
      return { forwardMult: 1.0, backwardMult: 1.0 };
  }
}

/**
 * Open-football `TacticalValue` pass scoring adjustment:
 *  - Phase-aware forward/backward multiplier (with composure softening backward fear)
 *  - Sideways cluster penalty exempted on wide switches (> 17 m lateral)
 *  - Width / flank-stretching bonus (central -> wide = +0.25, midfielder wide = +0.15)
 *  - Cutback / central high-xG receiver bonus
 */
export function evaluateOpenFootballPassBonus(
  passerGroup: 'GK' | 'DEF' | 'MID' | 'FWD',
  passerNormX: number,
  passerNormY: number,
  recvNormX: number,
  recvNormY: number,
  passerComposure: number,
  passerVision: number,
  passerPressure: number,
  recvSpace: number,
  dist: number,
  phase: OpenFootballPhase
): number {
  const { forwardMult, backwardMult } = getPhasePassMultipliers(phase);
  const gain = recvNormX - passerNormX;
  const forwardNorm = gain / PITCH_LENGTH;

  let score = 0;

  // 1. Phase-aware progression / recycle weighting
  if (forwardNorm < -0.02) {
    const composureSoften = Math.max(0.5, 1.0 - (passerComposure / 100) * 0.3);
    const backBase = forwardNorm * 2.1 * composureSoften * backwardMult;
    const defPenalty = passerGroup === 'DEF' && passerPressure < 0.45 ? 1.3 : 1.0;
    score += Math.max(-0.75, backBase * defPenalty);
  } else if (forwardNorm > 0) {
    const defReward = passerGroup === 'DEF' ? 1.15 : 1.0;
    score += Math.min(0.65, forwardNorm * 1.95 * forwardMult * defReward);
  }

  // 2. Sideways cluster penalty, exempting wide cross-field switches
  const absGain = Math.abs(gain);
  const absLat = Math.abs(recvNormY - passerNormY);
  if (absGain < 3.5 && absLat > 5.0 && absLat <= PITCH_WIDTH * 0.25) {
    score -= 0.22;
  } else if (absLat > PITCH_WIDTH * 0.32) {
    // Wide switch — stretches the opposing block
    score += 0.14 + (passerVision / 100) * 0.12;
  }

  // 3. Width & flank-stretching bonus
  const passerWidthRatio = clamp(Math.abs(passerNormY - HALF_WIDTH) / HALF_WIDTH, 0, 1);
  const recvWidthRatio = clamp(Math.abs(recvNormY - HALF_WIDTH) / HALF_WIDTH, 0, 1);
  if (passerWidthRatio < 0.4 && recvWidthRatio > 0.5) {
    score += 0.22; // Central -> wide stretching play
  }
  if (passerGroup === 'MID' && recvWidthRatio > 0.42) {
    score += 0.12; // Midfielder distributing to wide runners
  }
  if (recvWidthRatio > 0.65 && recvNormX > 45 && recvNormX < 88) {
    score += 0.14;
  }

  // 4. Optimal passing distance sweet spot (8–22 m moves the block without bunching)
  if (dist < 4.5) score -= 0.14;
  else if (dist >= 8.0 && dist <= 22.0) score += 0.12;

  // 5. Cutback / high-xG central edge-of-box receiver bonus
  if (passerNormX > 82 && passerWidthRatio > 0.38 && recvNormX >= 78 && recvNormX <= 96 && recvWidthRatio < 0.36) {
    if (recvSpace > 2.4) score += 0.34;
  }

  return score;
}

/**
 * Port of `open-football` `ThroughBall` lead aiming & corridor check.
 * Writes the optimal space aim point into `out` and returns `true` if a clean
 * corridor beats the defensive line by at least `minGain`.
 */
export function computeThroughBallAim(
  passer: OFPlayerLike,
  runner: OFPlayerLike,
  players: readonly OFPlayerLike[],
  oppTeamStartIdx: number,
  attacksRight: boolean,
  out: OFVec2
): boolean {
  const dir = attacksRight ? 1 : -1;
  const dist = Math.hypot(runner.x - passer.x, runner.y - passer.y);
  if (dist < 9.0 || dist > 45.0) return false;

  const runnerSpeed = Math.hypot(runner.vx, runner.vy);
  let runDirX: number;
  let runDirY: number;

  if (runnerSpeed >= 1.5) {
    // Trust runner's live sprint heading
    runDirX = runner.vx / runnerSpeed;
    runDirY = runner.vy / runnerSpeed;
  } else {
    // Otherwise assume a run toward goal
    const gx = attacksRight ? PITCH_LENGTH : 0;
    const dx = gx - runner.x;
    const dy = HALF_WIDTH - runner.y;
    const gl = Math.hypot(dx, dy) || 1;
    runDirX = dx / gl;
    runDirY = dy / gl;
  }

  // Must actually be running forward toward opponent goal
  if (runDirX * dir < 0.25) return false;

  const lead = clamp(6.0 + (runner.attrs.pace / 100) * 8.5 + runnerSpeed * 0.55, 5.5, 16.0);
  const aimX = clamp(runner.x + runDirX * lead, 2.0, PITCH_LENGTH - 2.0);
  const aimY = clamp(runner.y + runDirY * lead, 2.0, PITCH_WIDTH - 2.0);

  // Must gain at least 5.5 m closer to goal than runner currently is
  if ((aimX - runner.x) * dir < 5.5) return false;

  // Corridor check: elite passing/technique narrows the required clean corridor by up to 45%
  const quality = (passer.attrs.passing + passer.attrs.technique) / 200;
  const corridor = 2.6 * (1 - quality * 0.45);
  const segX = aimX - passer.x;
  const segY = aimY - passer.y;
  const segLenSq = segX * segX + segY * segY;
  if (segLenSq < 1e-4) return false;

  for (let i = 0; i < 11; i++) {
    const o = players[oppTeamStartIdx + i];
    if (o.redCard || o.isGK) continue;
    const tProj = ((o.x - passer.x) * segX + (o.y - passer.y) * segY) / segLenSq;
    if (tProj <= 0.08 || tProj >= 0.96) continue;
    const cx = passer.x + segX * tProj;
    const cy = passer.y + segY * tProj;
    const dLine = Math.hypot(o.x - cx, o.y - cy);
    if (dLine < corridor) return false;
  }

  out.x = aimX;
  out.y = aimY;
  return true;
}

/**
 * Port of `open-football` `ClosingPoint`.
 * Blends the carrier's current run direction with the mean bearing from the carrier
 * to our goal + attackers threatening inside our box, standing off goal-side so
 * defenders cut angles instead of running straight behind the carrier.
 */
export function computeClosingPoint(
  carrierX: number,
  carrierY: number,
  carrierVx: number,
  carrierVy: number,
  ownGoalX: number,
  players: readonly OFPlayerLike[],
  oppTeamStartIdx: number,
  carrierIdx: number,
  standOff: number,
  out: OFVec2
): void {
  const gdx = ownGoalX - carrierX;
  const gdy = HALF_WIDTH - carrierY;
  const gLen = Math.hypot(gdx, gdy) || 1;
  let bx = gdx / gLen;
  let by = gdy / gLen;

  // Include bearing to any other opponent attackers lurking within 22m of our goal
  for (let i = 1; i < 11; i++) {
    const o = players[oppTeamStartIdx + i];
    if (o.redCard || o.index === carrierIdx) continue;
    const dGoal = Math.hypot(o.x - ownGoalX, o.y - HALF_WIDTH);
    if (dGoal > 22.0) continue;
    const mdx = o.x - carrierX;
    const mdy = o.y - carrierY;
    const ml = Math.hypot(mdx, mdy);
    if (ml > 1.0) {
      bx += mdx / ml;
      by += mdy / ml;
    }
  }
  const bLen = Math.hypot(bx, by) || 1;
  bx /= bLen;
  by /= bLen;

  // Carrier's threatened run direction (fallback to straight at goal line if nearly stationary)
  const spd = Math.hypot(carrierVx, carrierVy);
  let rx: number;
  let ry: number;
  if (spd > 0.65) {
    rx = carrierVx / spd;
    ry = carrierVy / spd;
  } else {
    rx = ownGoalX >= carrierX ? 1 : -1;
    ry = 0;
  }

  // Weight toward run direction more strongly when carrier is moving fast toward goal
  const towardGoalDot = Math.max(0, rx * (gdx / gLen) + ry * (gdy / gLen));
  const runWeight = clamp(0.18 + towardGoalDot * 0.42 * clamp(spd / 5.5, 0, 1), 0.15, 0.58);

  let hx = (1 - runWeight) * bx + runWeight * rx;
  let hy = (1 - runWeight) * by + runWeight * ry;
  const hLen = Math.hypot(hx, hy) || 1;
  hx /= hLen;
  hy /= hLen;

  out.x = clamp(carrierX + hx * standOff, 1.5, PITCH_LENGTH - 1.5);
  out.y = clamp(carrierY + hy * standOff, 1.5, PITCH_WIDTH - 1.5);
}

/**
 * Port of `open-football` `CounterPress` + `PressUnit`.
 * In the first 1.5 seconds (15 ticks at 10 Hz) after losing the ball, the player who
 * lost it (unit = 1.0) and nearby teammates (unit = teamwork × press interaction)
 * immediately surge back onto the new carrier before dropping into block shape.
 */
export function shouldCounterPress(
  player: OFPlayerLike,
  carrierX: number,
  carrierY: number,
  tick: number,
  lastTurnoverTick: number,
  lastTurnoverLoserTeam: number,
  lastTurnoverLoserIdx: number,
  pressIntensity01: number
): boolean {
  if (player.isGK || player.redCard) return false;
  if (lastTurnoverLoserTeam !== player.teamIdx) return false;
  const elapsed = tick - lastTurnoverTick;
  if (elapsed < 0 || elapsed > 12) return false;

  const gap = Math.hypot(carrierX - player.x, carrierY - player.y);
  const maxRange = 12.0;
  if (gap > maxRange) return false;

  const drive = (player.attrs.anticipation + player.attrs.composure) * 0.5;
  const attitude = (player.attrs.workRate * 0.45 + player.attrs.aggression * 0.25 + drive * 0.3) / 100;
  const legs = clamp(player.stamina / 100, 0.35, 1.0);
  // PressUnit: cohesive positioning/decisions matter as an interaction with the team's pressing intensity
  const isLoser = player.index === lastTurnoverLoserIdx;
  const cohesionNorm = (player.attrs.decisions + player.attrs.positioning) / 200;
  const unit = isLoser ? 1.0 : clamp(1.0 + (cohesionNorm - 0.5) * 0.8 * pressIntensity01, 0.72, 1.28);

  const urge = clamp(attitude * (0.5 + pressIntensity01) * legs * unit, 0, 1);
  const need = 0.36 + (1.0 - 0.36) * (gap / maxRange);
  return urge >= need;
}

/**
 * Port of `open-football` `BoxMovement` staging factor.
 * Ball crossing halfway (0.48) starts the run; final third (0.65) completes it.
 * Prevents forwards from standing statically inside the box while defenders build up.
 */
export function getBoxArrivalStage(ballNormX: number, ballInFlightIntoBox: boolean): number {
  if (ballInFlightIntoBox) return 1.0;
  const progress = ballNormX / PITCH_LENGTH;
  return clamp((progress - 0.48) / (0.65 - 0.48), 0, 1);
}

/**
 * Port of `open-football` `MarkerEvasion` + match-clock elliptical checking cadence.
 * Offsets an off-ball attacker to the marker's blind side / seam / double-movement
 * pocket so attackers actually shake markers instead of waiting statically on a line.
 */
export function computeMarkerEvasionOffset(
  player: OFPlayerLike,
  players: readonly OFPlayerLike[],
  oppTeamStartIdx: number,
  ballX: number,
  ballY: number,
  timeSec: number,
  out: OFVec2
): void {
  out.x = 0;
  out.y = 0;

  // Match-clock keyed elliptical work (~4s period — never reset by state churn)
  const phase = timeSec * ((Math.PI * 2) / 4.0) + player.index * 1.17;
  const otbScale = 0.45 + (player.attrs.offTheBall / 100) * 0.9;
  const workX = Math.cos(phase) * 1.2 * otbScale;
  const workY = Math.sin(phase) * 1.8 * otbScale;

  // Locate nearest marker within 7.5 m
  let markerIdx = -1;
  let bestDist = 7.5;
  for (let i = 1; i < 11; i++) {
    const o = players[oppTeamStartIdx + i];
    if (o.redCard) continue;
    const d = Math.hypot(o.x - player.x, o.y - player.y);
    if (d < bestDist) {
      bestDist = d;
      markerIdx = o.index;
    }
  }

  if (markerIdx < 0) {
    out.x = workX;
    out.y = workY;
    return;
  }

  const m = players[markerIdx];
  const tightness = clamp(1.0 - bestDist / 7.5, 0, 1);

  // Skill contest: attacker's movement vs marker's reading
  const attSkill = player.attrs.offTheBall * 0.45 + player.attrs.acceleration * 0.3 + player.attrs.agility * 0.25;
  const defSkill = m.attrs.positioning * 0.4 + m.attrs.decisions * 0.35 + m.attrs.composure * 0.25;
  const edge = clamp(0.5 + (attSkill - defSkill) / 65, 0.2, 0.92);

  // Blind-side tangent perpendicular to the marker->ball line (reversing periodically for double movement)
  const bmX = ballX - m.x;
  const bmY = ballY - m.y;
  const bmLen = Math.hypot(bmX, bmY) || 1;
  const sideFlip = Math.sin(timeSec * 1.45 + player.index * 2.1) >= 0 ? 1 : -1;
  const perpX = (-bmY / bmLen) * sideFlip;
  const perpY = (bmX / bmLen) * sideFlip;

  // Step slightly away from the marker's sight line & double-move across their shoulder
  const awayX = -(bmX / bmLen) * 0.32;
  const awayY = -(bmY / bmLen) * 0.32;
  const amp = clamp(tightness * edge * 2.8, 0, 2.3);

  out.x = workX * 0.32 + (perpX + awayX) * amp;
  out.y = workY * 0.32 + (perpY + awayY) * amp;
}
