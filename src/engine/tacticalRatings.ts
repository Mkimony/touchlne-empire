import type {
  Duty,
  FormationId,
  FormationSlot,
  PlayerAttributes,
  PositionGroup,
  RoleId,
  TeamTactic,
} from './types.ts';
import type { ManagedPlayer } from '../game/types.ts';
import { ROLES } from './roles.ts';

export interface RatingFactor {
  id: 'position' | 'chemistry' | 'tactic' | 'familiarity' | 'condition';
  label: string;
  shortLabel: string;
  delta: number;
  reason: string;
}

export interface PlayerTacticalRating {
  baseOvr: number;
  effectiveOvr: number;
  delta: number;
  factors: RatingFactor[];
  summary: string;
  chemistryPct: number;
  familiarityPct: number;
}

export interface TeamTacticalSummary {
  avgBaseOvr: number;
  avgEffectiveOvr: number;
  avgDelta: number;
  teamChemistryPct: number;
  teamFamiliarityPct: number;
  byPlayerId: Record<string, PlayerTacticalRating>;
}

const ROLE_FAMILIES: Record<RoleId, string> = {
  GK: 'GK',
  SK: 'GK',
  CD: 'CB',
  BPD: 'CB',
  STOPPER: 'CB',
  COVER: 'CB',
  FB: 'FB',
  WB: 'FB',
  DM: 'CM',
  DLP: 'CM',
  CM: 'CM',
  BBM: 'CM',
  MEZ: 'CM',
  AM: 'AM',
  W: 'W',
  IW: 'W',
  IF: 'W',
  TF: 'ST',
  P: 'ST',
  F9: 'ST',
};

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

function groupDistance(a: PositionGroup, b: PositionGroup): number {
  if (a === b) return 0;
  if (a === 'GK' || b === 'GK') return 9;
  const order: Record<PositionGroup, number> = { GK: -9, DEF: 0, MID: 1, FWD: 2 };
  return Math.abs(order[a] - order[b]);
}

function evalPositionFactor(
  playerGroup: PositionGroup,
  defaultRole: RoleId,
  slot: FormationSlot,
  assignedRole: RoleId
): RatingFactor {
  const dist = groupDistance(playerGroup, slot.group);
  if (dist >= 9) {
    return {
      id: 'position',
      label: 'Position',
      shortLabel: 'POS',
      delta: -12,
      reason:
        slot.group === 'GK'
          ? 'Outfield player forced into goal'
          : 'Goalkeeper playing outfield',
    };
  }
  if (dist === 2) {
    return {
      id: 'position',
      label: 'Position',
      shortLabel: 'POS',
      delta: -7,
      reason: `Out of position (${playerGroup} playing ${slot.label})`,
    };
  }
  if (dist === 1) {
    return {
      id: 'position',
      label: 'Position',
      shortLabel: 'POS',
      delta: -4,
      reason: `Unconvincing at ${slot.label} (natural ${playerGroup})`,
    };
  }

  // Same position group: reward exact role / role family match
  if (defaultRole === assignedRole) {
    return {
      id: 'position',
      label: 'Position',
      shortLabel: 'POS',
      delta: 2,
      reason: `Natural ${slot.label} (${ROLES[assignedRole].shortLabel})`,
    };
  }
  if (ROLE_FAMILIES[defaultRole] === ROLE_FAMILIES[assignedRole]) {
    return {
      id: 'position',
      label: 'Position',
      shortLabel: 'POS',
      delta: 1,
      reason: `Comfortable at ${slot.label} (${ROLES[assignedRole].shortLabel})`,
    };
  }
  return {
    id: 'position',
    label: 'Position',
    shortLabel: 'POS',
    delta: 0,
    reason: `Accomplished at ${slot.label} (prefers ${ROLES[defaultRole].shortLabel})`,
  };
}

