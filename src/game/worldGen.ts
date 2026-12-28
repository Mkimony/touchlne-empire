import { SeededRNG, clamp } from '../engine/rng.ts';
import { createDefaultTactic, FORMATIONS } from '../engine/roles.ts';
import { createIronbridgeSquad, createNorthstarSquad } from '../engine/squads.ts';
import type {
  FormationId,
  Mentality,
  PitchCondition,
  PlayerAttributes,
  PlayerProfile,
  PositionGroup,
  RoleId,
  Squad,
} from '../engine/types.ts';
import type { Club, DomesticCupState, LeagueFixture, ManagedPlayer, Tier2Club, TransferListing } from './types.ts';

const FIRST_NAMES = [
  'Lucas', 'Mateo', 'Liam', 'Noah', 'Soren', 'Kieran', 'Hugo', 'Tariq', 'Elias', 'Rafael',
  'Victor', 'Dario', 'Marek', 'Jonas', 'Arjun', 'Tomas', 'Caleb', 'Julian', 'Henrik', 'Nico',
  'Marco', 'Andre', 'Rami', 'Owen', 'Emil', 'Pablo', 'Samir', 'Stefan', 'Felix', 'Leon',
  'David', 'Gabriel', 'Daniel', 'Amir', 'Ben', 'Oskar', 'Ivan', 'Callum', 'Jordi', 'Enzo',
];

const LAST_NAMES = [
  'Alvarez', 'Bennett', 'Camara', 'Duarte', 'Eriksson', 'Fischer', 'Gomez', 'Houghton', 'Ibrahim', 'Jansen',
  'Kowalski', 'Lindholm', 'Moreau', 'Navarro', 'Osei', 'Pellegrini', 'Quinn', 'Richter', 'Santos', 'Tavares',
  'Ueda', 'Vargas', 'Walsh', 'Yilmaz', 'Zoric', 'Bauer', 'Costa', 'Doyle', 'Fletcher', 'Gallo',
  'Hanson', 'Keller', 'Lopes', 'Mendes', 'Nolan', 'Ortega', 'Parker', 'Reis', 'Silva', 'Torres',
];

const NATIONALITIES = [
  'England', 'Spain', 'France', 'Germany', 'Netherlands', 'Portugal', 'Brazil', 'Argentina',
  'Italy', 'Denmark', 'Sweden', 'Belgium', 'Croatia', 'Ghana', 'Nigeria', 'Japan', 'Poland', 'Scotland',
];

interface ClubBlueprint {
  id: string;
  name: string;
  shortName: string;
  city: string;
  stadium: string;
  capacity: number;
  primaryColor: string;
  secondaryColor: string;
  gkColor: string;
  baseRating: number;
  reputation: number;
  budget: number;
  styleLabel: string;
  formation: FormationId;
  mentality: Mentality;
  targetRank: number;
  source?: 'northstar' | 'ironbridge';
}

