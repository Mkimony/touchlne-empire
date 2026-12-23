import {
  Duty,
  FormationId,
  FormationSlot,
  Mentality,
  RoleId,
  RoleProfile,
  Squad,
  TeamTactic,
} from './types.ts';

export const FORMATIONS: Record<FormationId, FormationSlot[]> = {
  '4-3-3': [
    { xFrac: 0.04, yFrac: 0.50, group: 'GK', defaultRole: 'SK', defaultDuty: 'defend', label: 'GK' },
    { xFrac: 0.21, yFrac: 0.14, group: 'DEF', defaultRole: 'FB', defaultDuty: 'support', label: 'LB' },
    { xFrac: 0.17, yFrac: 0.37, group: 'DEF', defaultRole: 'BPD', defaultDuty: 'defend', label: 'LCB' },
    { xFrac: 0.17, yFrac: 0.63, group: 'DEF', defaultRole: 'CD', defaultDuty: 'defend', label: 'RCB' },
    { xFrac: 0.21, yFrac: 0.86, group: 'DEF', defaultRole: 'WB', defaultDuty: 'support', label: 'RB' },
    { xFrac: 0.36, yFrac: 0.50, group: 'MID', defaultRole: 'DLP', defaultDuty: 'defend', label: 'DM' },
    { xFrac: 0.51, yFrac: 0.32, group: 'MID', defaultRole: 'BBM', defaultDuty: 'support', label: 'LCM' },
    { xFrac: 0.52, yFrac: 0.68, group: 'MID', defaultRole: 'MEZ', defaultDuty: 'attack', label: 'RCM' },
    { xFrac: 0.72, yFrac: 0.18, group: 'FWD', defaultRole: 'IW', defaultDuty: 'attack', label: 'LW' },
    { xFrac: 0.72, yFrac: 0.82, group: 'FWD', defaultRole: 'W', defaultDuty: 'attack', label: 'RW' },
    { xFrac: 0.81, yFrac: 0.50, group: 'FWD', defaultRole: 'P', defaultDuty: 'attack', label: 'ST' },
  ],
  '4-2-3-1': [
    { xFrac: 0.04, yFrac: 0.50, group: 'GK', defaultRole: 'GK', defaultDuty: 'defend', label: 'GK' },
    { xFrac: 0.21, yFrac: 0.14, group: 'DEF', defaultRole: 'FB', defaultDuty: 'support', label: 'LB' },
    { xFrac: 0.17, yFrac: 0.37, group: 'DEF', defaultRole: 'CD', defaultDuty: 'defend', label: 'LCB' },
    { xFrac: 0.17, yFrac: 0.63, group: 'DEF', defaultRole: 'BPD', defaultDuty: 'defend', label: 'RCB' },
    { xFrac: 0.21, yFrac: 0.86, group: 'DEF', defaultRole: 'FB', defaultDuty: 'support', label: 'RB' },
    { xFrac: 0.37, yFrac: 0.36, group: 'MID', defaultRole: 'DM', defaultDuty: 'defend', label: 'LDM' },
    { xFrac: 0.38, yFrac: 0.64, group: 'MID', defaultRole: 'DLP', defaultDuty: 'support', label: 'RDM' },
    { xFrac: 0.63, yFrac: 0.18, group: 'MID', defaultRole: 'IF', defaultDuty: 'attack', label: 'LAM' },
    { xFrac: 0.64, yFrac: 0.50, group: 'MID', defaultRole: 'AM', defaultDuty: 'attack', label: 'CAM' },
    { xFrac: 0.63, yFrac: 0.82, group: 'MID', defaultRole: 'W', defaultDuty: 'support', label: 'RAM' },
    { xFrac: 0.81, yFrac: 0.50, group: 'FWD', defaultRole: 'TF', defaultDuty: 'support', label: 'ST' },
  ],
  '4-4-2': [
    { xFrac: 0.04, yFrac: 0.50, group: 'GK', defaultRole: 'GK', defaultDuty: 'defend', label: 'GK' },
    { xFrac: 0.20, yFrac: 0.14, group: 'DEF', defaultRole: 'FB', defaultDuty: 'defend', label: 'LB' },
    { xFrac: 0.17, yFrac: 0.37, group: 'DEF', defaultRole: 'CD', defaultDuty: 'defend', label: 'LCB' },
    { xFrac: 0.17, yFrac: 0.63, group: 'DEF', defaultRole: 'CD', defaultDuty: 'defend', label: 'RCB' },
    { xFrac: 0.20, yFrac: 0.86, group: 'DEF', defaultRole: 'FB', defaultDuty: 'defend', label: 'RB' },
    { xFrac: 0.47, yFrac: 0.15, group: 'MID', defaultRole: 'W', defaultDuty: 'support', label: 'LM' },
    { xFrac: 0.45, yFrac: 0.38, group: 'MID', defaultRole: 'CM', defaultDuty: 'defend', label: 'LCM' },
    { xFrac: 0.45, yFrac: 0.62, group: 'MID', defaultRole: 'BBM', defaultDuty: 'support', label: 'RCM' },
    { xFrac: 0.47, yFrac: 0.85, group: 'MID', defaultRole: 'W', defaultDuty: 'support', label: 'RM' },
    { xFrac: 0.77, yFrac: 0.37, group: 'FWD', defaultRole: 'TF', defaultDuty: 'support', label: 'LS' },
    { xFrac: 0.79, yFrac: 0.63, group: 'FWD', defaultRole: 'P', defaultDuty: 'attack', label: 'RS' },
  ],
  '3-5-2': [
    { xFrac: 0.04, yFrac: 0.50, group: 'GK', defaultRole: 'SK', defaultDuty: 'defend', label: 'GK' },
    { xFrac: 0.17, yFrac: 0.26, group: 'DEF', defaultRole: 'CD', defaultDuty: 'defend', label: 'LCB' },
    { xFrac: 0.15, yFrac: 0.50, group: 'DEF', defaultRole: 'COVER', defaultDuty: 'defend', label: 'CB' },
    { xFrac: 0.17, yFrac: 0.74, group: 'DEF', defaultRole: 'BPD', defaultDuty: 'defend', label: 'RCB' },
    { xFrac: 0.44, yFrac: 0.10, group: 'DEF', defaultRole: 'WB', defaultDuty: 'attack', label: 'LWB' },
    { xFrac: 0.38, yFrac: 0.50, group: 'MID', defaultRole: 'DLP', defaultDuty: 'defend', label: 'DM' },
    { xFrac: 0.50, yFrac: 0.31, group: 'MID', defaultRole: 'BBM', defaultDuty: 'support', label: 'LCM' },
    { xFrac: 0.50, yFrac: 0.69, group: 'MID', defaultRole: 'MEZ', defaultDuty: 'attack', label: 'RCM' },
    { xFrac: 0.44, yFrac: 0.90, group: 'DEF', defaultRole: 'WB', defaultDuty: 'attack', label: 'RWB' },
    { xFrac: 0.77, yFrac: 0.38, group: 'FWD', defaultRole: 'F9', defaultDuty: 'support', label: 'LS' },
    { xFrac: 0.80, yFrac: 0.62, group: 'FWD', defaultRole: 'P', defaultDuty: 'attack', label: 'RS' },
  ],
  '5-3-2': [
    { xFrac: 0.04, yFrac: 0.50, group: 'GK', defaultRole: 'GK', defaultDuty: 'defend', label: 'GK' },
    { xFrac: 0.21, yFrac: 0.11, group: 'DEF', defaultRole: 'WB', defaultDuty: 'support', label: 'LWB' },
    { xFrac: 0.16, yFrac: 0.29, group: 'DEF', defaultRole: 'CD', defaultDuty: 'defend', label: 'LCB' },
    { xFrac: 0.14, yFrac: 0.50, group: 'DEF', defaultRole: 'COVER', defaultDuty: 'defend', label: 'CB' },
    { xFrac: 0.16, yFrac: 0.71, group: 'DEF', defaultRole: 'STOPPER', defaultDuty: 'defend', label: 'RCB' },
    { xFrac: 0.21, yFrac: 0.89, group: 'DEF', defaultRole: 'WB', defaultDuty: 'support', label: 'RWB' },
    { xFrac: 0.42, yFrac: 0.30, group: 'MID', defaultRole: 'CM', defaultDuty: 'defend', label: 'LCM' },
    { xFrac: 0.40, yFrac: 0.50, group: 'MID', defaultRole: 'DM', defaultDuty: 'defend', label: 'CM' },
    { xFrac: 0.42, yFrac: 0.70, group: 'MID', defaultRole: 'BBM', defaultDuty: 'support', label: 'RCM' },
    { xFrac: 0.76, yFrac: 0.38, group: 'FWD', defaultRole: 'TF', defaultDuty: 'support', label: 'LS' },
    { xFrac: 0.79, yFrac: 0.62, group: 'FWD', defaultRole: 'P', defaultDuty: 'attack', label: 'RS' },
  ],
};