function evalChemistryFactor(
  player: ManagedPlayer | undefined,
  starterIds: Set<string>,
  starterPlayers: ManagedPlayer[],
  clubHasPlayed: boolean
): { factor: RatingFactor; pct: number } {
  if (!player) {
    return {
      factor: { id: 'chemistry', label: 'Team Link', shortLabel: 'CHM', delta: 0, reason: 'Standard squad chemistry' },
      pct: 70,
    };
  }

  let sameNatCount = 0;
  let hasMentorOnPitch = false;
  for (const mate of starterPlayers) {
    if (mate.id === player.id) continue;
    if (mate.nationality && player.nationality && mate.nationality === player.nationality) {
      sameNatCount++;
    }
    if (player.mentorId && mate.id === player.mentorId) {
      hasMentorOnPitch = true;
    }
  }

  const apps = player.appearances ?? 0;
  const isYouthPromotee = player.youthApps !== undefined;
  let delta = 0;
  let reason = 'Settled with teammates';
  let pct = 68;

  if (clubHasPlayed) {
    if (apps === 0 && sameNatCount === 0 && !hasMentorOnPitch) {
      delta = -4;
      pct = 24;
      reason = isYouthPromotee
        ? 'Academy call-up knows nobody in XI'
        : 'New arrival knows nobody in XI';
    } else if (apps === 0 && (sameNatCount >= 1 || hasMentorOnPitch)) {
      delta = hasMentorOnPitch ? 0 : -1;
      pct = hasMentorOnPitch ? 58 : 48;
      reason = hasMentorOnPitch
        ? 'New to XI, guided by mentor'
        : `Settling in (${sameNatCount} compatriot${sameNatCount > 1 ? 's' : ''})`;
    } else if (apps <= 3 && sameNatCount === 0 && !hasMentorOnPitch) {
      delta = -2;
      pct = 42;
      reason = 'Still learning teammate habits';
    } else if (apps >= 7 && sameNatCount >= 1) {
      delta = 3;
      pct = 94;
      reason = `Strong chemistry (${apps} apps · ${sameNatCount} link${sameNatCount > 1 ? 's' : ''})`;
    } else if (apps >= 5) {
      delta = sameNatCount >= 2 ? 2 : 1;
      pct = sameNatCount >= 2 ? 86 : 78;
      reason = `Trusted starter (${apps} apps)`;
    } else {
      delta = sameNatCount >= 2 ? 1 : 0;
      pct = sameNatCount >= 2 ? 76 : 64;
      reason =
        sameNatCount >= 2
          ? `Good link-up (${sameNatCount} compatriots)`
          : 'Building understanding';
    }
  } else {
    // Pre-season Week 1: still reward compatriots, mentors, and penalize isolated newcomers/bench
    if (isYouthPromotee && sameNatCount === 0 && !hasMentorOnPitch) {
      delta = -4;
      pct = 28;
      reason = 'Youth promotee knows nobody in XI';
    } else if (hasMentorOnPitch) {
      delta = 2;
      pct = 82;
      reason = 'Linked up with senior mentor';
    } else if (sameNatCount >= 2) {
      delta = 2;
      pct = 84;
      reason = `Strong link-up (${sameNatCount} compatriots)`;
    } else if (sameNatCount === 1) {
      delta = 1;
      pct = 74;
      reason = `Knows ${player.nationality} teammate`;
    } else if (!starterIds.has(player.id) || !player.isStarter) {
      delta = -2;
      pct = 44;
      reason = 'Fringe player · few XI links';
    } else {
      delta = -1;
      pct = 52;
      reason = 'Limited links in starting XI';
    }
  }

  return {
    factor: {
      id: 'chemistry',
      label: 'Team Link',
      shortLabel: 'CHM',
      delta: clamp(delta, -5, 3),
      reason,
    },
    pct: clamp(pct, 10, 100),
  };
}