export const CLUB_BLUEPRINTS: ClubBlueprint[] = [
  {
    id: 'northstar-city',
    name: 'Northstar City',
    shortName: 'NSC',
    city: 'Northstar',
    stadium: 'Meridian Park',
    capacity: 52000,
    primaryColor: '#DC2626',
    secondaryColor: '#7F1D1D',
    gkColor: '#F59E0B',
    baseRating: 64,
    reputation: 84,
    budget: 38000000,
    styleLabel: 'Possession Attacking',
    formation: '4-3-3',
    mentality: 'positive',
    targetRank: 3,
    source: 'northstar',
  },
  {
    id: 'ironbridge-utd',
    name: 'Ironbridge United',
    shortName: 'IRU',
    city: 'Ironbridge',
    stadium: 'Foundry Ground',
    capacity: 46000,
    primaryColor: '#2563EB',
    secondaryColor: '#1E3A8A',
    gkColor: '#2EA043',
    baseRating: 63,
    reputation: 80,
    budget: 32000000,
    styleLabel: 'Direct Counter',
    formation: '4-3-3',
    mentality: 'balanced',
    targetRank: 4,
    source: 'ironbridge',
  },
  {
    id: 'ashford-athletic',
    name: 'Ashford Athletic',
    shortName: 'ASH',
    city: 'Ashford',
    stadium: 'Elm Road Stadium',
    capacity: 41000,
    primaryColor: '#059669',
    secondaryColor: '#064E3B',
    gkColor: '#FBBF24',
    baseRating: 62,
    reputation: 78,
    budget: 27000000,
    styleLabel: 'High Pressing',
    formation: '4-2-3-1',
    mentality: 'positive',
    targetRank: 4,
  },
  {
    id: 'harborview-fc',
    name: 'Harborview FC',
    shortName: 'HBV',
    city: 'Harborview',
    stadium: 'Quayside Arena',
    capacity: 44000,
    primaryColor: '#0EA5E9',
    secondaryColor: '#0C4A6E',
    gkColor: '#F97316',
    baseRating: 61,
    reputation: 75,
    budget: 24000000,
    styleLabel: 'Wing Play',
    formation: '4-3-3',
    mentality: 'balanced',
    targetRank: 5,
  },
  {
    id: 'redmoor-rovers',
    name: 'Redmoor Rovers',
    shortName: 'RMR',
    city: 'Redmoor',
    stadium: 'Moorland Lane',
    capacity: 35000,
    primaryColor: '#B91C1C',
    secondaryColor: '#450A0A',
    gkColor: '#14B8A6',
    baseRating: 59,
    reputation: 68,
    budget: 19000000,
    styleLabel: 'Physical Low Block',
    formation: '4-4-2',
    mentality: 'cautious',
    targetRank: 7,
  },
  {
    id: 'kingsbridge-town',
    name: 'Kingsbridge Town',
    shortName: 'KBT',
    city: 'Kingsbridge',
    stadium: 'Crown Meadow',
    capacity: 38000,
    primaryColor: '#7C3AED',
    secondaryColor: '#4C1D95',
    gkColor: '#FACC15',
    baseRating: 60,
    reputation: 72,
    budget: 22000000,
    styleLabel: 'Fluid Midfield',
    formation: '3-5-2',
    mentality: 'balanced',
    targetRank: 6,
  },
  {
    id: 'cinderford-city',
    name: 'Cinderford City',
    shortName: 'CFC',
    city: 'Cinderford',
    stadium: 'Forge Park',
    capacity: 31000,
    primaryColor: '#D97706',
    secondaryColor: '#78350F',
    gkColor: '#38BDF8',
    baseRating: 57,
    reputation: 61,
    budget: 14000000,
    styleLabel: 'Vertical Direct',
    formation: '4-4-2',
    mentality: 'balanced',
    targetRank: 9,
  },
  {
    id: 'silverstone-albion',
    name: 'Silverstone Albion',
    shortName: 'SLA',
    city: 'Silverstone',
    stadium: 'Grandstand Ground',
    capacity: 33000,
    primaryColor: '#E6ECF1',
    secondaryColor: '#3B4854',
    gkColor: '#2EA043',
    baseRating: 58,
    reputation: 64,
    budget: 16000000,
    styleLabel: 'Compact Counter',
    formation: '4-1-4-1',
    mentality: 'cautious',
    targetRank: 8,
  },
  {
    id: 'brookfield-borough',
    name: 'Brookfield Borough',
    shortName: 'BFB',
    city: 'Brookfield',
    stadium: 'Canal Street',
    capacity: 28000,
    primaryColor: '#0D9488',
    secondaryColor: '#115E59',
    gkColor: '#FB7185',
    baseRating: 55,
    reputation: 56,
    budget: 12000000,
    styleLabel: 'Youth Development',
    formation: '4-3-3',
    mentality: 'balanced',
    targetRank: 10,
  },
  {
    id: 'blackheath-vale',
    name: 'Blackheath Vale',
    shortName: 'BHV',
    city: 'Blackheath',
    stadium: 'Heathgate Park',
    capacity: 26000,
    primaryColor: '#3B4854',
    secondaryColor: '#1E293B',
    gkColor: '#F59E0B',
    baseRating: 54,
    reputation: 52,
    budget: 10500000,
    styleLabel: 'Resilient Defense',
    formation: '5-3-2',
    mentality: 'cautious',
    targetRank: 11,
  },
  {
    id: 'meridian-sporting',
    name: 'Meridian Sporting',
    shortName: 'MSP',
    city: 'Meridian',
    stadium: 'Observatory Dome',
    capacity: 40000,
    primaryColor: '#EC4899',
    secondaryColor: '#831843',
    gkColor: '#2EA043',
    baseRating: 61,
    reputation: 74,
    budget: 23000000,
    styleLabel: 'Fast Transition',
    formation: '4-2-3-1',
    mentality: 'positive',
    targetRank: 5,
  },
  {
    id: 'westminster-wolves',
    name: 'Westminster Wolves',
    shortName: 'WMW',
    city: 'Westminster',
    stadium: 'Abbey Road Park',
    capacity: 30000,
    primaryColor: '#CA8A04',
    secondaryColor: '#713F12',
    gkColor: '#60A5FA',
    baseRating: 56,
    reputation: 58,
    budget: 13000000,
    styleLabel: 'Aggressive Press',
    formation: '3-4-3',
    mentality: 'positive',
    targetRank: 10,
  },
];

