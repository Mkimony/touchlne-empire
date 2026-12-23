import {
  BatchAggregate,
  BatchShardRequest,
  MatchConfig,
  MatchSummary,
} from './types.ts';
import { MatchSimulation } from './matchEngine.ts';
import { createEmptyXGBuckets } from './xg.ts';

export function createEmptyAggregate(): BatchAggregate {
  return {
    matches: 0,
    totalTicks: 0,
    homeWins: 0,
    draws: 0,
    awayWins: 0,
    totalGoals: 0,
    homeGoals: 0,
    awayGoals: 0,
    totalShots: 0,
    totalShotsOnTarget: 0,
    totalShotsBlocked: 0,
    totalXG: 0,
    totalPassesAttempted: 0,
    totalPassesCompleted: 0,
    totalPassLength: 0,
    totalFouls: 0,
    totalYellows: 0,
    totalReds: 0,
    totalOffsides: 0,
    totalCorners: 0,
    totalPenalties: 0,
    totalSaves: 0,
    totalSetPieceGoals: 0,
    cornerGoals: 0,
    fkGoals: 0,
    penaltyGoals: 0,
    throwInGoals: 0,
    lateGoals: 0,
    homeAvgPossessionSum: 0,
    homeDistanceSum: 0,
    awayDistanceSum: 0,
    homeStaminaEndSum: 0,
    awayStaminaEndSum: 0,
    homeOppThirdTurnoversSum: 0,
    awayOppThirdTurnoversSum: 0,
    homeOwnHalfTurnoversSum: 0,
    awayOwnHalfTurnoversSum: 0,
    homeBallsInBehindSum: 0,
    awayBallsInBehindSum: 0,
    homeXGSum: 0,
    awayXGSum: 0,
    homePassAccSum: 0,
    awayPassAccSum: 0,
    homePassCountSum: 0,
    awayPassCountSum: 0,
    homeAvgPassLenSum: 0,
    awayAvgPassLenSum: 0,
    homeFoulsSum: 0,
    awayFoulsSum: 0,
    homeStrikerTouchXSum: 0,
    awayStrikerTouchXSum: 0,
    homeWideTouchYDistSum: 0,
    awayWideTouchYDistSum: 0,
    xGBuckets: createEmptyXGBuckets(),
    goalMinutesHist: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    minGoalsInMatch: 999,
    maxGoalsInMatch: -1,
    minGoalsSeed: 0,
    maxGoalsSeed: 0,
    elapsedMs: 0,
  };
}

export function foldSummaryIntoAggregate(agg: BatchAggregate, s: MatchSummary, flipped: boolean): void {
  const h = flipped ? s.stats.away : s.stats.home;
  const a = flipped ? s.stats.home : s.stats.away;
  const hPoss = flipped ? s.stats.awayPossessionPct : s.stats.homePossessionPct;

  agg.matches += 1;
  agg.totalTicks += s.stats.totalTicks;

  if (h.goals > a.goals) agg.homeWins += 1;
  else if (h.goals < a.goals) agg.awayWins += 1;
  else agg.draws += 1;

  const totalG = h.goals + a.goals;
  agg.totalGoals += totalG;
  agg.homeGoals += h.goals;
  agg.awayGoals += a.goals;

  if (totalG < agg.minGoalsInMatch) {
    agg.minGoalsInMatch = totalG;
    agg.minGoalsSeed = s.matchSeed;
  }
  if (totalG > agg.maxGoalsInMatch) {
    agg.maxGoalsInMatch = totalG;
    agg.maxGoalsSeed = s.matchSeed;
  }

  agg.totalShots += h.shots + a.shots;
  agg.totalShotsOnTarget += h.shotsOnTarget + a.shotsOnTarget;
  agg.totalShotsBlocked += h.shotsBlocked + a.shotsBlocked;
  agg.totalXG += h.xG + a.xG;
  agg.totalPassesAttempted += h.passesAttempted + a.passesAttempted;
  agg.totalPassesCompleted += h.passesCompleted + a.passesCompleted;
  agg.totalPassLength += h.passLengthSum + a.passLengthSum;
  agg.totalFouls += h.fouls + a.fouls;
  agg.totalYellows += h.yellowCards + a.yellowCards;
  agg.totalReds += h.redCards + a.redCards;
  agg.totalOffsides += h.offsides + a.offsides;
  agg.totalCorners += h.corners + a.corners;
  agg.totalPenalties += h.penalties + a.penalties;
  agg.totalSaves += h.saves + a.saves;
  agg.totalSetPieceGoals += s.setPieceGoalsTotal;
  agg.cornerGoals += s.cornerGoals;
  agg.fkGoals += s.fkGoals;
  agg.penaltyGoals += s.penaltyGoals;
  agg.throwInGoals += s.throwInGoals;
  agg.lateGoals += h.lateGoals + a.lateGoals;

  agg.homeAvgPossessionSum += hPoss;
  agg.homeDistanceSum += h.distanceMeters;
  agg.awayDistanceSum += a.distanceMeters;
  agg.homeStaminaEndSum += h.avgStaminaEnd;
  agg.awayStaminaEndSum += a.avgStaminaEnd;
  agg.homeOppThirdTurnoversSum += h.turnoversInFinalThird;
  agg.awayOppThirdTurnoversSum += a.turnoversInFinalThird;
  agg.homeOwnHalfTurnoversSum += h.turnoversInOwnHalf;
  agg.awayOwnHalfTurnoversSum += a.turnoversInOwnHalf;
  agg.homeBallsInBehindSum += h.ballsInBehindAllowed;
  agg.awayBallsInBehindSum += a.ballsInBehindAllowed;
  agg.homeXGSum += h.xG;
  agg.awayXGSum += a.xG;
  agg.homePassCountSum += h.passesCompleted;
  agg.awayPassCountSum += a.passesCompleted;
  agg.homePassAccSum += h.passesAttempted > 0 ? (h.passesCompleted / h.passesAttempted) * 100 : 0;
  agg.awayPassAccSum += a.passesAttempted > 0 ? (a.passesCompleted / a.passesAttempted) * 100 : 0;
  agg.homeAvgPassLenSum += h.passesAttempted > 0 ? h.passLengthSum / h.passesAttempted : 0;
  agg.awayAvgPassLenSum += a.passesAttempted > 0 ? a.passLengthSum / a.passesAttempted : 0;
  agg.homeFoulsSum += h.fouls;
  agg.awayFoulsSum += a.fouls;
  agg.homeStrikerTouchXSum += h.strikerTouchCount > 0 ? h.strikerTouchXSum / h.strikerTouchCount : 50;
  agg.awayStrikerTouchXSum += a.strikerTouchCount > 0 ? a.strikerTouchXSum / a.strikerTouchCount : 50;
  agg.homeWideTouchYDistSum += h.wideTouchCount > 0 ? h.wideTouchYDistSum / h.wideTouchCount : 15;
  agg.awayWideTouchYDistSum += a.wideTouchCount > 0 ? a.wideTouchYDistSum / a.wideTouchCount : 15;

  for (let i = 0; i < agg.xGBuckets.length; i++) {
    agg.xGBuckets[i].shots += s.xGBuckets[i].shots;
    agg.xGBuckets[i].goals += s.xGBuckets[i].goals;
    agg.xGBuckets[i].xGSum += s.xGBuckets[i].xGSum;
  }

  for (let i = 0; i < s.goalMinutes.length; i++) {
    const bucket = Math.min(9, Math.max(0, Math.floor((s.goalMinutes[i] - 1) / 10)));
    agg.goalMinutesHist[bucket] += 1;
  }
}