export const ROLES: Record<RoleId, RoleProfile> = {
  GK: {
    id: 'GK', label: 'Goalkeeper', shortLabel: 'GK', allowedGroups: ['GK'],
    roamRadius: 2, verticalOffset: -2, widthOffset: 0, pressMultiplier: 0.3,
    passRisk: 0.65, throughBallBias: 0.2, longBallBias: 1.25, crossBias: 0,
    dribbleBias: 0.1, shootBias: 0, boxRunBias: 0, aerialTargetBonus: 0,
  },
  SK: {
    id: 'SK', label: 'Sweeper Keeper', shortLabel: 'SK', allowedGroups: ['GK'],
    roamRadius: 6, verticalOffset: 3.5, widthOffset: 0, pressMultiplier: 0.5,
    passRisk: 1.05, throughBallBias: 0.6, longBallBias: 0.9, crossBias: 0,
    dribbleBias: 0.25, shootBias: 0, boxRunBias: 0, aerialTargetBonus: 0,
  },
  CD: {
    id: 'CD', label: 'Central Defender', shortLabel: 'CD', allowedGroups: ['DEF'],
    roamRadius: 4, verticalOffset: -1.5, widthOffset: 0, pressMultiplier: 0.85,
    passRisk: 0.6, throughBallBias: 0.3, longBallBias: 1.15, crossBias: 0.1,
    dribbleBias: 0.35, shootBias: 0.15, boxRunBias: 0.05, aerialTargetBonus: 1.2,
  },
  BPD: {
    id: 'BPD', label: 'Ball-Playing Defender', shortLabel: 'BPD', allowedGroups: ['DEF'],
    roamRadius: 6, verticalOffset: 1, widthOffset: 0, pressMultiplier: 0.9,
    passRisk: 1.3, throughBallBias: 1.35, longBallBias: 1.25, crossBias: 0.1,
    dribbleBias: 0.75, shootBias: 0.2, boxRunBias: 0.1, aerialTargetBonus: 1.1,
  },
  STOPPER: {
    id: 'STOPPER', label: 'Stopper', shortLabel: 'STP', allowedGroups: ['DEF'],
    roamRadius: 7, verticalOffset: 3.5, widthOffset: 0, pressMultiplier: 1.35,
    passRisk: 0.65, throughBallBias: 0.3, longBallBias: 1.2, crossBias: 0.05,
    dribbleBias: 0.35, shootBias: 0.15, boxRunBias: 0.05, aerialTargetBonus: 1.25,
  },
  COVER: {
    id: 'COVER', label: 'Cover Defender', shortLabel: 'COV', allowedGroups: ['DEF'],
    roamRadius: 5, verticalOffset: -4.5, widthOffset: 0, pressMultiplier: 0.65,
    passRisk: 0.75, throughBallBias: 0.45, longBallBias: 1.0, crossBias: 0.05,
    dribbleBias: 0.4, shootBias: 0.1, boxRunBias: 0.0, aerialTargetBonus: 1.1,
  },
  FB: {
    id: 'FB', label: 'Full-Back', shortLabel: 'FB', allowedGroups: ['DEF'],
    roamRadius: 6, verticalOffset: 1, widthOffset: 2.5, pressMultiplier: 0.95,
    passRisk: 0.9, throughBallBias: 0.75, longBallBias: 0.85, crossBias: 1.15,
    dribbleBias: 0.85, shootBias: 0.35, boxRunBias: 0.25, aerialTargetBonus: 0.8,
  },
  WB: {
    id: 'WB', label: 'Wing-Back', shortLabel: 'WB', allowedGroups: ['DEF', 'MID'],
    roamRadius: 9, verticalOffset: 6.5, widthOffset: 5.5, pressMultiplier: 1.15,
    passRisk: 1.05, throughBallBias: 0.95, longBallBias: 0.85, crossBias: 1.55,
    dribbleBias: 1.2, shootBias: 0.5, boxRunBias: 0.55, aerialTargetBonus: 0.75,
  },
  DM: {
    id: 'DM', label: 'Holding DM', shortLabel: 'DM', allowedGroups: ['MID'],
    roamRadius: 6, verticalOffset: -3.5, widthOffset: 0, pressMultiplier: 1.05,
    passRisk: 0.85, throughBallBias: 0.8, longBallBias: 1.05, crossBias: 0.2,
    dribbleBias: 0.6, shootBias: 0.45, boxRunBias: 0.15, aerialTargetBonus: 0.95,
  },
  DLP: {
    id: 'DLP', label: 'Deep Playmaker', shortLabel: 'DLP', allowedGroups: ['MID'],
    roamRadius: 7, verticalOffset: -2.0, widthOffset: 0, pressMultiplier: 0.85,
    passRisk: 1.45, throughBallBias: 1.65, longBallBias: 1.45, crossBias: 0.25,
    dribbleBias: 0.7, shootBias: 0.55, boxRunBias: 0.2, aerialTargetBonus: 0.8,
  },
  CM: {
    id: 'CM', label: 'Central Midfielder', shortLabel: 'CM', allowedGroups: ['MID'],
    roamRadius: 7, verticalOffset: 0, widthOffset: 0, pressMultiplier: 1.0,
    passRisk: 1.0, throughBallBias: 1.0, longBallBias: 0.95, crossBias: 0.4,
    dribbleBias: 0.85, shootBias: 0.75, boxRunBias: 0.55, aerialTargetBonus: 0.9,
  },
  BBM: {
    id: 'BBM', label: 'Box-to-Box', shortLabel: 'BBM', allowedGroups: ['MID'],
    roamRadius: 10, verticalOffset: 3.5, widthOffset: 0.5, pressMultiplier: 1.25,
    passRisk: 1.0, throughBallBias: 1.0, longBallBias: 0.85, crossBias: 0.55,
    dribbleBias: 1.15, shootBias: 1.0, boxRunBias: 1.15, aerialTargetBonus: 0.95,
  },
  MEZ: {
    id: 'MEZ', label: 'Mezzala', shortLabel: 'MEZ', allowedGroups: ['MID'],
    roamRadius: 10, verticalOffset: 5.5, widthOffset: 4.5, pressMultiplier: 1.1,
    passRisk: 1.2, throughBallBias: 1.35, longBallBias: 0.75, crossBias: 1.0,
    dribbleBias: 1.3, shootBias: 1.15, boxRunBias: 1.25, aerialTargetBonus: 0.75,
  },
  AM: {
    id: 'AM', label: 'Attacking Mid', shortLabel: 'AM', allowedGroups: ['MID', 'FWD'],
    roamRadius: 9, verticalOffset: 6, widthOffset: 0, pressMultiplier: 1.05,
    passRisk: 1.35, throughBallBias: 1.6, longBallBias: 0.65, crossBias: 0.65,
    dribbleBias: 1.25, shootBias: 1.25, boxRunBias: 1.2, aerialTargetBonus: 0.8,
  },
  W: {
    id: 'W', label: 'Touchline Winger', shortLabel: 'W', allowedGroups: ['MID', 'FWD'],
    roamRadius: 8, verticalOffset: 4.5, widthOffset: 9.0, pressMultiplier: 1.0,
    passRisk: 0.95, throughBallBias: 0.85, longBallBias: 0.6, crossBias: 1.95,
    dribbleBias: 1.35, shootBias: 0.72, boxRunBias: 0.65, aerialTargetBonus: 0.75,
  },
  IW: {
    id: 'IW', label: 'Inverted Winger', shortLabel: 'IW', allowedGroups: ['MID', 'FWD'],
    roamRadius: 9, verticalOffset: 4.0, widthOffset: -2.0, pressMultiplier: 1.05,
    passRisk: 1.15, throughBallBias: 1.3, longBallBias: 0.6, crossBias: 1.05,
    dribbleBias: 1.35, shootBias: 1.22, boxRunBias: 1.1, aerialTargetBonus: 0.75,
  },
  IF: {
    id: 'IF', label: 'Inside Forward', shortLabel: 'IF', allowedGroups: ['MID', 'FWD'],
    roamRadius: 10, verticalOffset: 7.5, widthOffset: -7.5, pressMultiplier: 1.05,
    passRisk: 1.0, throughBallBias: 1.15, longBallBias: 0.5, crossBias: 0.55,
    dribbleBias: 1.35, shootBias: 1.55, boxRunBias: 1.6, aerialTargetBonus: 0.9,
  },
  TF: {
    id: 'TF', label: 'Target Forward', shortLabel: 'TF', allowedGroups: ['FWD'],
    roamRadius: 6, verticalOffset: 2.0, widthOffset: 0, pressMultiplier: 0.85,
    passRisk: 0.85, throughBallBias: 0.75, longBallBias: 0.45, crossBias: 0.25,
    dribbleBias: 0.75, shootBias: 1.25, boxRunBias: 1.3, aerialTargetBonus: 1.9,
  },
  P: {
    id: 'P', label: 'Poacher', shortLabel: 'P', allowedGroups: ['FWD'],
    roamRadius: 5, verticalOffset: 11.5, widthOffset: 0, pressMultiplier: 0.8,
    passRisk: 0.7, throughBallBias: 0.6, longBallBias: 0.35, crossBias: 0.15,
    dribbleBias: 0.85, shootBias: 1.45, boxRunBias: 1.9, aerialTargetBonus: 1.2,
  },
  F9: {
    id: 'F9', label: 'False Nine', shortLabel: 'F9', allowedGroups: ['FWD', 'MID'],
    roamRadius: 10, verticalOffset: -19.0, widthOffset: 0, pressMultiplier: 1.0,
    passRisk: 1.45, throughBallBias: 1.75, longBallBias: 0.6, crossBias: 0.3,
    dribbleBias: 1.35, shootBias: 0.9, boxRunBias: 0.25, aerialTargetBonus: 0.65,
  },
};