export function computePlayerOverall(attrs: PlayerAttributes, group: PositionGroup): number {
  if (group === 'GK') {
    return Math.round(
      attrs.reflexes * 0.28 +
        attrs.handling * 0.22 +
        attrs.oneOnOnes * 0.18 +
        attrs.positioning * 0.12 +
        attrs.aerialReach * 0.1 +
        attrs.kicking * 0.1
    );
  }
  if (group === 'DEF') {
    return Math.round(
      attrs.tackling * 0.22 +
        attrs.positioning * 0.16 +
        attrs.heading * 0.12 +
        attrs.strength * 0.12 +
        attrs.anticipation * 0.12 +
        attrs.pace * 0.1 +
        attrs.passing * 0.08 +
        attrs.decisions * 0.08
    );
  }
  if (group === 'MID') {
    return Math.round(
      attrs.passing * 0.2 +
        attrs.vision * 0.14 +
        attrs.decisions * 0.14 +
        attrs.technique * 0.12 +
        attrs.dribbling * 0.1 +
        attrs.stamina * 0.1 +
        attrs.workRate * 0.1 +
        attrs.tackling * 0.1
    );
  }
  return Math.round(
    attrs.finishing * 0.24 +
      attrs.offTheBall * 0.16 +
      attrs.pace * 0.14 +
      attrs.dribbling * 0.14 +
      attrs.composure * 0.12 +
      attrs.acceleration * 0.1 +
      attrs.heading * 0.05 +
      attrs.passing * 0.05
  );
}

export function estimatePlayerValue(overall: number, age: number, potential?: number): number {
  // Calibrated to league budgets (€10.5M–€38M):
  // 55 OVR ~ €0.7M–€1.1M | 62 OVR ~ €2.1M–€3.2M | 69 OVR ~ €6.2M–€8.6M | 75 OVR ~ €12.5M–€17M | 82 OVR ~ €28M–€38M
  const base = Math.pow(Math.max(1, overall - 45), 2.18) * 6500;
  const ageFactor =
    age <= 20 ? 1.24 : age <= 24 ? 1.13 : age <= 27 ? 1.0 : age <= 30 ? 0.72 : age <= 32 ? 0.45 : 0.25;
  const potBonus =
    potential && potential > overall ? 1 + Math.min(0.24, (potential - overall) * 0.015) : 1;
  return Math.max(250000, Math.round((base * ageFactor * potBonus) / 50000) * 50000);
}

export function estimatePlayerWage(overall: number, age: number): number {
  // Balanced for 22-player squads: 55 OVR ~ €8K/w | 62 OVR ~ €18K/w | 69 OVR ~ €32K/w | 75 OVR ~ €48K/w
  const base = Math.pow(Math.max(1, overall - 42), 1.85) * 72;
  const expMod = age >= 26 && age <= 31 ? 1.12 : age <= 20 ? 0.62 : 0.92;
  return Math.max(2500, Math.round((base * expMod) / 500) * 500);
}

function stableBit(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) % 2;
}

export function derivePreferredPosition(group: PositionGroup, role: RoleId, id: string): string {
  const side = stableBit(id) === 0 ? 'L' : 'R';
  switch (role) {
    case 'GK':
    case 'SK':
      return 'GK';
    case 'CD':
    case 'BPD':
    case 'STOPPER':
    case 'COVER':
      return 'CB';
    case 'FB':
      return `${side}B`;
    case 'WB':
      return `${side}WB`;
    case 'DM':
      return 'DM';
    case 'DLP':
      return 'LDM';
    case 'CM':
    case 'BBM':
      return 'CM';
    case 'MEZ':
      return `${side}CM`;
    case 'AM':
      return 'CAM';
    case 'W':
    case 'IW':
    case 'IF':
      return `${side}W`;
    case 'TF':
    case 'P':
    case 'F9':
      return 'ST';
    default:
      if (group === 'GK') return 'GK';
      if (group === 'DEF') return 'CB';
      if (group === 'MID') return 'CM';
      return 'ST';
  }
}