export function mergeAggregates(a: BatchAggregate, b: BatchAggregate): BatchAggregate {
  const out = createEmptyAggregate();
  out.matches = a.matches + b.matches;
  out.totalTicks = a.totalTicks + b.totalTicks;
  out.homeWins = a.homeWins + b.homeWins;
  out.draws = a.draws + b.draws;
  out.awayWins = a.awayWins + b.awayWins;
  out.totalGoals = a.totalGoals + b.totalGoals;
  out.homeGoals = a.homeGoals + b.homeGoals;
  out.awayGoals = a.awayGoals + b.awayGoals;
  out.totalShots = a.totalShots + b.totalShots;
  out.totalShotsOnTarget = a.totalShotsOnTarget + b.totalShotsOnTarget;
  out.totalShotsBlocked = a.totalShotsBlocked + b.totalShotsBlocked;
  out.totalXG = a.totalXG + b.totalXG;
  out.totalPassesAttempted = a.totalPassesAttempted + b.totalPassesAttempted;
  out.totalPassesCompleted = a.totalPassesCompleted + b.totalPassesCompleted;
  out.totalPassLength = a.totalPassLength + b.totalPassLength;
  out.totalFouls = a.totalFouls + b.totalFouls;
  out.totalYellows = a.totalYellows + b.totalYellows;
  out.totalReds = a.totalReds + b.totalReds;
  out.totalOffsides = a.totalOffsides + b.totalOffsides;
  out.totalCorners = a.totalCorners + b.totalCorners;
  out.totalPenalties = a.totalPenalties + b.totalPenalties;
  out.totalSaves = a.totalSaves + b.totalSaves;
  out.totalSetPieceGoals = a.totalSetPieceGoals + b.totalSetPieceGoals;
  out.cornerGoals = a.cornerGoals + b.cornerGoals;
  out.fkGoals = a.fkGoals + b.fkGoals;
  out.penaltyGoals = a.penaltyGoals + b.penaltyGoals;
  out.throwInGoals = a.throwInGoals + b.throwInGoals;
  out.lateGoals = a.lateGoals + b.lateGoals;
  out.homeAvgPossessionSum = a.homeAvgPossessionSum + b.homeAvgPossessionSum;
  out.homeDistanceSum = a.homeDistanceSum + b.homeDistanceSum;
  out.awayDistanceSum = a.awayDistanceSum + b.awayDistanceSum;
  out.homeStaminaEndSum = a.homeStaminaEndSum + b.homeStaminaEndSum;
  out.awayStaminaEndSum = a.awayStaminaEndSum + b.awayStaminaEndSum;
  out.homeOppThirdTurnoversSum = a.homeOppThirdTurnoversSum + b.homeOppThirdTurnoversSum;
  out.awayOppThirdTurnoversSum = a.awayOppThirdTurnoversSum + b.awayOppThirdTurnoversSum;
  out.homeOwnHalfTurnoversSum = a.homeOwnHalfTurnoversSum + b.homeOwnHalfTurnoversSum;
  out.awayOwnHalfTurnoversSum = a.awayOwnHalfTurnoversSum + b.awayOwnHalfTurnoversSum;
  out.homeBallsInBehindSum = a.homeBallsInBehindSum + b.homeBallsInBehindSum;
  out.awayBallsInBehindSum = a.awayBallsInBehindSum + b.awayBallsInBehindSum;
  out.homeXGSum = a.homeXGSum + b.homeXGSum;
  out.awayXGSum = a.awayXGSum + b.awayXGSum;
  out.homePassAccSum = a.homePassAccSum + b.homePassAccSum;
  out.awayPassAccSum = a.awayPassAccSum + b.awayPassAccSum;
  out.homePassCountSum = a.homePassCountSum + b.homePassCountSum;
  out.awayPassCountSum = a.awayPassCountSum + b.awayPassCountSum;
  out.homeAvgPassLenSum = a.homeAvgPassLenSum + b.homeAvgPassLenSum;
  out.awayAvgPassLenSum = a.awayAvgPassLenSum + b.awayAvgPassLenSum;
  out.homeFoulsSum = a.homeFoulsSum + b.homeFoulsSum;
  out.awayFoulsSum = a.awayFoulsSum + b.awayFoulsSum;
  out.homeStrikerTouchXSum = a.homeStrikerTouchXSum + b.homeStrikerTouchXSum;
  out.awayStrikerTouchXSum = a.awayStrikerTouchXSum + b.awayStrikerTouchXSum;
  out.homeWideTouchYDistSum = a.homeWideTouchYDistSum + b.homeWideTouchYDistSum;
  out.awayWideTouchYDistSum = a.awayWideTouchYDistSum + b.awayWideTouchYDistSum;

  for (let i = 0; i < out.xGBuckets.length; i++) {
    out.xGBuckets[i].shots = a.xGBuckets[i].shots + b.xGBuckets[i].shots;
    out.xGBuckets[i].goals = a.xGBuckets[i].goals + b.xGBuckets[i].goals;
    out.xGBuckets[i].xGSum = a.xGBuckets[i].xGSum + b.xGBuckets[i].xGSum;
  }
  for (let i = 0; i < out.goalMinutesHist.length; i++) {
    out.goalMinutesHist[i] = a.goalMinutesHist[i] + b.goalMinutesHist[i];
  }
  if (a.minGoalsInMatch <= b.minGoalsInMatch) {
    out.minGoalsInMatch = a.minGoalsInMatch;
    out.minGoalsSeed = a.minGoalsSeed;
  } else {
    out.minGoalsInMatch = b.minGoalsInMatch;
    out.minGoalsSeed = b.minGoalsSeed;
  }
  if (a.maxGoalsInMatch >= b.maxGoalsInMatch) {
    out.maxGoalsInMatch = a.maxGoalsInMatch;
    out.maxGoalsSeed = a.maxGoalsSeed;
  } else {
    out.maxGoalsInMatch = b.maxGoalsInMatch;
    out.maxGoalsSeed = b.maxGoalsSeed;
  }
  out.elapsedMs = Math.max(a.elapsedMs, b.elapsedMs);
  return out;
}