export const DUTY_MODIFIERS: Record<Duty, { vertical: number; risk: number; press: number; boxRun: number; shoot: number }> = {
  defend:  { vertical: -4.0, risk: 0.82, press: 0.9,  boxRun: 0.65, shoot: 0.82 },
  support: { vertical:  0.0, risk: 1.00, press: 1.0,  boxRun: 1.00, shoot: 1.00 },
  attack:  { vertical:  4.8, risk: 1.18, press: 1.12, boxRun: 1.35, shoot: 1.22 },
};

export const MENTALITY_MODIFIERS: Record<
  Mentality,
  { lineShift: number; risk: number; shoot: number; press: number; tempoShift: number; boxCommit: number }
> = {
  very_cautious: { lineShift: -10, risk: 0.70, shoot: 0.72, press: -18, tempoShift: -15, boxCommit: 0.65 },
  cautious:      { lineShift: -5,  risk: 0.85, shoot: 0.85, press: -8,  tempoShift: -6,  boxCommit: 0.82 },
  balanced:      { lineShift: 0,   risk: 1.00, shoot: 1.00, press: 0,   tempoShift: 0,   boxCommit: 1.00 },
  positive:      { lineShift: 5,   risk: 1.15, shoot: 1.16, press: 10,  tempoShift: 8,   boxCommit: 1.20 },
  attacking:     { lineShift: 10,  risk: 1.32, shoot: 1.34, press: 18,  tempoShift: 16,  boxCommit: 1.42 },
};

