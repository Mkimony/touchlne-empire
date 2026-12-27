import {
  AttackFocus,
  BuildUpStyle,
  Duty,
  FormationId,
  FormationSlot,
  InPossessionShape,
  LineBehavior,
  Mentality,
  PlayerAttributes,
  PositionGroup,
  PressingTrap,
  RoleId,
  RoleProfile,
  Squad,
  TeamTactic,
} from './types.ts';

export const FORMATION_LABELS: Record<FormationId, string> = {
  '4-3-3': '4-3-3',
  '4-2-3-1': '4-2-3-1',
  '4-4-2': '4-4-2',
  '4-4-2-diamond': '4-4-2 ◇',
  '4-1-4-1': '4-1-4-1',
  '3-5-2': '3-5-2',
  '3-4-2-1': '3-4-2-1',
  '3-4-3': '3-4-3',
  '5-3-2': '5-3-2',
  '4-2-4': '4-2-4',
};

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
  '4-4-2-diamond': [
    { xFrac: 0.04, yFrac: 0.50, group: 'GK', defaultRole: 'SK', defaultDuty: 'defend', label: 'GK' },
    { xFrac: 0.21, yFrac: 0.12, group: 'DEF', defaultRole: 'WB', defaultDuty: 'attack', label: 'LB' },
    { xFrac: 0.17, yFrac: 0.37, group: 'DEF', defaultRole: 'BPD', defaultDuty: 'defend', label: 'LCB' },
    { xFrac: 0.17, yFrac: 0.63, group: 'DEF', defaultRole: 'CD', defaultDuty: 'defend', label: 'RCB' },
    { xFrac: 0.21, yFrac: 0.88, group: 'DEF', defaultRole: 'WB', defaultDuty: 'attack', label: 'RB' },
    { xFrac: 0.35, yFrac: 0.50, group: 'MID', defaultRole: 'DM', defaultDuty: 'defend', label: 'DM' },
    { xFrac: 0.49, yFrac: 0.30, group: 'MID', defaultRole: 'BBM', defaultDuty: 'support', label: 'LCM' },
    { xFrac: 0.49, yFrac: 0.70, group: 'MID', defaultRole: 'MEZ', defaultDuty: 'support', label: 'RCM' },
    { xFrac: 0.63, yFrac: 0.50, group: 'MID', defaultRole: 'AM', defaultDuty: 'attack', label: 'CAM' },
    { xFrac: 0.78, yFrac: 0.37, group: 'FWD', defaultRole: 'F9', defaultDuty: 'support', label: 'LS' },
    { xFrac: 0.81, yFrac: 0.63, group: 'FWD', defaultRole: 'P', defaultDuty: 'attack', label: 'RS' },
  ],
  '4-1-4-1': [
    { xFrac: 0.04, yFrac: 0.50, group: 'GK', defaultRole: 'GK', defaultDuty: 'defend', label: 'GK' },
    { xFrac: 0.20, yFrac: 0.14, group: 'DEF', defaultRole: 'FB', defaultDuty: 'defend', label: 'LB' },
    { xFrac: 0.16, yFrac: 0.37, group: 'DEF', defaultRole: 'CD', defaultDuty: 'defend', label: 'LCB' },
    { xFrac: 0.16, yFrac: 0.63, group: 'DEF', defaultRole: 'CD', defaultDuty: 'defend', label: 'RCB' },
    { xFrac: 0.20, yFrac: 0.86, group: 'DEF', defaultRole: 'FB', defaultDuty: 'defend', label: 'RB' },
    { xFrac: 0.33, yFrac: 0.50, group: 'MID', defaultRole: 'DM', defaultDuty: 'defend', label: 'DM' },
    { xFrac: 0.50, yFrac: 0.14, group: 'MID', defaultRole: 'W', defaultDuty: 'support', label: 'LM' },
    { xFrac: 0.49, yFrac: 0.37, group: 'MID', defaultRole: 'CM', defaultDuty: 'support', label: 'LCM' },
    { xFrac: 0.49, yFrac: 0.63, group: 'MID', defaultRole: 'BBM', defaultDuty: 'support', label: 'RCM' },
    { xFrac: 0.50, yFrac: 0.86, group: 'MID', defaultRole: 'IW', defaultDuty: 'support', label: 'RM' },
    { xFrac: 0.78, yFrac: 0.50, group: 'FWD', defaultRole: 'TF', defaultDuty: 'attack', label: 'ST' },
  ],
  '3-4-2-1': [
    { xFrac: 0.04, yFrac: 0.50, group: 'GK', defaultRole: 'SK', defaultDuty: 'defend', label: 'GK' },
    { xFrac: 0.18, yFrac: 0.25, group: 'DEF', defaultRole: 'BPD', defaultDuty: 'defend', label: 'LCB' },
    { xFrac: 0.16, yFrac: 0.50, group: 'DEF', defaultRole: 'COVER', defaultDuty: 'defend', label: 'CB' },
    { xFrac: 0.18, yFrac: 0.75, group: 'DEF', defaultRole: 'STOPPER', defaultDuty: 'defend', label: 'RCB' },
    { xFrac: 0.43, yFrac: 0.10, group: 'DEF', defaultRole: 'WB', defaultDuty: 'attack', label: 'LWB' },
    { xFrac: 0.39, yFrac: 0.37, group: 'MID', defaultRole: 'DLP', defaultDuty: 'defend', label: 'LDM' },
    { xFrac: 0.39, yFrac: 0.63, group: 'MID', defaultRole: 'BBM', defaultDuty: 'support', label: 'RDM' },
    { xFrac: 0.43, yFrac: 0.90, group: 'DEF', defaultRole: 'WB', defaultDuty: 'attack', label: 'RWB' },
    { xFrac: 0.64, yFrac: 0.32, group: 'MID', defaultRole: 'AM', defaultDuty: 'attack', label: 'LAM' },
    { xFrac: 0.64, yFrac: 0.68, group: 'MID', defaultRole: 'IF', defaultDuty: 'attack', label: 'RAM' },
    { xFrac: 0.81, yFrac: 0.50, group: 'FWD', defaultRole: 'P', defaultDuty: 'attack', label: 'ST' },
  ],
  '3-4-3': [
    { xFrac: 0.04, yFrac: 0.50, group: 'GK', defaultRole: 'SK', defaultDuty: 'defend', label: 'GK' },
    { xFrac: 0.18, yFrac: 0.26, group: 'DEF', defaultRole: 'BPD', defaultDuty: 'defend', label: 'LCB' },
    { xFrac: 0.16, yFrac: 0.50, group: 'DEF', defaultRole: 'COVER', defaultDuty: 'defend', label: 'CB' },
    { xFrac: 0.18, yFrac: 0.74, group: 'DEF', defaultRole: 'CD', defaultDuty: 'defend', label: 'RCB' },
    { xFrac: 0.45, yFrac: 0.10, group: 'DEF', defaultRole: 'WB', defaultDuty: 'attack', label: 'LWB' },
    { xFrac: 0.42, yFrac: 0.38, group: 'MID', defaultRole: 'DLP', defaultDuty: 'defend', label: 'LCM' },
    { xFrac: 0.42, yFrac: 0.62, group: 'MID', defaultRole: 'BBM', defaultDuty: 'support', label: 'RCM' },
    { xFrac: 0.45, yFrac: 0.90, group: 'DEF', defaultRole: 'WB', defaultDuty: 'attack', label: 'RWB' },
    { xFrac: 0.73, yFrac: 0.18, group: 'FWD', defaultRole: 'W', defaultDuty: 'attack', label: 'LW' },
    { xFrac: 0.73, yFrac: 0.82, group: 'FWD', defaultRole: 'IF', defaultDuty: 'attack', label: 'RW' },
    { xFrac: 0.81, yFrac: 0.50, group: 'FWD', defaultRole: 'P', defaultDuty: 'attack', label: 'ST' },
  ],
  '4-2-4': [
    { xFrac: 0.04, yFrac: 0.50, group: 'GK', defaultRole: 'SK', defaultDuty: 'defend', label: 'GK' },
    { xFrac: 0.20, yFrac: 0.14, group: 'DEF', defaultRole: 'FB', defaultDuty: 'support', label: 'LB' },
    { xFrac: 0.17, yFrac: 0.37, group: 'DEF', defaultRole: 'BPD', defaultDuty: 'defend', label: 'LCB' },
    { xFrac: 0.17, yFrac: 0.63, group: 'DEF', defaultRole: 'CD', defaultDuty: 'defend', label: 'RCB' },
    { xFrac: 0.20, yFrac: 0.86, group: 'DEF', defaultRole: 'FB', defaultDuty: 'support', label: 'RB' },
    { xFrac: 0.40, yFrac: 0.36, group: 'MID', defaultRole: 'DM', defaultDuty: 'defend', label: 'LCM' },
    { xFrac: 0.40, yFrac: 0.64, group: 'MID', defaultRole: 'DLP', defaultDuty: 'support', label: 'RCM' },
    { xFrac: 0.71, yFrac: 0.14, group: 'FWD', defaultRole: 'W', defaultDuty: 'attack', label: 'LW' },
    { xFrac: 0.79, yFrac: 0.38, group: 'FWD', defaultRole: 'TF', defaultDuty: 'support', label: 'LS' },
    { xFrac: 0.79, yFrac: 0.62, group: 'FWD', defaultRole: 'P', defaultDuty: 'attack', label: 'RS' },
    { xFrac: 0.71, yFrac: 0.86, group: 'FWD', defaultRole: 'IF', defaultDuty: 'attack', label: 'RW' },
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
    inPossessionShape: overrides?.inPossessionShape ?? 'default',
    pressingTrap: overrides?.pressingTrap ?? 'balanced',
    attackFocus: overrides?.attackFocus ?? 'balanced',
    buildUpStyle: overrides?.buildUpStyle ?? 'mixed',
    lineBehavior: overrides?.lineBehavior ?? 'balanced',
    manMarking: overrides?.manMarking ?? true,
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

export interface PitchZoneDef {
  id: string;
  label: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  cx: number;
  cy: number;
  group: PositionGroup;
  roles: RoleId[];
  band: 'GK' | 'DEF' | 'DM' | 'MID' | 'AM' | 'FWD';
}

/**
 * FM / PES tactical pitch grid: 5 outfield horizontal bands × 5 vertical channels
 * (left flank, left half-space, center, right half-space, right flank) plus GK box.
 */
export const PITCH_ZONE_GRID: PitchZoneDef[] = [
  // GK
  { id: 'GK', label: 'GK', xMin: 0.00, xMax: 0.10, yMin: 0.25, yMax: 0.75, cx: 0.045, cy: 0.50, group: 'GK', roles: ['GK', 'SK'], band: 'GK' },

  // Defensive line (0.10 .. 0.29)
  { id: 'LB',  label: 'LB',  xMin: 0.10, xMax: 0.29, yMin: 0.00, yMax: 0.23, cx: 0.20, cy: 0.13, group: 'DEF', roles: ['FB', 'WB'], band: 'DEF' },
  { id: 'LCB', label: 'LCB', xMin: 0.10, xMax: 0.29, yMin: 0.23, yMax: 0.41, cx: 0.175, cy: 0.34, group: 'DEF', roles: ['CD', 'BPD', 'STOPPER', 'COVER'], band: 'DEF' },
  { id: 'CB',  label: 'CB',  xMin: 0.10, xMax: 0.29, yMin: 0.41, yMax: 0.59, cx: 0.165, cy: 0.50, group: 'DEF', roles: ['CD', 'BPD', 'STOPPER', 'COVER'], band: 'DEF' },
  { id: 'RCB', label: 'RCB', xMin: 0.10, xMax: 0.29, yMin: 0.59, yMax: 0.77, cx: 0.175, cy: 0.66, group: 'DEF', roles: ['CD', 'BPD', 'STOPPER', 'COVER'], band: 'DEF' },
  { id: 'RB',  label: 'RB',  xMin: 0.10, xMax: 0.29, yMin: 0.77, yMax: 1.00, cx: 0.20, cy: 0.87, group: 'DEF', roles: ['FB', 'WB'], band: 'DEF' },

  // Deep Midfield / Wing-Back line (0.29 .. 0.44)
  { id: 'LWB', label: 'LWB', xMin: 0.29, xMax: 0.44, yMin: 0.00, yMax: 0.23, cx: 0.37, cy: 0.11, group: 'DEF', roles: ['WB', 'FB'], band: 'DM' },
  { id: 'LDM', label: 'LDM', xMin: 0.29, xMax: 0.44, yMin: 0.23, yMax: 0.41, cx: 0.365, cy: 0.35, group: 'MID', roles: ['DM', 'DLP', 'CM', 'BBM'], band: 'DM' },
  { id: 'DM',  label: 'DM',  xMin: 0.29, xMax: 0.44, yMin: 0.41, yMax: 0.59, cx: 0.36, cy: 0.50, group: 'MID', roles: ['DM', 'DLP', 'CM'], band: 'DM' },
  { id: 'RDM', label: 'RDM', xMin: 0.29, xMax: 0.44, yMin: 0.59, yMax: 0.77, cx: 0.365, cy: 0.65, group: 'MID', roles: ['DM', 'DLP', 'CM', 'BBM'], band: 'DM' },
  { id: 'RWB', label: 'RWB', xMin: 0.29, xMax: 0.44, yMin: 0.77, yMax: 1.00, cx: 0.37, cy: 0.89, group: 'DEF', roles: ['WB', 'FB'], band: 'DM' },

  // Central / Wide Midfield (0.44 .. 0.59)
  { id: 'LM',  label: 'LM',  xMin: 0.44, xMax: 0.59, yMin: 0.00, yMax: 0.23, cx: 0.51, cy: 0.13, group: 'MID', roles: ['W', 'IW', 'IF', 'WB'], band: 'MID' },
  { id: 'LCM', label: 'LCM', xMin: 0.44, xMax: 0.59, yMin: 0.23, yMax: 0.41, cx: 0.51, cy: 0.33, group: 'MID', roles: ['CM', 'BBM', 'MEZ', 'DLP', 'DM'], band: 'MID' },
  { id: 'CM',  label: 'CM',  xMin: 0.44, xMax: 0.59, yMin: 0.41, yMax: 0.59, cx: 0.51, cy: 0.50, group: 'MID', roles: ['CM', 'BBM', 'DLP', 'DM', 'AM'], band: 'MID' },
  { id: 'RCM', label: 'RCM', xMin: 0.44, xMax: 0.59, yMin: 0.59, yMax: 0.77, cx: 0.51, cy: 0.67, group: 'MID', roles: ['CM', 'BBM', 'MEZ', 'DLP', 'DM'], band: 'MID' },
  { id: 'RM',  label: 'RM',  xMin: 0.44, xMax: 0.59, yMin: 0.77, yMax: 1.00, cx: 0.51, cy: 0.87, group: 'MID', roles: ['W', 'IW', 'IF', 'WB'], band: 'MID' },

  // Attacking Midfield / Wingers (0.59 .. 0.74)
  { id: 'LW',  label: 'LW',  xMin: 0.59, xMax: 0.74, yMin: 0.00, yMax: 0.25, cx: 0.68, cy: 0.15, group: 'FWD', roles: ['W', 'IW', 'IF'], band: 'AM' },
  { id: 'LAM', label: 'LAM', xMin: 0.59, xMax: 0.74, yMin: 0.25, yMax: 0.42, cx: 0.66, cy: 0.34, group: 'MID', roles: ['AM', 'IF', 'IW', 'MEZ', 'F9'], band: 'AM' },
  { id: 'CAM', label: 'CAM', xMin: 0.59, xMax: 0.74, yMin: 0.42, yMax: 0.58, cx: 0.66, cy: 0.50, group: 'MID', roles: ['AM', 'F9', 'MEZ', 'CM'], band: 'AM' },
  { id: 'RAM', label: 'RAM', xMin: 0.59, xMax: 0.74, yMin: 0.58, yMax: 0.75, cx: 0.66, cy: 0.66, group: 'MID', roles: ['AM', 'IF', 'IW', 'MEZ', 'F9'], band: 'AM' },
  { id: 'RW',  label: 'RW',  xMin: 0.59, xMax: 0.74, yMin: 0.75, yMax: 1.00, cx: 0.68, cy: 0.85, group: 'FWD', roles: ['W', 'IW', 'IF'], band: 'AM' },

  // Forward / Striker line (0.74 .. 1.00)
  { id: 'LWF', label: 'LW',  xMin: 0.74, xMax: 1.00, yMin: 0.00, yMax: 0.26, cx: 0.78, cy: 0.16, group: 'FWD', roles: ['W', 'IW', 'IF'], band: 'FWD' },
  { id: 'LS',  label: 'LS',  xMin: 0.74, xMax: 1.00, yMin: 0.26, yMax: 0.42, cx: 0.81, cy: 0.36, group: 'FWD', roles: ['P', 'TF', 'F9', 'IF'], band: 'FWD' },
  { id: 'ST',  label: 'ST',  xMin: 0.74, xMax: 1.00, yMin: 0.42, yMax: 0.58, cx: 0.82, cy: 0.50, group: 'FWD', roles: ['P', 'TF', 'F9'], band: 'FWD' },
  { id: 'RS',  label: 'RS',  xMin: 0.74, xMax: 1.00, yMin: 0.58, yMax: 0.74, cx: 0.81, cy: 0.64, group: 'FWD', roles: ['P', 'TF', 'F9', 'IF'], band: 'FWD' },
  { id: 'RWF', label: 'RW',  xMin: 0.74, xMax: 1.00, yMin: 0.74, yMax: 1.00, cx: 0.78, cy: 0.84, group: 'FWD', roles: ['W', 'IW', 'IF'], band: 'FWD' },
];

export function resolvePitchZone(xFrac: number, yFrac: number, isGK = false): PitchZoneDef {
  if (isGK) return PITCH_ZONE_GRID[0];
  const cx = Math.max(0.11, Math.min(0.93, xFrac));
  const cy = Math.max(0.03, Math.min(0.97, yFrac));
  for (const z of PITCH_ZONE_GRID) {
    if (z.band === 'GK') continue;
    if (cx >= z.xMin && cx < z.xMax && cy >= z.yMin && cy < z.yMax) {
      return z;
    }
  }
  return PITCH_ZONE_GRID.find((z) => z.id === 'ST') ?? PITCH_ZONE_GRID[0];
}

export function getEffectiveSlot(tactic: TeamTactic, slotIndex: number): FormationSlot {
  const baseSlots = FORMATIONS[tactic.formation];
  const base = baseSlots[slotIndex] ?? baseSlots[0];
  const a = tactic.assignments[slotIndex];
  if (!a || slotIndex === 0) return base;
  if (a.xFrac === undefined && a.yFrac === undefined) return base;
  const xFrac = Math.max(0.11, Math.min(0.90, a.xFrac ?? base.xFrac));
  const yFrac = Math.max(0.06, Math.min(0.94, a.yFrac ?? base.yFrac));
  const zone = resolvePitchZone(xFrac, yFrac, false);
  return {
    ...base,
    xFrac,
    yFrac,
    group: zone.group,
    defaultRole: zone.roles[0],
    label: a.positionLabel ?? zone.label,
  };
}

export function getEffectiveSlots(tactic: TeamTactic): FormationSlot[] {
  const baseSlots = FORMATIONS[tactic.formation];
  return baseSlots.map((_, i) => getEffectiveSlot(tactic, i));
}

export function getShapeSummary(slots: FormationSlot[]): string {
  let def = 0;
  let dm = 0;
  let mid = 0;
  let am = 0;
  let fwd = 0;
  for (let i = 1; i < slots.length; i++) {
    const z = resolvePitchZone(slots[i].xFrac, slots[i].yFrac, false);
    if (z.band === 'DEF') def += 1;
    else if (z.band === 'DM') dm += 1;
    else if (z.band === 'MID') mid += 1;
    else if (z.band === 'AM') am += 1;
    else fwd += 1;
  }
  const parts = [def, dm, mid, am, fwd].filter((n) => n > 0);
  return parts.join('-');
}

export function computeRoleFitScore(attrs: PlayerAttributes, roleId: RoleId): { score: number; stars: number } {
  let wSum = 0;
  let total = 0;
  const add = (val: number, w: number) => {
    total += val * w;
    wSum += w;
  };
  switch (roleId) {
    case 'GK':
    case 'SK':
      add(attrs.reflexes, 3); add(attrs.handling, 2.5); add(attrs.oneOnOnes, 2);
      add(attrs.aerialReach, 1.8); add(attrs.commandOfArea, 1.5);
      add(attrs.kicking, roleId === 'SK' ? 2.2 : 1.0);
      if (roleId === 'SK') add(attrs.passing, 1.4);
      break;
    case 'CD':
    case 'STOPPER':
    case 'COVER':
      add(attrs.tackling, 3); add(attrs.positioning, 2.5); add(attrs.heading, 2.2);
      add(attrs.strength, 2); add(attrs.anticipation, 1.6);
      add(roleId === 'COVER' ? attrs.pace : attrs.aggression, 1.8);
      break;
    case 'BPD':
      add(attrs.tackling, 2.5); add(attrs.passing, 2.4); add(attrs.vision, 1.8);
      add(attrs.positioning, 2); add(attrs.composure, 1.8); add(attrs.technique, 1.6);
      break;
    case 'FB':
    case 'WB':
      add(attrs.pace, 2.2); add(attrs.stamina, 2.2); add(attrs.tackling, 2);
      add(attrs.crossing, roleId === 'WB' ? 2.4 : 1.6); add(attrs.positioning, 1.6);
      add(attrs.dribbling, roleId === 'WB' ? 1.8 : 1.1);
      break;
    case 'DM':
      add(attrs.tackling, 2.6); add(attrs.positioning, 2.4); add(attrs.workRate, 2);
      add(attrs.anticipation, 2); add(attrs.passing, 1.8); add(attrs.stamina, 1.6);
      break;
    case 'DLP':
      add(attrs.passing, 3); add(attrs.vision, 2.8); add(attrs.technique, 2.2);
      add(attrs.decisions, 2); add(attrs.composure, 1.8);
      break;
    case 'CM':
    case 'BBM':
      add(attrs.passing, 2.2); add(attrs.stamina, roleId === 'BBM' ? 2.8 : 1.8);
      add(attrs.workRate, 2.2); add(attrs.decisions, 1.8); add(attrs.tackling, 1.6);
      add(attrs.offTheBall, roleId === 'BBM' ? 1.8 : 1.2);
      break;
    case 'MEZ':
      add(attrs.dribbling, 2.4); add(attrs.passing, 2.2); add(attrs.acceleration, 2);
      add(attrs.offTheBall, 2); add(attrs.longShots, 1.6); add(attrs.technique, 1.8);
      break;
    case 'AM':
      add(attrs.vision, 2.8); add(attrs.passing, 2.6); add(attrs.technique, 2.4);
      add(attrs.dribbling, 2.2); add(attrs.decisions, 1.8); add(attrs.offTheBall, 1.6);
      break;
    case 'W':
      add(attrs.pace, 2.8); add(attrs.acceleration, 2.5); add(attrs.crossing, 2.8);
      add(attrs.dribbling, 2.5); add(attrs.agility, 1.8);
      break;
    case 'IW':
    case 'IF':
      add(attrs.dribbling, 2.6); add(attrs.acceleration, 2.3);
      add(attrs.finishing, roleId === 'IF' ? 2.8 : 2.0);
      add(attrs.longShots, 1.8); add(attrs.offTheBall, 2.0); add(attrs.technique, 2.0);
      break;
    case 'TF':
      add(attrs.heading, 3); add(attrs.strength, 2.8); add(attrs.finishing, 2.4);
      add(attrs.balance, 1.8); add(attrs.composure, 1.8);
      break;
    case 'P':
      add(attrs.finishing, 3.2); add(attrs.offTheBall, 2.6); add(attrs.composure, 2.4);
      add(attrs.acceleration, 2.0); add(attrs.anticipation, 2.0);
      break;
    case 'F9':
      add(attrs.passing, 2.6); add(attrs.vision, 2.4); add(attrs.technique, 2.4);
      add(attrs.dribbling, 2.4); add(attrs.decisions, 2.0); add(attrs.finishing, 1.6);
      break;
  }
  const score = Math.round(total / Math.max(1, wSum));
  const stars = score >= 82 ? 5 : score >= 74 ? 4 : score >= 65 ? 3 : score >= 55 ? 2 : 1;
  return { score, stars };
}

export function getAllowedRolesForSlot(slot: FormationSlot): RoleId[] {
  if (slot.group === 'GK') return ['GK', 'SK'];
  const zone = resolvePitchZone(slot.xFrac, slot.yFrac, false);
  return zone.roles;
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
    inPossessionShape: InPossessionShape;
    pressingTrap: PressingTrap;
    attackFocus: AttackFocus;
    buildUpStyle: BuildUpStyle;
    lineBehavior: LineBehavior;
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
    inPossessionShape: 'default',
    pressingTrap: 'balanced',
    attackFocus: 'balanced',
    buildUpStyle: 'mixed',
    lineBehavior: 'balanced',
  },
  gegenpress: {
    label: 'Gegenpress',
    description: 'High offside trap, relentless press, urgent vertical breaks',
    formation: '4-3-3',
    mentality: 'attacking',
    defensiveLine: 74,
    pressing: 86,
    width: 60,
    passingDirectness: 54,
    tempo: 82,
    inPossessionShape: 'high_wingers',
    pressingTrap: 'wide',
    attackFocus: 'balanced',
    buildUpStyle: 'mixed',
    lineBehavior: 'offside_trap',
  },
  tiki_taka: {
    label: 'Tiki-Taka',
    description: 'Short GK build-up, inverted full-backs, patient triangles',
    formation: '4-3-3',
    mentality: 'positive',
    defensiveLine: 62,
    pressing: 64,
    width: 72,
    passingDirectness: 14,
    tempo: 28,
    inPossessionShape: 'inverted_fb',
    pressingTrap: 'central',
    attackFocus: 'middle',
    buildUpStyle: 'short_gk',
    lineBehavior: 'offside_trap',
  },
  low_block: {
    label: 'Low Block Counter',
    description: 'Deep compact 5-3-2, drop deep and hit long',
    formation: '5-3-2',
    mentality: 'cautious',
    defensiveLine: 18,
    pressing: 22,
    width: 32,
    passingDirectness: 78,
    tempo: 66,
    inPossessionShape: 'default',
    pressingTrap: 'central',
    attackFocus: 'balanced',
    buildUpStyle: 'long_direct',
    lineBehavior: 'drop_deep',
  },
  catenaccio: {
    label: 'Catenaccio 4-1-4-1',
    description: 'Disciplined mid-low shield, shut down central lanes',
    formation: '4-1-4-1',
    mentality: 'very_cautious',
    defensiveLine: 26,
    pressing: 32,
    width: 36,
    passingDirectness: 64,
    tempo: 40,
    inPossessionShape: 'rest_defense_3',
    pressingTrap: 'central',
    attackFocus: 'balanced',
    buildUpStyle: 'mixed',
    lineBehavior: 'drop_deep',
  },
  wing_overload: {
    label: 'Wing Overload 3-4-3',
    description: 'Stretch touchlines with high wing-backs and early crosses',
    formation: '3-4-3',
    mentality: 'positive',
    defensiveLine: 62,
    pressing: 66,
    width: 88,
    passingDirectness: 52,
    tempo: 72,
    inPossessionShape: 'high_wingers',
    pressingTrap: 'wide',
    attackFocus: 'right',
    buildUpStyle: 'short_gk',
    lineBehavior: 'balanced',
  },
  diamond: {
    label: 'Diamond Narrow',
    description: 'Pack the middle, press in traps, twin forwards',
    formation: '4-4-2-diamond',
    mentality: 'positive',
    defensiveLine: 58,
    pressing: 74,
    width: 28,
    passingDirectness: 40,
    tempo: 62,
    inPossessionShape: 'inverted_fb',
    pressingTrap: 'central',
    attackFocus: 'middle',
    buildUpStyle: 'short_gk',
    lineBehavior: 'balanced',
  },
  all_out: {
    label: 'All-Out 4-2-4',
    description: 'Direct front-four overload with rest-defense cover',
    formation: '4-2-4',
    mentality: 'attacking',
    defensiveLine: 68,
    pressing: 78,
    width: 78,
    passingDirectness: 76,
    tempo: 90,
    inPossessionShape: 'rest_defense_3',
    pressingTrap: 'wide',
    attackFocus: 'balanced',
    buildUpStyle: 'long_direct',
    lineBehavior: 'offside_trap',
  },
};