function evalManagerTacticFactor(
  attrs: PlayerAttributes,
  group: PositionGroup,
  duty: Duty,
  tactic: TeamTactic
): RatingFactor {
  let score = 0;
  const highlights: string[] = [];

  // Pressing demands
  if (tactic.pressing >= 65) {
    const pressStat = (attrs.workRate + attrs.stamina + attrs.aggression) / 3;
    const diff = (pressStat - 67) / 10;
    score += diff * 0.9;
    if (diff >= 0.7) highlights.push('suits high press');
    else if (diff <= -0.8) highlights.push('lacks pressing engine');
  }

  // Defensive line height
  if (group === 'DEF') {
    if (tactic.defensiveLine >= 68) {
      const paceLine = (attrs.pace + attrs.acceleration + attrs.anticipation) / 3;
      const diff = (paceLine - 67) / 10;
      score += diff * 0.9;
      if (diff >= 0.7) highlights.push('quick for high line');
      else if (diff <= -0.8) highlights.push('exposed in high line');
    } else if (tactic.defensiveLine <= 36) {
      const blockStat = (attrs.positioning + attrs.heading + attrs.tackling) / 3;
      const diff = (blockStat - 67) / 10;
      score += diff * 0.85;
      if (diff >= 0.7) highlights.push('thrives in low block');
      else if (diff <= -0.8) highlights.push('shaky in deep block');
    }
  }

  // Passing directness & build-up style
  if (tactic.passingDirectness <= 38 || tactic.buildUpStyle === 'short_gk') {
    const ballStat =
      group === 'GK'
        ? (attrs.kicking + attrs.passing + attrs.composure) / 3
        : (attrs.passing + attrs.composure + attrs.technique + attrs.vision) / 4;
    const diff = (ballStat - 67) / 10;
    score += diff * 0.85;
    if (diff >= 0.7) highlights.push('ideal for short build-up');
    else if (diff <= -0.8) highlights.push('struggles in short passing');
  } else if (tactic.passingDirectness >= 68 || tactic.buildUpStyle === 'long_direct') {
    const directStat =
      group === 'FWD'
        ? (attrs.strength + attrs.heading + attrs.pace) / 3
        : group === 'GK'
          ? (attrs.kicking + attrs.aerialReach) / 2
          : (attrs.passing + attrs.decisions + attrs.strength) / 3;
    const diff = (directStat - 66) / 10;
    score += diff * 0.85;
    if (diff >= 0.7) highlights.push('fits direct style');
    else if (diff <= -0.8) highlights.push('poor fit for direct ball');
  }

  // Fast tempo
  if (tactic.tempo >= 68) {
    const tempoStat = (attrs.decisions + attrs.acceleration + attrs.stamina) / 3;
    const diff = (tempoStat - 67) / 10;
    score += diff * 0.65;
    if (diff <= -0.9 && highlights.length === 0) highlights.push('slow for high tempo');
  }

  // Duty fit
  if (group !== 'GK') {
    if (duty === 'attack') {
      const att = (attrs.offTheBall + attrs.dribbling + attrs.finishing + attrs.crossing) / 4;
      score += (att - 63) / 14;
      if (att >= 74 && highlights.length === 0) highlights.push('excels attacking');
      else if (att <= 53 && highlights.length === 0) highlights.push('unsuited to ATT duty');
    } else if (duty === 'defend') {
      const def = (attrs.tackling + attrs.positioning + attrs.strength + attrs.anticipation) / 4;
      score += (def - 63) / 14;
      if (def >= 74 && highlights.length === 0) highlights.push('reliable on DEF duty');
      else if (def <= 53 && highlights.length === 0) highlights.push('weak on DEF duty');
    } else {
      const sup = (attrs.passing + attrs.vision + attrs.workRate + attrs.decisions) / 4;
      score += (sup - 65) / 16;
    }
  }

  const delta = clamp(Math.round(score), -4, 3);
  const reason =
    highlights.length > 0
      ? highlights[0].charAt(0).toUpperCase() + highlights[0].slice(1)
      : delta >= 1
        ? 'Good fit for manager tactic'
        : delta <= -1
          ? 'Clashes with manager instructions'
          : 'Neutral fit for tactic';

  return {
    id: 'tactic',
    label: 'Tactic Fit',
    shortLabel: 'TAC',
    delta,
    reason,
  };
}

export function computeTeamTacticFamiliarityPct(
  tactic: TeamTactic,
  defaultFormation?: FormationId,
  season = 1,
  currentWeek = 1,
  totalWeeks = 22
): number {
  const progress = clamp((season - 1) * 1.0 + (currentWeek - 1) / Math.max(1, totalWeeks), 0, 2);
  let fam = 68 + Math.min(28, progress * 24);

  // Formation familiarity drop if changed away from club's trained shape
  if (defaultFormation && tactic.formation !== defaultFormation) {
    fam -= 18;
  }

  // Custom dragged positions reduce familiarity slightly until embedded
  const customMoves = tactic.assignments.filter((a, i) => i > 0 && (a.xFrac !== undefined || a.yFrac !== undefined)).length;
  if (customMoves > 0) {
    fam -= Math.min(12, customMoves * 2.5);
  }

  // Extreme instruction shifts take time to learn
  let extremes = 0;
  if (tactic.mentality === 'very_cautious' || tactic.mentality === 'attacking') extremes += 1;
  if (tactic.pressing >= 80 || tactic.pressing <= 22) extremes += 1;
  if (tactic.defensiveLine >= 80 || tactic.defensiveLine <= 22) extremes += 1;
  if (tactic.tempo >= 80 || tactic.tempo <= 22) extremes += 1;
  if (tactic.manMarking) extremes += 1;
  if (tactic.inPossessionShape !== 'default') extremes += 1;
  fam -= extremes * 3.5;

  return Math.round(clamp(fam, 28, 98));
}