export function createDefaultTactic(
  formation: FormationId,
  squad: Squad,
  overrides?: Partial<Omit<TeamTactic, 'formation' | 'assignments'>>
): TeamTactic {
  const slots = FORMATIONS[formation];
  return {
    formation,
    mentality: overrides?.mentality ?? 'balanced',
    defensiveLine: overrides?.defensiveLine ?? 50,
    pressing: overrides?.pressing ?? 50,
    width: overrides?.width ?? 50,
    passingDirectness: overrides?.passingDirectness ?? 50,
    tempo: overrides?.tempo ?? 50,
    cornerRoutine: overrides?.cornerRoutine ?? 'in_swing',
    assignments: slots.map((slot, i) => ({
      slotIndex: i,
      playerId: squad.players[i]?.id ?? squad.players[0].id,
      role: slot.defaultRole,
      duty: slot.defaultDuty,
    })),
  };
}

export function cloneTactic(tactic: TeamTactic): TeamTactic {
  return {
    ...tactic,
    assignments: tactic.assignments.map((a) => ({ ...a })),
  };
}

export function getAllowedRolesForSlot(slot: FormationSlot): RoleId[] {
  if (slot.group === 'GK') return ['GK', 'SK'];
  if (slot.group === 'DEF') return ['CD', 'BPD', 'STOPPER', 'COVER', 'FB', 'WB'];
  if (slot.group === 'MID') return ['DM', 'DLP', 'CM', 'BBM', 'MEZ', 'AM', 'W', 'IW', 'IF'];
  return ['P', 'TF', 'F9', 'IF', 'IW', 'W'];
}