export function executeBatchShard(
  req: BatchShardRequest,
  onProgress?: (completed: number, elapsedMs: number) => void,
  shouldCancel?: () => boolean
): BatchAggregate {
  const agg = createEmptyAggregate();
  const start = performance.now();

  for (let i = 0; i < req.count; i++) {
    if (shouldCancel && shouldCancel()) break;
    const seed = req.seedStart + i;
    const swap = req.swapHomeAway && (i % 2 === 1);
    const config: MatchConfig = swap
      ? {
          seed,
          homeSquad: req.awaySquad,
          awaySquad: req.homeSquad,
          homeTactic: req.awayTactic,
          awayTactic: req.homeTactic,
          homeAdvantage: req.homeAdvantage,
          pitchCondition: req.pitchCondition,
        }
      : {
          seed,
          homeSquad: req.homeSquad,
          awaySquad: req.awaySquad,
          homeTactic: req.homeTactic,
          awayTactic: req.awayTactic,
          homeAdvantage: req.homeAdvantage,
          pitchCondition: req.pitchCondition,
        };

    const sim = new MatchSimulation(config, { recordEvents: false });
    const summary = sim.runToCompletion();
    foldSummaryIntoAggregate(agg, summary, swap);

    if (onProgress && ((i + 1) % req.progressEvery === 0 || i === req.count - 1)) {
      onProgress(i + 1, performance.now() - start);
    }
  }

  agg.elapsedMs = performance.now() - start;
  return agg;
}