function evalFamiliarityFactor(
  teamFamiliarityPct: number,
  player: ManagedPlayer | undefined,
  clubHasPlayed: boolean
): { factor: RatingFactor; pct: number } {
  let pct = teamFamiliarityPct;
  if (player) {
    if (clubHasPlayed) {
      if (player.appearances === 0) pct -= 16;
      else if (player.appearances <= 2) pct -= 8;
      else if (player.appearances >= 6) pct += 6;
    } else if (player.youthApps !== undefined) {
      pct -= 14;
    } else if (!player.isStarter) {
      pct -= 7;
    }
  }
  pct = Math.round(clamp(pct, 20, 100));

  let delta = 0;
  let reason = `Fluid familiarity (${pct}%)`;
  if (pct >= 88) {
    delta = 2;
    reason = `Mastered system (${pct}%)`;
  } else if (pct >= 76) {
    delta = 1;
    reason = `Comfortable with tactic (${pct}%)`;
  } else if (pct >= 62) {
    delta = 0;
    reason = `Learning system (${pct}%)`;
  } else if (pct >= 48) {
    delta = -1;
    reason = `Unfamiliar tactic (${pct}%)`;
  } else if (pct >= 34) {
    delta = -2;
    reason = `Confused by tactic (${pct}%)`;
  } else {
    delta = -3;
    reason = `Lost in unfamiliar system (${pct}%)`;
  }

  return {
    factor: {
      id: 'familiarity',
      label: 'Familiarity',
      shortLabel: 'FAM',
      delta,
      reason,
    },
    pct,
  };
}

function evalConditionFactor(player: ManagedPlayer | undefined): RatingFactor {
  if (!player) {
    return { id: 'condition', label: 'Condition', shortLabel: 'CND', delta: 0, reason: 'Match ready' };
  }
  if (player.injuryWeeks > 0) {
    return {
      id: 'condition',
      label: 'Condition',
      shortLabel: 'CND',
      delta: -4,
      reason: `Carrying injury (${player.injuryWeeks}w)`,
    };
  }
  let delta = 0;
  const notes: string[] = [];
  if (player.fitness < 55) {
    delta -= 2;
    notes.push(`exhausted ${player.fitness}%`);
  } else if (player.fitness < 72) {
    delta -= 1;
    notes.push(`fatigued ${player.fitness}%`);
  } else if (player.fitness >= 92) {
    delta += 1;
    notes.push(`sharp ${player.fitness}%`);
  }

  if (player.morale < 30) {
    delta -= 2;
    notes.push('very low morale');
  } else if (player.morale < 48) {
    delta -= 1;
    notes.push('low morale');
  } else if (player.morale >= 82) {
    delta += 1;
    notes.push('high morale');
  }

  return {
    id: 'condition',
    label: 'Condition',
    shortLabel: 'CND',
    delta: clamp(delta, -4, 2),
    reason: notes.length > 0 ? notes.map((n) => n[0].toUpperCase() + n.slice(1)).join(' · ') : 'Match ready',
  };
}