export const TACTICAL_PRESETS: Record<
  string,
  {
    label: string;
    description: string;
    formation: FormationId;
    mentality: Mentality;
    defensiveLine: number;
    pressing: number;
    width: number;
    passingDirectness: number;
    tempo: number;
  }
> = {
  balanced: {
    label: 'Balanced 4-3-3',
    description: 'Neutral calibration baseline',
    formation: '4-3-3',
    mentality: 'balanced',
    defensiveLine: 50,
    pressing: 50,
    width: 50,
    passingDirectness: 50,
    tempo: 50,
  },
  high_press: {
    label: 'High Press',
    description: 'Aggressive line, intense pressing, fast counters',
    formation: '4-3-3',
    mentality: 'positive',
    defensiveLine: 82,
    pressing: 88,
    width: 58,
    passingDirectness: 48,
    tempo: 78,
  },
  low_block: {
    label: 'Low Block Counter',
    description: 'Deep compact 5-3-2, sit off and hit long',
    formation: '5-3-2',
    mentality: 'cautious',
    defensiveLine: 20,
    pressing: 22,
    width: 34,
    passingDirectness: 76,
    tempo: 62,
  },
  possession: {
    label: 'Short Possession',
    description: 'Slow tempo, short passing, wide triangles',
    formation: '4-2-3-1',
    mentality: 'positive',
    defensiveLine: 62,
    pressing: 58,
    width: 72,
    passingDirectness: 18,
    tempo: 26,
  },
  direct: {
    label: 'Direct Vertical',
    description: 'High tempo long balls to twin strikers',
    formation: '4-4-2',
    mentality: 'balanced',
    defensiveLine: 44,
    pressing: 46,
    width: 54,
    passingDirectness: 88,
    tempo: 84,
  },
};