export function makeAttrsForPosition(
  rng: SeededRNG,
  group: PositionGroup,
  rating: number,
  role?: RoleId
): PlayerAttributes {
  const r = role ?? defaultRoleForGroup(group);
  // Distinct per-attribute variance so players in the same role never share flat identical stats
  const v = (bonus = 0, spread = 10) =>
    Math.round(clamp(rating + bonus + rng.range(-spread, spread), 20, 95));

  // Archetype bias per player (0 = speedy/agile, 1 = physical/strong, 2 = technical/brain)
  const arch = rng.int(0, 2);
  const paceArch = arch === 0 ? 7 : arch === 1 ? -5 : 1;
  const strArch = arch === 1 ? 8 : arch === 0 ? -6 : 0;
  const techArch = arch === 2 ? 7 : arch === 0 ? 2 : -4;
  const workArch = arch === 1 ? 4 : rng.int(-5, 6);

  if (group === 'GK') {
    const isSweeper = r === 'SK';
    return {
      passing: v(isSweeper ? 4 : -14, 9), technique: v(isSweeper ? -4 : -18, 9), dribbling: v(-22, 8),
      finishing: v(-34, 7), longShots: v(-32, 7), crossing: v(-28, 7), heading: v(-14, 10),
      tackling: v(-26, 8), freeKick: v(-24, 9), penaltyTaking: v(-26, 9),
      decisions: v(2, 9), composure: v(isSweeper ? 6 : 1, 9), vision: v(isSweeper ? -2 : -14, 9),
      anticipation: v(5, 8), positioning: v(5, 8), offTheBall: v(-28, 8), workRate: v(-6, 10), aggression: v(-10, 11),
      pace: v(-16 + paceArch * 0.5, 9), acceleration: v(-13 + paceArch * 0.5, 9), agility: v(2, 10),
      balance: v(-2, 9), stamina: v(-12, 9), strength: v(2 + strArch * 0.7, 9),
      reflexes: v(8, 7), handling: v(6, 7), oneOnOnes: v(5, 8),
      aerialReach: v(isSweeper ? 2 : 7, 8), commandOfArea: v(5, 8), kicking: v(isSweeper ? 9 : 2, 8),
    };
  }

  if (group === 'DEF') {
    const isWide = r === 'FB' || r === 'WB';
    const isBPD = r === 'BPD';
    return {
      passing: v(isBPD ? 10 : isWide ? 4 : -4 + techArch * 0.5, 9),
      technique: v(isBPD ? 4 : isWide ? 2 : -9 + techArch * 0.5, 9),
      dribbling: v(isWide ? 3 : -12, 10),
      finishing: v(isWide ? -16 : -26, 9),
      longShots: v(isWide ? -12 : -20, 10),
      crossing: v(isWide ? 9 : -18, 9),
      heading: v(isWide ? -6 : 9 + strArch * 0.5, 8),
      tackling: v(isWide ? 3 : 9, 7),
      freeKick: v(-14 + techArch * 0.4, 11),
      penaltyTaking: v(-15, 11),
      decisions: v(2, 8),
      composure: v(isBPD ? 9 : 1, 9),
      vision: v(isBPD ? 6 : isWide ? -2 : -10, 9),
      anticipation: v(5, 8),
      positioning: v(isWide ? 2 : 7, 7),
      offTheBall: v(isWide ? 1 : -16, 10),
      workRate: v((isWide ? 7 : 1) + workArch, 9),
      aggression: v(isWide ? 0 : 6 + strArch * 0.6, 11),
      pace: v((isWide ? 9 : -2) + paceArch, 9),
      acceleration: v((isWide ? 10 : -4) + paceArch, 9),
      agility: v((isWide ? 5 : -6) + paceArch * 0.6, 9),
      balance: v(2 + strArch * 0.4, 9),
      stamina: v((isWide ? 9 : 1) + workArch * 0.5, 8),
      strength: v((isWide ? -5 : 9) + strArch, 9),
      reflexes: v(-34, 6), handling: v(-35, 6), oneOnOnes: v(-35, 6),
      aerialReach: v(-31, 7), commandOfArea: v(-34, 6), kicking: v(-24, 8),
    };
  }

  if (group === 'MID') {
    const isDM = r === 'DM' || r === 'DLP';
    const isAM = r === 'AM' || r === 'MEZ';
    const isBox = r === 'BBM';
    return {
      passing: v((r === 'DLP' ? 12 : 7) + techArch * 0.6, 7),
      technique: v((isAM ? 10 : 6) + techArch * 0.7, 8),
      dribbling: v((isAM ? 9 : isDM ? -2 : 3) + techArch * 0.5, 9),
      finishing: v(isAM ? 2 : isDM ? -16 : -6, 10),
      longShots: v(isAM ? 5 : isDM ? -4 : 1, 10),
      crossing: v(isAM ? 1 : -9, 10),
      heading: v((isDM ? 2 : -10) + strArch * 0.6, 11),
      tackling: v(isDM ? 9 : isAM ? -10 : isBox ? 3 : 0, 9),
      freeKick: v(-1 + techArch * 0.6, 12),
      penaltyTaking: v(-4, 12),
      decisions: v(6, 7),
      composure: v(5 + techArch * 0.4, 8),
      vision: v((r === 'DLP' || isAM ? 11 : 5) + techArch * 0.5, 8),
      anticipation: v(isDM ? 7 : 3, 8),
      positioning: v(isDM ? 8 : isAM ? -4 : 2, 8),
      offTheBall: v(isAM ? 8 : isDM ? -6 : 2, 9),
      workRate: v((isBox ? 11 : isDM ? 8 : 2) + workArch, 9),
      aggression: v((isDM ? 7 : -6) + strArch * 0.6, 11),
      pace: v((isAM ? 3 : -2) + paceArch, 10),
      acceleration: v((isAM ? 5 : -1) + paceArch, 10),
      agility: v((isAM ? 8 : 2) + paceArch * 0.6, 9),
      balance: v(2, 9),
      stamina: v((isBox ? 11 : 5) + workArch * 0.5, 9),
      strength: v((isDM ? 5 : -6) + strArch, 10),
      reflexes: v(-35, 6), handling: v(-35, 6), oneOnOnes: v(-35, 6),
      aerialReach: v(-32, 7), commandOfArea: v(-35, 6), kicking: v(-22, 8),
    };
  }

  // FWD
  const isWinger = r === 'W' || r === 'IW' || r === 'IF';
  const isTarget = r === 'TF';
  const isFalse9 = r === 'F9';
  return {
    passing: v(isFalse9 ? 8 : isWinger ? 2 : -8 + techArch * 0.5, 9),
    technique: v((isFalse9 || isWinger ? 7 : 2) + techArch * 0.6, 9),
    dribbling: v((isWinger ? 10 : isTarget ? -8 : 5) + paceArch * 0.3, 8),
    finishing: v(isWinger ? 1 : 10, 7),
    longShots: v(isWinger ? 0 : 1, 10),
    crossing: v(isWinger ? 10 : -14, 10),
    heading: v((isTarget ? 15 : isWinger ? -12 : -1) + strArch * 0.6, 10),
    tackling: v(-22, 9),
    freeKick: v(-3 + techArch * 0.6, 12),
    penaltyTaking: v(isTarget || r === 'P' ? 5 : -2, 11),
    decisions: v(isFalse9 ? 7 : 1, 8),
    composure: v(isWinger ? 1 : 6, 8),
    vision: v(isFalse9 ? 9 : isWinger ? 2 : -5, 9),
    anticipation: v(5, 8),
    positioning: v(-16, 10),
    offTheBall: v(8, 7),
    workRate: v((isWinger ? 4 : -1) + workArch, 10),
    aggression: v((isTarget ? 8 : -6) + strArch * 0.5, 11),
    pace: v((isWinger ? 12 : isTarget ? -8 : 4) + paceArch, 9),
    acceleration: v((isWinger ? 13 : isTarget ? -10 : 5) + paceArch, 9),
    agility: v((isWinger ? 10 : isTarget ? -10 : 4) + paceArch * 0.5, 9),
    balance: v(isTarget ? 6 : 2, 9),
    stamina: v((isWinger ? 6 : -1) + workArch * 0.4, 9),
    strength: v((isTarget ? 15 : isWinger ? -8 : -1) + strArch, 9),
    reflexes: v(-35, 6), handling: v(-35, 6), oneOnOnes: v(-35, 6),
    aerialReach: v(-32, 7), commandOfArea: v(-35, 6), kicking: v(-24, 8),
  };
}

