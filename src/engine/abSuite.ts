import {
  ABTestResult,
  BatchAggregate,
  PitchCondition,
  Squad,
  TeamTactic,
} from './types.ts';
import { cloneTactic, createDefaultTactic } from './roles.ts';
import { createMirroredSquad } from './squads.ts';

export interface ABTestSpec {
  id: string;
  title: string;
  description: string;
  sideALabel: string;
  sideBLabel: string;
  homeSquad: Squad;
  awaySquad: Squad;
  homeTactic: TeamTactic;
  awayTactic: TeamTactic;
  homeAdvantage: boolean;
  pitchCondition: PitchCondition;
  evaluate: (agg: BatchAggregate) => ABTestResult['checks'];
}

export function buildTacticalABSuite(matchesPerTest: number): ABTestSpec[] {
  const mirrorA = createMirroredSquad('home', 0);
  const mirrorB = createMirroredSquad('away', 0);

  // 1. High Press vs Low Block
  const highPress = createDefaultTactic('4-3-3', mirrorA, {
    mentality: 'positive',
    defensiveLine: 86,
    pressing: 92,
    width: 56,
    passingDirectness: 48,
    tempo: 78,
  });
  const lowBlock = createDefaultTactic('5-3-2', mirrorB, {
    mentality: 'cautious',
    defensiveLine: 18,
    pressing: 18,
    width: 34,
    passingDirectness: 74,
    tempo: 56,
  });

  // 2. Short Possession vs Direct High Tempo
  const shortPoss = createDefaultTactic('4-3-3', mirrorA, {
    mentality: 'balanced',
    defensiveLine: 55,
    pressing: 50,
    width: 68,
    passingDirectness: 12,
    tempo: 20,
  });
  const directBall = createDefaultTactic('4-4-2', mirrorB, {
    mentality: 'balanced',
    defensiveLine: 45,
    pressing: 50,
    width: 52,
    passingDirectness: 92,
    tempo: 88,
  });

  // 3. Attacking vs Cautious Mentality (same formation)
  const attacking = createDefaultTactic('4-3-3', mirrorA, {
    mentality: 'attacking',
    defensiveLine: 72,
    pressing: 65,
    width: 56,
    passingDirectness: 48,
    tempo: 68,
  });
  const cautious = createDefaultTactic('4-3-3', mirrorB, {
    mentality: 'very_cautious',
    defensiveLine: 28,
    pressing: 32,
    width: 44,
    passingDirectness: 52,
    tempo: 36,
  });

  // 4. Role Swap: False Nine & Inside Forwards vs Poacher & Touchline Wingers
  const roleA = cloneTactic(createDefaultTactic('4-3-3', mirrorA));
  roleA.assignments[8].role = 'IF';
  roleA.assignments[8].duty = 'attack';
  roleA.assignments[9].role = 'IF';
  roleA.assignments[9].duty = 'attack';
  roleA.assignments[10].role = 'F9';
  roleA.assignments[10].duty = 'support';

  const roleB = cloneTactic(createDefaultTactic('4-3-3', mirrorB));
  roleB.assignments[8].role = 'W';
  roleB.assignments[8].duty = 'attack';
  roleB.assignments[9].role = 'W';
  roleB.assignments[9].duty = 'attack';
  roleB.assignments[10].role = 'P';
  roleB.assignments[10].duty = 'attack';

  // 5. Skill Rating Gap (+15 vs 0)
  const eliteSquad = createMirroredSquad('home', 15);
  const avgSquad = createMirroredSquad('away', 0);
  const eliteTactic = createDefaultTactic('4-3-3', eliteSquad);
  const avgTactic = createDefaultTactic('4-3-3', avgSquad);

  void matchesPerTest;

  return [
    {
      id: 'high_press_vs_low_block',
      title: 'High Press vs Low Block',
      description: 'Mirrored squads on paired seeds — validates pressing turnovers, distance, fatigue, and fouls.',
      sideALabel: 'High Press',
      sideBLabel: 'Low Block',
      homeSquad: mirrorA,
      awaySquad: mirrorB,
      homeTactic: highPress,
      awayTactic: lowBlock,
      homeAdvantage: false,
      pitchCondition: 'lush',
      evaluate: (agg) => {
        const n = Math.max(1, agg.matches);
        const hTo = agg.homeOppThirdTurnoversSum / n;
        const aTo = agg.awayOppThirdTurnoversSum / n;
        const hStam = agg.homeStaminaEndSum / n;
        const aStam = agg.awayStaminaEndSum / n;
        const hDist = agg.homeDistanceSum / n / 1000;
        const aDist = agg.awayDistanceSum / n / 1000;
        const hFoul = agg.homeFoulsSum / n;
        const aFoul = agg.awayFoulsSum / n;
        return [
          {
            label: 'Final-third turnovers won / match',
            unit: '',
            valueA: hTo,
            valueB: aTo,
            delta: hTo - aTo,
            expectedDirection: 'higher_A',
            passed: hTo > aTo,
          },
          {
            label: 'Team distance covered',
            unit: 'km',
            valueA: hDist,
            valueB: aDist,
            delta: hDist - aDist,
            expectedDirection: 'higher_A',
            passed: hDist > aDist,
          },
          {
            label: 'End-of-match stamina (fatigue)',
            unit: '%',
            valueA: hStam,
            valueB: aStam,
            delta: hStam - aStam,
            expectedDirection: 'higher_B',
            passed: hStam < aStam,
          },
          {
            label: 'Fouls committed / match',
            unit: '',
            valueA: hFoul,
            valueB: aFoul,
            delta: hFoul - aFoul,
            expectedDirection: 'higher_A',
            passed: hFoul > aFoul,
          },
        ];
      },
    },
    {
      id: 'short_vs_direct',
      title: 'Short Possession vs Direct Ball',
      description: 'Validates that passing directness and tempo shift possession, pass length, and accuracy.',
      sideALabel: 'Short Poss.',
      sideBLabel: 'Direct Ball',
      homeSquad: mirrorA,
      awaySquad: mirrorB,
      homeTactic: shortPoss,
      awayTactic: directBall,
      homeAdvantage: false,
      pitchCondition: 'lush',
      evaluate: (agg) => {
        const n = Math.max(1, agg.matches);
        const hPoss = agg.homeAvgPossessionSum / n;
        const aPoss = 100 - hPoss;
        const hPass = agg.homePassCountSum / n;
        const aPass = agg.awayPassCountSum / n;
        const hLen = agg.homeAvgPassLenSum / n;
        const aLen = agg.awayAvgPassLenSum / n;
        const hAcc = agg.homePassAccSum / n;
        const aAcc = agg.awayPassAccSum / n;
        return [
          {
            label: 'Possession share',
            unit: '%',
            valueA: hPoss,
            valueB: aPoss,
            delta: hPoss - aPoss,
            expectedDirection: 'higher_A',
            passed: hPoss > aPoss + 2,
          },
          {
            label: 'Completed passes / match',
            unit: '',
            valueA: hPass,
            valueB: aPass,
            delta: hPass - aPass,
            expectedDirection: 'higher_A',
            passed: hPass > aPass,
          },
          {
            label: 'Average pass length',
            unit: 'm',
            valueA: hLen,
            valueB: aLen,
            delta: hLen - aLen,
            expectedDirection: 'higher_B',
            passed: hLen < aLen,
          },
          {
            label: 'Pass completion',
            unit: '%',
            valueA: hAcc,
            valueB: aAcc,
            delta: hAcc - aAcc,
            expectedDirection: 'higher_A',
            passed: hAcc > aAcc,
          },
        ];
      },
    },
    {
      id: 'attacking_vs_cautious',
      title: 'Attacking vs Very Cautious',
      description: 'Confirms Attacking mentality raises offensive xG output and territorial share.',
      sideALabel: 'Attacking',
      sideBLabel: 'Very Cautious',
      homeSquad: mirrorA,
      awaySquad: mirrorB,
      homeTactic: attacking,
      awayTactic: cautious,
      homeAdvantage: false,
      pitchCondition: 'lush',
      evaluate: (agg) => {
        const n = Math.max(1, agg.matches);
        const hXG = agg.homeXGSum / n;
        const aXG = agg.awayXGSum / n;
        const hTurn = agg.homeOppThirdTurnoversSum / n;
        const aTurn = agg.awayOppThirdTurnoversSum / n;
        return [
          {
            label: 'Expected goals (xG) / match',
            unit: '',
            valueA: hXG,
            valueB: aXG,
            delta: hXG - aXG,
            expectedDirection: 'higher_A',
            passed: hXG > aXG,
          },
          {
            label: 'High-press turnovers forced / match',
            unit: '',
            valueA: hTurn,
            valueB: aTurn,
            delta: hTurn - aTurn,
            expectedDirection: 'higher_A',
            passed: hTurn > aTurn,
          },
        ];
      },
    },
    {
      id: 'role_swap_f9_vs_poacher',
      title: 'Role Swap: F9 + IF vs Poacher + W',
      description: 'Validates numeric role vectors measurably move striker depth and winger width centroids.',
      sideALabel: 'F9 + IF',
      sideBLabel: 'Poacher + W',
      homeSquad: mirrorA,
      awaySquad: mirrorB,
      homeTactic: roleA,
      awayTactic: roleB,
      homeAdvantage: false,
      pitchCondition: 'lush',
      evaluate: (agg) => {
        const n = Math.max(1, agg.matches);
        const hStX = agg.homeStrikerTouchXSum / n;
        const aStX = agg.awayStrikerTouchXSum / n;
        const hWide = agg.homeWideTouchYDistSum / n;
        const aWide = agg.awayWideTouchYDistSum / n;
        return [
          {
            label: 'Striker avg touch X (higher = closer to goal)',
            unit: 'm',
            valueA: hStX,
            valueB: aStX,
            delta: hStX - aStX,
            expectedDirection: 'higher_B',
            passed: aStX > hStX + 2,
          },
          {
            label: 'Wide attacker dist. from center',
            unit: 'm',
            valueA: hWide,
            valueB: aWide,
            delta: hWide - aWide,
            expectedDirection: 'higher_B',
            passed: aWide > hWide + 1.5,
          },
        ];
      },
    },
    {
      id: 'skill_gap_plus_15',
      title: 'Skill Rating Sanity (+15 Overall)',
      description: 'Confirms a +15 attribute gap wins decisively (> 68%) without unnatural 100% sweeps.',
      sideALabel: 'Elite (+15)',
      sideBLabel: 'Baseline (0)',
      homeSquad: eliteSquad,
      awaySquad: avgSquad,
      homeTactic: eliteTactic,
      awayTactic: avgTactic,
      homeAdvantage: false,
      pitchCondition: 'lush',
      evaluate: (agg) => {
        const n = Math.max(1, agg.matches);
        const winPctA = (agg.homeWins / n) * 100;
        const winPctB = (agg.awayWins / n) * 100;
        const xgA = agg.homeXGSum / n;
        const xgB = agg.awayXGSum / n;
        return [
          {
            label: 'Win rate',
            unit: '%',
            valueA: winPctA,
            valueB: winPctB,
            delta: winPctA - winPctB,
            expectedDirection: 'higher_A',
            passed: winPctA >= 68 && winPctA < 99.5,
          },
          {
            label: 'xG per match',
            unit: '',
            valueA: xgA,
            valueB: xgB,
            delta: xgA - xgB,
            expectedDirection: 'higher_A',
            passed: xgA > xgB + 0.5,
          },
        ];
      },
    },
  ];
}
