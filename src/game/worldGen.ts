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
import type { Club, LeagueFixture, ManagedPlayer, TransferListing } from './types.ts';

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
    gkColor: '#22C55E',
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
    primaryColor: '#ECF4F0',
    secondaryColor: '#3F6A58',
    gkColor: '#22C55E',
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
    primaryColor: '#3F6A58',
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
    gkColor: '#22C55E',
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

export function estimatePlayerValue(overall: number, age: number): number {
  const qualityFactor = Math.pow(Math.max(1, overall - 38), 2.15) * 28000;
  const ageFactor = age <= 21 ? 1.32 : age <= 25 ? 1.18 : age <= 28 ? 1.0 : age <= 31 ? 0.68 : 0.36;
  return Math.max(400000, Math.round((qualityFactor * ageFactor) / 50000) * 50000);
}

export function estimatePlayerWage(overall: number, age: number): number {
  const base = Math.pow(Math.max(1, overall - 36), 1.9) * 145;
  const expMod = age >= 26 && age <= 31 ? 1.12 : age <= 20 ? 0.65 : 0.92;
  return Math.max(4000, Math.round((base * expMod) / 500) * 500);
}

function makeAttrsForPosition(rng: SeededRNG, group: PositionGroup, rating: number): PlayerAttributes {
  const n = (bonus = 0) => Math.round(clamp(rating + bonus + rng.range(-6, 6), 25, 94));
  if (group === 'GK') {
    return {
      passing: n(-12), technique: n(-14), dribbling: n(-20), finishing: n(-26), longShots: n(-26),
      crossing: n(-24), heading: n(-12), tackling: n(-18), freeKick: n(-14), penaltyTaking: n(-18),
      decisions: n(0), composure: n(2), vision: n(-6), anticipation: n(4), positioning: n(4),
      offTheBall: n(-16), workRate: n(-4), aggression: n(-8), pace: n(-12), acceleration: n(-10),
      agility: n(0), balance: n(-2), stamina: n(-8), strength: n(0),
      reflexes: n(7), handling: n(5), oneOnOnes: n(4), aerialReach: n(5), commandOfArea: n(4), kicking: n(4),
    };
  }
  if (group === 'DEF') {
    return {
      passing: n(-2), technique: n(-4), dribbling: n(-6), finishing: n(-16), longShots: n(-10),
      crossing: n(-2), heading: n(6), tackling: n(8), freeKick: n(-10), penaltyTaking: n(-10),
      decisions: n(2), composure: n(1), vision: n(-4), anticipation: n(5), positioning: n(6),
      offTheBall: n(-6), workRate: n(3), aggression: n(5), pace: n(0), acceleration: n(0),
      agility: n(-2), balance: n(2), stamina: n(4), strength: n(6),
      reflexes: n(-26), handling: n(-26), oneOnOnes: n(-26), aerialReach: n(-24), commandOfArea: n(-26), kicking: n(-18),
    };
  }
  if (group === 'MID') {
    return {
      passing: n(7), technique: n(6), dribbling: n(3), finishing: n(-4), longShots: n(2),
      crossing: n(0), heading: n(-4), tackling: n(0), freeKick: n(1), penaltyTaking: n(-2),
      decisions: n(6), composure: n(5), vision: n(6), anticipation: n(3), positioning: n(3),
      offTheBall: n(2), workRate: n(5), aggression: n(0), pace: n(0), acceleration: n(0),
      agility: n(3), balance: n(2), stamina: n(6), strength: n(-2),
      reflexes: n(-26), handling: n(-26), oneOnOnes: n(-26), aerialReach: n(-26), commandOfArea: n(-26), kicking: n(-14),
    };
  }
  return {
    passing: n(-2), technique: n(4), dribbling: n(6), finishing: n(8), longShots: n(3),
    crossing: n(2), heading: n(0), tackling: n(-14), freeKick: n(-2), penaltyTaking: n(3),
    decisions: n(2), composure: n(4), vision: n(1), anticipation: n(4), positioning: n(-6),
    offTheBall: n(7), workRate: n(1), aggression: n(-2), pace: n(6), acceleration: n(6),
    agility: n(5), balance: n(2), stamina: n(2), strength: n(0),
    reflexes: n(-26), handling: n(-26), oneOnOnes: n(-26), aerialReach: n(-26), commandOfArea: n(-26), kicking: n(-16),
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
  const attrs = overrides?.baseProfile ? { ...overrides.baseProfile.attrs } : makeAttrsForPosition(rng, group, baseRating);
  const ovr = computePlayerOverall(attrs, group);
  const potential = clamp(ovr + (age <= 22 ? rng.int(6, 15) : age <= 26 ? rng.int(2, 7) : rng.int(0, 2)), ovr, 94);
  const value = estimatePlayerValue(ovr, age);
  const wagePerWeek = estimatePlayerWage(ovr, age);
  return {
    id,
    number,
    name: overrides?.baseProfile?.name ?? overrides?.name ?? generateName(rng),
    age,
    nationality: overrides?.nationality ?? NATIONALITIES[rng.int(0, NATIONALITIES.length - 1)],
    positionGroup: group,
    defaultRole: overrides?.baseProfile?.defaultRole ?? overrides?.defaultRole ?? defaultRoleForGroup(group),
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

    // Add 5 quality bench players per club (16 total)
    const benchGroups: PositionGroup[] = ['GK', 'DEF', 'MID', 'MID', 'FWD'];
    for (let b = 0; b < benchGroups.length; b++) {
      players.push(
        createManagedPlayer(
          rng,
          `${bp.id}-b${b + 1}`,
          12 + b,
          benchGroups[b],
          bp.baseRating - rng.int(2, 7),
          false,
          -1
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