function defaultRoleForGroup(group: PositionGroup): RoleId {
  if (group === 'GK') return 'GK';
  if (group === 'DEF') return 'CD';
  if (group === 'MID') return 'CM';
  return 'P';
}

function generateName(rng: SeededRNG): string {
  const f = FIRST_NAMES[rng.int(0, FIRST_NAMES.length - 1)];
  const l = LAST_NAMES[rng.int(0, LAST_NAMES.length - 1)];
  return `${f[0]}. ${l}`;
}

export function createManagedPlayer(
  rng: SeededRNG,
  id: string,
  number: number,
  group: PositionGroup,
  baseRating: number,
  isStarter: boolean,
  starterSlot: number,
  overrides?: Partial<ManagedPlayer> & { baseProfile?: PlayerProfile }
): ManagedPlayer {
  const age = overrides?.age ?? rng.int(19, 32);
  const role = overrides?.baseProfile?.defaultRole ?? overrides?.defaultRole ?? defaultRoleForGroup(group);
  const attrs = overrides?.baseProfile ? { ...overrides.baseProfile.attrs } : makeAttrsForPosition(rng, group, baseRating, role);
  const ovr = computePlayerOverall(attrs, group);
  const potential = clamp(ovr + (age <= 22 ? rng.int(6, 15) : age <= 26 ? rng.int(2, 7) : rng.int(0, 2)), ovr, 94);
  const value = estimatePlayerValue(ovr, age, potential);
  const wagePerWeek = estimatePlayerWage(ovr, age);
  return {
    id,
    number,
    name: overrides?.baseProfile?.name ?? overrides?.name ?? generateName(rng),
    age,
    nationality: overrides?.nationality ?? NATIONALITIES[rng.int(0, NATIONALITIES.length - 1)],
    positionGroup: group,
    defaultRole: role,
    preferredPosition: overrides?.preferredPosition ?? derivePreferredPosition(group, role, id),
    attrs,
    overall: ovr,
    potential,
    fitness: 100,
    morale: 76 + rng.int(-6, 8),
    wagePerWeek,
    value,
    contractWeeks: rng.int(44, 156),
    injuryWeeks: 0,
    seasonGrowth: 0,
    appearances: 0,
    seasonGoals: 0,
    seasonCleanSheets: 0,
    yellowCards: 0,
    redCards: 0,
    suspendedWeeks: 0,
    isStarter,
    starterSlot,
  };
}

