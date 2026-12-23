import { GOAL_HALF_WIDTH, PITCH_LENGTH, HALF_WIDTH, ShotSituation, XGBucketStat } from './types.ts';
import { clamp, sigmoid } from './rng.ts';

/**
 * Calibratable logistic parameters for Stage 1 geometric rawXG
 * (defined as goal probability for an average-50 shooter vs average-50 keeper).
 * Empirically tuned via scripts/calibrate.ts on mirrored average-50 squads.
 */
export const XG_PARAMS = {
  // Open-play footed shot baseline (tuned on mirrored average-50 squads)
  intercept: -1.62,
  distCoeff: -0.145,       // per meter from goal center
  angleCoeff: 1.62,        // radians of open angle to goalposts
  blockerCoeff: -0.22,     // per defender inside shot cone
  pressureCoeff: -0.10,    // proximity pressure [0..1]
  // Situation / body-part logit offsets
  oneOnOneBonus: 0.90,
  headerPenalty: -0.18,
  reboundBonus: 0.55,
  directFkOffset: -0.05,
  penaltyBaseXG: 0.77,
  // Stage 2 symmetric attribute log-odds scale (around attr=50)
  shooterAttrScale: 0.036,
  keeperAttrScale: 0.032,
  homeAdvantageShotLogit: 0.095,
  // Shot on-target base (modulated by attrs & distance)
  onTargetBaseLogit: 0.25,
  onTargetDistCoeff: -0.055,
  onTargetHeaderPenalty: -0.20,
};

export const XG_BUCKET_DEFS: Array<{ label: string; min: number; max: number }> = [
  { label: '0.00–0.05', min: 0.0, max: 0.05 },
  { label: '0.05–0.10', min: 0.05, max: 0.10 },
  { label: '0.10–0.20', min: 0.10, max: 0.20 },
  { label: '0.20–0.35', min: 0.20, max: 0.35 },
  { label: '0.35–0.55', min: 0.35, max: 0.55 },
  { label: '0.55+',     min: 0.55, max: 1.01 },
];

export function createEmptyXGBuckets(): XGBucketStat[] {
  return XG_BUCKET_DEFS.map((d) => ({
    label: d.label,
    min: d.min,
    max: d.max,
    shots: 0,
    goals: 0,
    xGSum: 0,
  }));
}

export function addShotToXGBuckets(buckets: XGBucketStat[], xG: number, isGoal: boolean): void {
  for (let i = 0; i < buckets.length; i++) {
    const b = buckets[i];
    if (xG >= b.min && (xG < b.max || i === buckets.length - 1)) {
      b.shots += 1;
      b.xGSum += xG;
      if (isGoal) b.goals += 1;
      return;
    }
  }
}

/**
 * Computes geometric shot angle (radians) between the two goalposts
 * from attack-right normalized coordinates (goal at x = 105, y = 34).
 */
export function computeShotGeometry(normX: number, normY: number): { dist: number; angle: number } {
  const dx = Math.max(0.5, PITCH_LENGTH - normX);
  const dy = normY - HALF_WIDTH;
  const dist = Math.hypot(dx, dy);

  const yTop = HALF_WIDTH - GOAL_HALF_WIDTH;
  const yBot = HALF_WIDTH + GOAL_HALF_WIDTH;
  const a1 = Math.atan2(yTop - normY, dx);
  const a2 = Math.atan2(yBot - normY, dx);
  const angle = Math.abs(a2 - a1);
  return { dist, angle };
}

/**
 * Stage 1: Geometric baseline rawXG for average-50 shooter vs average-50 keeper.
 */
export function computeRawXG(
  dist: number,
  angle: number,
  defendersInCone: number,
  pressure: number,
  situation: ShotSituation
): number {
  if (situation === 'penalty') {
    return XG_PARAMS.penaltyBaseXG;
  }

  let logit =
    XG_PARAMS.intercept +
    XG_PARAMS.distCoeff * dist +
    XG_PARAMS.angleCoeff * angle +
    XG_PARAMS.blockerCoeff * Math.min(defendersInCone, 4) +
    XG_PARAMS.pressureCoeff * pressure;

  if (situation === 'one_on_one') logit += XG_PARAMS.oneOnOneBonus;
  else if (situation === 'header') logit += XG_PARAMS.headerPenalty;
  else if (situation === 'rebound') logit += XG_PARAMS.reboundBonus;
  else if (situation === 'direct_fk') logit += XG_PARAMS.directFkOffset;

  return clamp(sigmoid(logit), 0.01, 0.92);
}

/**
 * Stage 2: Exact goal probability given rawXG plus symmetric attribute deltas
 * (0 logit shift when both shooter and keeper are rated 50).
 */
export function computeGoalProbability(
  rawXG: number,
  shooterComposite: number,
  keeperComposite: number,
  staminaFactor: number,
  isHome: boolean,
  homeAdvantageEnabled: boolean
): number {
  const clamped = clamp(rawXG, 0.005, 0.985);
  const baseLogit = Math.log(clamped / (1 - clamped));
  const fatiguePenalty = staminaFactor < 0.6 ? (0.6 - staminaFactor) * -0.45 : 0;
  const homeShift = homeAdvantageEnabled
    ? isHome
      ? XG_PARAMS.homeAdvantageShotLogit
      : -XG_PARAMS.homeAdvantageShotLogit * 0.55
    : 0;
  const logit =
    baseLogit +
    (shooterComposite - 50) * XG_PARAMS.shooterAttrScale -
    (keeperComposite - 50) * XG_PARAMS.keeperAttrScale +
    fatiguePenalty +
    homeShift;
  return clamp(sigmoid(logit), 0.005, 0.96);
}

/**
 * Probability that an unblocked shot is on target (given goal prob lower bound).
 */
export function computeOnTargetProbability(
  dist: number,
  shooterComposite: number,
  pressure: number,
  situation: ShotSituation,
  goalProb: number
): number {
  if (situation === 'penalty') return Math.max(goalProb, 0.86);
  let logit =
    XG_PARAMS.onTargetBaseLogit +
    XG_PARAMS.onTargetDistCoeff * dist +
    (shooterComposite - 50) * 0.02 -
    pressure * 0.35;
  if (situation === 'header') logit += XG_PARAMS.onTargetHeaderPenalty;
  if (situation === 'one_on_one') logit += 0.45;
  if (situation === 'direct_fk') logit += 0.1;
  return clamp(Math.max(goalProb + 0.06, sigmoid(logit)), 0.12, 0.96);
}