export function evaluatePlayerTacticalRating(params: {
  baseOvr: number;
  attrs: PlayerAttributes;
  playerGroup: PositionGroup;
  defaultRole: RoleId;
  slot: FormationSlot;
  assignedRole: RoleId;
  duty: Duty;
  tactic: TeamTactic;
  managedPlayer?: ManagedPlayer;
  starterIds: Set<string>;
  starterPlayers: ManagedPlayer[];
  clubHasPlayed: boolean;
  teamFamiliarityPct: number;
}): PlayerTacticalRating {
  const pos = evalPositionFactor(params.playerGroup, params.defaultRole, params.slot, params.assignedRole);
  const chem = evalChemistryFactor(params.managedPlayer, params.starterIds, params.starterPlayers, params.clubHasPlayed);
  const tac = evalManagerTacticFactor(params.attrs, params.slot.group, params.duty, params.tactic);
  const fam = evalFamiliarityFactor(params.teamFamiliarityPct, params.managedPlayer, params.clubHasPlayed);
  const cnd = evalConditionFactor(params.managedPlayer);

  const factors: RatingFactor[] = [pos, chem.factor, tac, fam.factor, cnd];
  const rawDelta = factors.reduce((s, f) => s + f.delta, 0);
  const effectiveOvr = clamp(params.baseOvr + rawDelta, 25, 99);
  const delta = effectiveOvr - params.baseOvr;

  const summary = factors
    .map((f) => `${f.label}: ${f.delta >= 0 ? `+${f.delta}` : f.delta} (${f.reason})`)
    .join('\n');

  return {
    baseOvr: params.baseOvr,
    effectiveOvr,
    delta,
    factors,
    summary,
    chemistryPct: chem.pct,
    familiarityPct: fam.pct,
  };
}

export function computeTeamTacticalSummary(params: {
  tactic: TeamTactic;
  effectiveSlots: FormationSlot[];
  squadPlayers: Array<{ id: string; positionGroup: PositionGroup; defaultRole: RoleId; attrs: PlayerAttributes }>;
  allManagedPlayers?: ManagedPlayer[];
  playerRatings?: Record<string, number>;
  defaultFormation?: FormationId;
  season?: number;
  currentWeek?: number;
  totalWeeks?: number;
}): TeamTacticalSummary {
  const managedById = new Map<string, ManagedPlayer>();
  if (params.allManagedPlayers) {
    for (const p of params.allManagedPlayers) managedById.set(p.id, p);
  }

  const starterIds = new Set(params.tactic.assignments.map((a) => a.playerId));
  const starterManaged: ManagedPlayer[] = [];
  for (const a of params.tactic.assignments) {
    const mp = managedById.get(a.playerId);
    if (mp) starterManaged.push(mp);
  }

  const clubHasPlayed = (params.allManagedPlayers ?? []).some((p) => (p.appearances ?? 0) > 0);
  const teamFamiliarityPct = computeTeamTacticFamiliarityPct(
    params.tactic,
    params.defaultFormation,
    params.season,
    params.currentWeek,
    params.totalWeeks
  );

  const byPlayerId: Record<string, PlayerTacticalRating> = {};
  let baseSum = 0;
  let effSum = 0;
  let chemSum = 0;
  let famSum = 0;
  let count = 0;

  for (let i = 0; i < params.effectiveSlots.length; i++) {
    const a = params.tactic.assignments[i];
    if (!a) continue;
    const sp = params.squadPlayers.find((x) => x.id === a.playerId) ?? params.squadPlayers[i];
    if (!sp) continue;
    const mp = managedById.get(sp.id);
    const baseOvr = mp?.overall ?? params.playerRatings?.[sp.id] ?? 65;

    const evalRes = evaluatePlayerTacticalRating({
      baseOvr,
      attrs: sp.attrs,
      playerGroup: mp?.positionGroup ?? sp.positionGroup,
      defaultRole: mp?.defaultRole ?? sp.defaultRole,
      slot: params.effectiveSlots[i],
      assignedRole: a.role,
      duty: a.duty,
      tactic: params.tactic,
      managedPlayer: mp,
      starterIds,
      starterPlayers: starterManaged,
      clubHasPlayed,
      teamFamiliarityPct,
    });

    byPlayerId[sp.id] = evalRes;
    baseSum += evalRes.baseOvr;
    effSum += evalRes.effectiveOvr;
    chemSum += evalRes.chemistryPct;
    famSum += evalRes.familiarityPct;
    count++;
  }

  const avgBaseOvr = count > 0 ? Math.round((baseSum / count) * 10) / 10 : 0;
  const avgEffectiveOvr = count > 0 ? Math.round((effSum / count) * 10) / 10 : 0;
  return {
    avgBaseOvr,
    avgEffectiveOvr,
    avgDelta: Math.round((avgEffectiveOvr - avgBaseOvr) * 10) / 10,
    teamChemistryPct: count > 0 ? Math.round(chemSum / count) : 70,
    teamFamiliarityPct: count > 0 ? Math.round(famSum / count) : teamFamiliarityPct,
    byPlayerId,
  };
}