export function generateYouthProspect(rng: SeededRNG, clubId: string, squadNumber: number, seedTag: string): ManagedPlayer {
  const roll = rng.next();
  const group: PositionGroup = roll < 0.14 ? 'GK' : roll < 0.44 ? 'DEF' : roll < 0.74 ? 'MID' : 'FWD';
  const age = rng.int(17, 19);
  const base = rng.int(48, 56);
  const player = createManagedPlayer(rng, `${clubId}-yth-${seedTag}`, squadNumber, group, base, false, -1, { age });
  player.potential = clamp(player.overall + rng.int(12, 22), 68, 92);
  player.contractWeeks = 156;
  return player;
}

export function generateClubs(seed: number): { clubs: Record<string, Club>; clubOrder: string[] } {
  const rng = new SeededRNG(seed);
  const clubs: Record<string, Club> = {};
  const clubOrder: string[] = [];

  for (const bp of CLUB_BLUEPRINTS) {
    const slots = FORMATIONS[bp.formation];
    const players: ManagedPlayer[] = [];

    if (bp.source === 'northstar' || bp.source === 'ironbridge') {
      const baseSquad = bp.source === 'northstar' ? createNorthstarSquad() : createIronbridgeSquad();
      for (let i = 0; i < 11; i++) {
        const p = baseSquad.players[i];
        players.push(
          createManagedPlayer(rng, p.id, p.number, p.positionGroup, bp.baseRating, true, i, {
            baseProfile: p,
          })
        );
      }
    } else {
      for (let i = 0; i < 11; i++) {
        const slot = slots[i];
        players.push(
          createManagedPlayer(
            rng,
            `${bp.id}-${i + 1}`,
            i + 1,
            slot.group,
            bp.baseRating + rng.int(-3, 4),
            true,
            i,
            { defaultRole: slot.defaultRole }
          )
        );
      }
    }

    // Add 11 depth/bench players per club (22 total — proper rotation for league, cup, injuries & suspensions)
    const benchSpecs: Array<{ group: PositionGroup; role: RoleId; pos: string }> = [
      { group: 'GK',  role: 'GK',  pos: 'GK' },
      { group: 'DEF', role: 'FB',  pos: 'LB' },
      { group: 'DEF', role: 'CD',  pos: 'CB' },
      { group: 'DEF', role: 'BPD', pos: 'CB' },
      { group: 'DEF', role: 'WB',  pos: 'RB' },
      { group: 'MID', role: 'DM',  pos: 'DM' },
      { group: 'MID', role: 'CM',  pos: 'CM' },
      { group: 'MID', role: 'BBM', pos: 'CM' },
      { group: 'MID', role: 'AM',  pos: 'CAM' },
      { group: 'FWD', role: 'W',   pos: 'LW' },
      { group: 'FWD', role: 'P',   pos: 'ST' },
    ];
    for (let b = 0; b < benchSpecs.length; b++) {
      const spec = benchSpecs[b];
      players.push(
        createManagedPlayer(
          rng,
          `${bp.id}-b${b + 1}`,
          12 + b,
          spec.group,
          bp.baseRating - rng.int(2, 8),
          false,
          -1,
          { defaultRole: spec.role, preferredPosition: spec.pos }
        )
      );
    }

    const tempSquad: Squad = {
      id: bp.id,
      name: bp.name,
      shortName: bp.shortName,
      primaryColor: bp.primaryColor,
      secondaryColor: bp.secondaryColor,
      gkColor: bp.gkColor,
      players: players.slice(0, 11).map((mp) => ({
        id: mp.id,
        number: mp.number,
        name: mp.name,
        positionGroup: mp.positionGroup,
        defaultRole: mp.defaultRole,
        attrs: mp.attrs,
      })),
    };

    const tactic = createDefaultTactic(bp.formation, tempSquad, {
      mentality: bp.mentality,
      defensiveLine: bp.source === 'northstar' ? 52 : bp.source === 'ironbridge' ? 50 : rng.int(44, 60),
      pressing: bp.source ? 56 : rng.int(44, 66),
      width: bp.source ? 48 : rng.int(42, 62),
      passingDirectness: bp.source === 'northstar' ? 38 : bp.source === 'ironbridge' ? 48 : rng.int(36, 66),
      tempo: bp.source ? 62 : rng.int(46, 68),
      manMarking: true,
    });

    const wageTotal = players.reduce((s, p) => s + p.wagePerWeek, 0);
    const facBase = bp.reputation >= 78 ? 3 : bp.reputation >= 64 ? 2 : 1;

    clubs[bp.id] = {
      id: bp.id,
      name: bp.name,
      shortName: bp.shortName,
      city: bp.city,
      stadium: bp.stadium,
      capacity: bp.capacity,
      primaryColor: bp.primaryColor,
      secondaryColor: bp.secondaryColor,
      gkColor: bp.gkColor,
      reputation: bp.reputation,
      cash: Math.round(bp.budget * 1.45),
      transferBudget: bp.budget,
      wageBudgetPerWeek: Math.round((wageTotal * 1.25) / 1000) * 1000,
      ticketPriceTier: 'standard',
      facilities: {
        training: facBase,
        youth: facBase,
        stadium: bp.capacity >= 45000 ? 4 : bp.capacity >= 36000 ? 3 : bp.capacity >= 29000 ? 2 : 1,
        medical: facBase,
      },
      weeklySponsorIncome: Math.round(bp.reputation * 5200),
      styleLabel: bp.styleLabel,
      defaultFormation: bp.formation,
      boardTargetRank: bp.targetRank,
      players,
      tactic,
    };
    clubOrder.push(bp.id);
  }

  return { clubs, clubOrder };
}

/**
 * Generates a balanced double round-robin league schedule using the Berger circle algorithm.
 * 12 clubs -> 22 matchweeks, 6 matches per week (132 total fixtures).
 */
export function generateDoubleRoundRobinFixtures(
  clubOrder: string[],
  season: number,
  seed: number
): LeagueFixture[] {
  const rng = new SeededRNG(seed + season * 997);
  const teams = [...clubOrder];
  const n = teams.length;
  const halfRounds = n - 1; // 11
  const fixtures: LeagueFixture[] = [];
  const pitches: PitchCondition[] = ['lush', 'lush', 'dry', 'wet'];

  const rotating = teams.slice(1);
  for (let round = 0; round < halfRounds; round++) {
    const roundPairs: Array<[string, string]> = [];
    const fixedOpp = rotating[rotating.length - 1];
    roundPairs.push(round % 2 === 0 ? [teams[0], fixedOpp] : [fixedOpp, teams[0]]);

    for (let i = 0; i < (n - 2) / 2; i++) {
      const a = rotating[i];
      const b = rotating[rotating.length - 2 - i];
      roundPairs.push((round + i) % 2 === 0 ? [a, b] : [b, a]);
    }

    // First half fixture
    for (let m = 0; m < roundPairs.length; m++) {
      const [h, a] = roundPairs[m];
      fixtures.push({
        id: `s${season}-w${round + 1}-m${m + 1}`,
        season,
        week: round + 1,
        homeClubId: h,
        awayClubId: a,
        seed: rng.int(100000, 999999),
        pitchCondition: pitches[rng.int(0, pitches.length - 1)],
        played: false,
        homeGoals: 0,
        awayGoals: 0,
      });
    }

    // Rotate clockwise
    rotating.unshift(rotating.pop()!);
  }

  // Second half: mirrored home/away fixtures in weeks 12..22
  const firstHalfCount = fixtures.length;
  for (let i = 0; i < firstHalfCount; i++) {
    const f = fixtures[i];
    fixtures.push({
      id: `s${season}-w${f.week + halfRounds}-m${(i % (n / 2)) + 1}`,
      season,
      week: f.week + halfRounds,
      homeClubId: f.awayClubId,
      awayClubId: f.homeClubId,
      seed: rng.int(100000, 999999),
      pitchCondition: pitches[rng.int(0, pitches.length - 1)],
      played: false,
      homeGoals: 0,
      awayGoals: 0,
    });
  }

  return fixtures;
}

export function generateTransferMarket(
  clubs: Record<string, Club>,
  userClubId: string,
  seed: number,
  season: number
): TransferListing[] {
  const rng = new SeededRNG(seed + season * 313 + 77);
  const listings: TransferListing[] = [];

  // 14 quality free agents across all positions
  const freeGroups: PositionGroup[] = [
    'GK', 'GK',
    'DEF', 'DEF', 'DEF', 'DEF',
    'MID', 'MID', 'MID', 'MID',
    'FWD', 'FWD', 'FWD', 'FWD',
  ];
  for (let i = 0; i < freeGroups.length; i++) {
    const rating = rng.int(55, 71);
    const player = createManagedPlayer(
      rng,
      `fa-s${season}-${i + 1}`,
      rng.int(1, 39),
      freeGroups[i],
      rating,
      false,
      -1
    );
    listings.push({
      id: `lst-fa-s${season}-${i + 1}`,
      player,
      sellerClubId: null,
      sellerClubName: 'Free Agent',
      askingPrice: Math.round(player.value * 0.25), // Signing-on fee
    });
  }

  // 12 transfer-listed players from rival clubs
  const rivals = Object.values(clubs).filter((c) => c.id !== userClubId);
  for (let i = 0; i < 12; i++) {
    const seller = rivals[rng.int(0, rivals.length - 1)];
    const candidates = seller.players.filter((p) => !p.isStarter || seller.players.length > 14);
    if (candidates.length === 0) continue;
    const pick = candidates[rng.int(0, candidates.length - 1)];
    if (listings.some((l) => l.player.id === pick.id)) continue;
    listings.push({
      id: `lst-cl-${pick.id}`,
      player: { ...pick, attrs: { ...pick.attrs } },
      sellerClubId: seller.id,
      sellerClubName: seller.name,
      askingPrice: Math.round((pick.value * rng.range(0.95, 1.25)) / 50000) * 50000,
    });
  }

  return listings.sort((a, b) => b.player.overall - a.player.overall);
}

const TIER2_BLUEPRINTS: Array<Omit<Tier2Club, 'played' | 'won' | 'drawn' | 'lost' | 'gf' | 'ga' | 'pts'>> = [
  { id: 't2-portsmouth-bay', name: 'Portsmouth Bay', shortName: 'PMB', city: 'Portsmouth', stadium: 'Harbor Lane', capacity: 21000, primaryColor: '#1D4ED8', secondaryColor: '#1E3A8A', gkColor: '#F59E0B', reputation: 51 },
  { id: 't2-harrowgate-town', name: 'Harrowgate Town', shortName: 'HGT', city: 'Harrowgate', stadium: 'Spa Field', capacity: 16500, primaryColor: '#0F766E', secondaryColor: '#134E4A', gkColor: '#FBBF24', reputation: 49 },
  { id: 't2-oakridge-city', name: 'Oakridge City', shortName: 'OKC', city: 'Oakridge', stadium: 'Timber Park', capacity: 19000, primaryColor: '#991B1B', secondaryColor: '#450A0A', gkColor: '#38BDF8', reputation: 50 },
  { id: 't2-brampton-rovers', name: 'Brampton Rovers', shortName: 'BRR', city: 'Brampton', stadium: 'Highfield Ground', capacity: 17200, primaryColor: '#3F6212', secondaryColor: '#1A2E05', gkColor: '#FB923C', reputation: 48 },
  { id: 't2-eastford-athletic', name: 'Eastford Athletic', shortName: 'EFA', city: 'Eastford', stadium: 'Bridge End', capacity: 18400, primaryColor: '#6D28D9', secondaryColor: '#3B0764', gkColor: '#2EA043', reputation: 49 },
  { id: 't2-alderley-fc', name: 'Alderley FC', shortName: 'ALD', city: 'Alderley', stadium: 'Edge Meadow', capacity: 15000, primaryColor: '#B45309', secondaryColor: '#451A03', gkColor: '#60A5FA', reputation: 46 },
  { id: 't2-wexford-united', name: 'Wexford United', shortName: 'WXU', city: 'Wexford', stadium: 'Quay Park', capacity: 16800, primaryColor: '#334155', secondaryColor: '#0F172A', gkColor: '#FACC15', reputation: 47 },
  { id: 't2-corby-albion', name: 'Corby Albion', shortName: 'CBA', city: 'Corby', stadium: 'Steelworks Road', capacity: 14500, primaryColor: '#BE123C', secondaryColor: '#4C0519', gkColor: '#34D399', reputation: 45 },
];

export function generateTier2Clubs(): Tier2Club[] {
  return TIER2_BLUEPRINTS.map((b) => ({
    ...b,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    pts: 0,
  }));
}

export function generateDomesticCup(
  clubs: Record<string, Club>,
  clubOrder: string[],
  season: number,
  seed: number
): DomesticCupState {
  const rng = new SeededRNG(seed + season * 419 + 19);
  const byRep = [...clubOrder].sort((a, b) => (clubs[b]?.reputation ?? 50) - (clubs[a]?.reputation ?? 50));
  // Top 4 clubs by reputation receive a bye to Quarter-Finals; bottom 8 play R1 in Week 5
  const r1Pool = byRep.slice(4);
  for (let i = r1Pool.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const tmp = r1Pool[i];
    r1Pool[i] = r1Pool[j];
    r1Pool[j] = tmp;
  }

  const fixtures: DomesticCupState['fixtures'] = [];
  for (let i = 0; i + 1 < r1Pool.length; i += 2) {
    const h = clubs[r1Pool[i]];
    const a = clubs[r1Pool[i + 1]];
    if (!h || !a) continue;
    fixtures.push({
      id: `cup-s${season}-r1-${i / 2 + 1}`,
      season,
      round: 'R1',
      week: 5,
      homeClubId: h.id,
      awayClubId: a.id,
      homeName: h.name,
      awayName: a.name,
      played: false,
      homeGoals: 0,
      awayGoals: 0,
    });
  }

  return { season, fixtures };
}

