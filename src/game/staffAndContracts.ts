import { SeededRNG } from '../engine/rng.ts';
import type {
  Club,
  ContractDemand,
  ContractOffer,
  ManagedPlayer,
  SquadRole,
  StaffMember,
  StaffRole,
} from './types.ts';

export const SQUAD_ROLE_ORDER: SquadRole[] = ['youth', 'squad', 'rotation', 'first_team', 'star'];

export const SQUAD_ROLE_META: Record<
  SquadRole,
  { label: string; shortLabel: string; rank: number; expectedStartsPct: string; desc: string }
> = {
  star: {
    label: 'Star Player',
    shortLabel: 'Star',
    rank: 4,
    expectedStartsPct: '85%+',
    desc: 'Undisputed key player. Expects to start almost every match.',
  },
  first_team: {
    label: 'First Team Regular',
    shortLabel: 'Regular',
    rank: 3,
    expectedStartsPct: '65%+',
    desc: 'Regular starter in the main XI for league and cup games.',
  },
  rotation: {
    label: 'Squad Rotation',
    shortLabel: 'Rotation',
    rank: 2,
    expectedStartsPct: '35–60%',
    desc: 'Shares minutes across the season and cup runs.',
  },
  squad: {
    label: 'Squad Player',
    shortLabel: 'Squad',
    rank: 1,
    expectedStartsPct: '15–35%',
    desc: 'Backup cover ready from the bench when needed.',
  },
  youth: {
    label: 'Youth Prospect',
    shortLabel: 'Youth',
    rank: 0,
    expectedStartsPct: 'Cup / U19',
    desc: 'Developing player focused on academy growth and loans.',
  },
};

export const STAFF_ROLE_META: Record<
  StaffRole,
  { label: string; shortLabel: string; effectLabel: string; specialtyPool: string[] }
> = {
  assistant: {
    label: 'Assistant Manager',
    shortLabel: 'Asst. Mgr',
    effectLabel: 'Boosts player morale, tactical cohesion & training efficiency',
    specialtyPool: ['Tactical Periodization', 'Man Management', 'Match Preparation', 'Opposition Analysis'],
  },
  coach: {
    label: 'First-Team Coach',
    shortLabel: 'Coach',
    effectLabel: 'Accelerates weekly technical, mental & physical development',
    specialtyPool: ['Attacking Play', 'Ball Retention', 'Defensive Shape', 'Set Pieces'],
  },
  scout: {
    label: 'Chief Scout',
    shortLabel: 'Scout',
    effectLabel: 'Speeds up potential reveals & lifts youth intake quality',
    specialtyPool: ['Youth Recruitment', 'European Network', 'Data Scouting', 'Bargain Hunting'],
  },
  physio: {
    label: 'Head Physio',
    shortLabel: 'Physio',
    effectLabel: 'Cuts training & match injury risk and speeds recovery',
    specialtyPool: ['Soft-Tissue Rehab', 'Load Management', 'Sports Science', 'Matchday Recovery'],
  },
};

const STAFF_FIRST_NAMES = [
  'Martin', 'David', 'Carlos', 'Lukas', 'Tomas', 'Rafael', 'Henrik', 'Marco',
  'Sven', 'Daniel', 'Andre', 'Kevin', 'Paolo', 'Marek', 'Johan', 'Callum',
  'Sergio', 'Benoit', 'Niels', 'Gareth', 'Matteo', 'Hugo', 'Diogo', 'Robert',
];

const STAFF_LAST_NAMES = [
  'Heller', 'Kovacs', 'Mendoza', 'Bauer', 'Lindholm', 'Almeida', 'Vermeer', 'Osei',
  'Bianchi', 'Novak', 'Sorensen', 'Gallagher', 'Ferraz', 'Varga', 'Keller', 'Roux',
  'Morales', 'Petrov', 'Houghton', 'Delgado', 'Sato', 'Coyle', 'Fontana', 'Berg',
];

const STAFF_NATIONALITIES = [
  'England', 'Spain', 'Germany', 'France', 'Portugal', 'Netherlands', 'Italy', 'Scotland',
  'Brazil', 'Argentina', 'Denmark', 'Sweden', 'Belgium', 'Croatia', 'Poland', 'Ireland',
];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function roundTo(val: number, step: number): number {
  return Math.round(val / step) * step;
}

export function estimateStaffWage(rating: number): number {
  return roundTo(1800 + Math.pow(rating, 1.85) * 48, 500);
}

export function estimateStaffHireFee(rating: number): number {
  return roundTo(120_000 + Math.pow(Math.max(0, rating - 5), 2.15) * 9500, 25_000);
}

export function generateDefaultClubStaff(seed: number, clubId: string, reputation: number): StaffMember[] {
  let hash = seed;
  for (let i = 0; i < clubId.length; i++) hash = (hash * 31 + clubId.charCodeAt(i)) | 0;
  const rng = new SeededRNG(Math.abs(hash) + 4129);
  const roles: StaffRole[] = ['assistant', 'coach', 'scout', 'physio'];
  const baseRating = clamp(Math.round(7 + (reputation - 45) * 0.2), 7, 17);

  return roles.map((role, idx) => {
    const rating = clamp(baseRating + rng.int(-2, 2), 6, 18);
    const meta = STAFF_ROLE_META[role];
    return {
      id: `staff-${clubId}-${role}`,
      role,
      name: `${STAFF_FIRST_NAMES[rng.int(0, STAFF_FIRST_NAMES.length - 1)]} ${STAFF_LAST_NAMES[rng.int(0, STAFF_LAST_NAMES.length - 1)]}`,
      nationality: STAFF_NATIONALITIES[rng.int(0, STAFF_NATIONALITIES.length - 1)],
      age: rng.int(34, 62),
      rating,
      wagePerWeek: estimateStaffWage(rating),
      hireFee: estimateStaffHireFee(rating),
      specialty: meta.specialtyPool[idx % meta.specialtyPool.length],
    };
  });
}

export function generateStaffCandidates(
  seed: number,
  role: StaffRole,
  clubReputation: number,
  season: number,
  week: number
): StaffMember[] {
  const rng = new SeededRNG(seed + season * 733 + week * 29 + role.charCodeAt(0) * 19);
  const meta = STAFF_ROLE_META[role];
  const center = clamp(Math.round(8 + (clubReputation - 45) * 0.22), 8, 18);
  const tiers = [
    clamp(center - 2 + rng.int(-1, 1), 7, 16),
    clamp(center + rng.int(0, 1), 9, 18),
    clamp(center + 2 + rng.int(0, 2), 11, 20),
    clamp(center + 4 + rng.int(-1, 1), 13, 20),
  ];

  return tiers.map((rating, idx) => ({
    id: `cand-${role}-s${season}w${week}-${idx}`,
    role,
    name: `${STAFF_FIRST_NAMES[rng.int(0, STAFF_FIRST_NAMES.length - 1)]} ${STAFF_LAST_NAMES[rng.int(0, STAFF_LAST_NAMES.length - 1)]}`,
    nationality: STAFF_NATIONALITIES[rng.int(0, STAFF_NATIONALITIES.length - 1)],
    age: rng.int(33, 61),
    rating,
    wagePerWeek: estimateStaffWage(rating),
    hireFee: estimateStaffHireFee(rating),
    specialty: meta.specialtyPool[rng.int(0, meta.specialtyPool.length - 1)],
  }));
}

export interface StaffBonusSummary {
  assistantRating: number;
  coachRating: number;
  scoutRating: number;
  physioRating: number;
  growthMult: number; // ~0.88..1.34
  injuryRiskMult: number; // ~0.62..1.08
  extraRecoveryChance: number; // 0..0.42
  scoutRevealBonus: number; // +0..+30 pct per scout report
  moraleRecoveryBonus: number; // 0..2
  weeklyStaffWages: number;
}

export function getStaffBonusSummary(club: Club): StaffBonusSummary {
  const list = club.staff ?? [];
  const getRating = (role: StaffRole) => list.find((s) => s.role === role)?.rating ?? 10;

  const assistantRating = getRating('assistant');
  const coachRating = getRating('coach');
  const scoutRating = getRating('scout');
  const physioRating = getRating('physio');

  const growthMult = clamp(0.82 + (coachRating * 0.7 + assistantRating * 0.3) * 0.026, 0.85, 1.38);
  const injuryRiskMult = clamp(1.2 - physioRating * 0.029, 0.62, 1.08);
  const extraRecoveryChance = clamp((physioRating - 9) * 0.04, 0, 0.44);
  const scoutRevealBonus = clamp(Math.round((scoutRating - 9) * 3), 0, 32);
  const moraleRecoveryBonus = assistantRating >= 15 ? 2 : assistantRating >= 12 ? 1 : 0;
  const weeklyStaffWages = list.reduce((sum, s) => sum + s.wagePerWeek, 0);

  return {
    assistantRating,
    coachRating,
    scoutRating,
    physioRating,
    growthMult,
    injuryRiskMult,
    extraRecoveryChance,
    scoutRevealBonus,
    moraleRecoveryBonus,
    weeklyStaffWages,
  };
}

export function getExpectedSquadRole(player: ManagedPlayer, club: Club): SquadRole {
  const sorted = [...club.players].sort((a, b) => b.overall - a.overall);
  const rank = Math.max(0, sorted.findIndex((p) => p.id === player.id));
  if (player.age <= 19 && player.overall <= 60 && !player.isStarter) return 'youth';
  if (rank <= 2 && player.overall >= 64) return 'star';
  if (rank <= 10 || player.isStarter) return 'first_team';
  if (rank <= 16) return 'rotation';
  return 'squad';
}

export function computeContractDemand(player: ManagedPlayer, club: Club): ContractDemand {
  const expectedRole = getExpectedSquadRole(player, club);
  const rank = SQUAD_ROLE_META[expectedRole].rank;

  // Players can refuse to negotiate if talks recently collapsed or morale is awful
  if ((player.contractRefusedWeeks ?? 0) > 0) {
    return {
      playerId: player.id,
      desiredWage: roundTo(player.wagePerWeek * 1.18, 500),
      desiredBonus: roundTo(player.wagePerWeek * 10, 10_000),
      desiredYears: player.age >= 31 ? 1 : 3,
      desiredRole: expectedRole,
      minAcceptableWage: roundTo(player.wagePerWeek * 1.12, 500),
      minAcceptableRole: expectedRole,
      willingToSign: false,
      refusalReason: `Walked away from recent talks. Willing to talk again in ${player.contractRefusedWeeks} week${player.contractRefusedWeeks === 1 ? '' : 's'}.`,
    };
  }

  if (player.morale < 45) {
    return {
      playerId: player.id,
      desiredWage: roundTo(player.wagePerWeek * 1.25, 500),
      desiredBonus: roundTo(player.wagePerWeek * 14, 10_000),
      desiredYears: 2,
      desiredRole: expectedRole,
      minAcceptableWage: roundTo(player.wagePerWeek * 1.18, 500),
      minAcceptableRole: expectedRole,
      willingToSign: false,
      refusalReason: `${player.name} is unhappy right now (morale ${player.morale}%) and refuses to enter contract talks.`,
    };
  }

  // Desire scales with overall, age, morale, and potential
  const marketMult =
    player.age <= 22 && player.potential >= player.overall + 6
      ? 1.16
      : player.age >= 32
        ? 0.96
        : 1.09;
  const moraleAdj = player.morale >= 82 ? 0.96 : player.morale < 62 ? 1.08 : 1.0;
  const baseWage = Math.max(
    player.wagePerWeek,
    roundTo(1800 + Math.pow(Math.max(0, player.overall - 42), 1.85) * 72, 500)
  );
  const desiredWage = Math.max(
    1500,
    roundTo(baseWage * marketMult * moraleAdj, 500)
  );
  const minAcceptableWage = Math.max(
    1500,
    roundTo(desiredWage * (player.morale >= 80 ? 0.88 : 0.92), 500)
  );

  const desiredBonus = Math.max(
    15_000,
    roundTo(desiredWage * (expectedRole === 'star' ? 12 : expectedRole === 'first_team' ? 9 : 6), 5_000)
  );
  const desiredYears: 1 | 2 | 3 | 4 =
    player.age >= 32 ? 1 : player.age >= 29 ? 2 : player.age <= 22 ? 4 : 3;

  const minRoleRank = Math.max(0, rank - (player.age <= 21 ? 1 : 0));
  const minAcceptableRole = SQUAD_ROLE_ORDER[minRoleRank];

  return {
    playerId: player.id,
    desiredWage,
    desiredBonus,
    desiredYears,
    desiredRole: expectedRole,
    minAcceptableWage,
    minAcceptableRole,
    willingToSign: true,
  };
}

export function evaluateContractOffer(
  player: ManagedPlayer,
  demand: ContractDemand,
  offer: ContractOffer,
  round: number
): { status: 'accepted' | 'counter' | 'rejected'; message: string; counterOffer?: ContractOffer } {
  const offerRoleRank = SQUAD_ROLE_META[offer.role].rank;
  const desiredRoleRank = SQUAD_ROLE_META[demand.desiredRole].rank;
  const minRoleRank = SQUAD_ROLE_META[demand.minAcceptableRole].rank;

  // Higher bonus can slightly soften wage gap (every 4 weeks of wage in bonus ~= +2% perceived wage)
  const bonusLift = Math.min(0.12, (offer.signingBonus / Math.max(1000, demand.desiredWage)) * 0.008);
  const roleDiff = offerRoleRank - desiredRoleRank;
  const roleFactor = roleDiff >= 1 ? 1.07 : roleDiff === 0 ? 1.0 : roleDiff === -1 ? 0.9 : 0.72;
  const yearGap = Math.abs(offer.years - demand.desiredYears);
  const yearFactor = yearGap === 0 ? 1.0 : yearGap === 1 ? 0.97 : yearGap === 2 ? 0.93 : 0.88;

  const effectiveRatio = (offer.wagePerWeek / Math.max(1000, demand.desiredWage) + bonusLift) * roleFactor * yearFactor;

  // Unacceptable role promise for senior/star players
  if (offerRoleRank < minRoleRank && player.overall >= 65) {
    if (round >= 3) {
      return {
        status: 'rejected',
        message: `${player.name}'s agent broke off talks — unwilling to accept ${SQUAD_ROLE_META[offer.role].label}.`,
      };
    }
    return {
      status: 'counter',
      message: `${player.name} insists on at least ${SQUAD_ROLE_META[demand.minAcceptableRole].label} status to stay.`,
      counterOffer: {
        wagePerWeek: demand.desiredWage,
        signingBonus: demand.desiredBonus,
        years: demand.desiredYears,
        role: demand.desiredRole,
      },
    };
  }

  // Accepted!
  if (effectiveRatio >= 0.94 && offer.signingBonus >= demand.desiredBonus * 0.55) {
    return {
      status: 'accepted',
      message: `${player.name} accepted a ${offer.years}-year deal at €${Math.round(offer.wagePerWeek / 1000)}K/wk (${SQUAD_ROLE_META[offer.role].label}).`,
    };
  }

  // Insulting offer or ran out of patience -> rejected!
  if (effectiveRatio < 0.72 || round >= 3) {
    return {
      status: 'rejected',
      message:
        effectiveRatio < 0.72
          ? `${player.name}'s camp called the offer disrespectful and ended negotiations.`
          : `Talks broke down after 3 rounds. ${player.name} will revisit discussions later.`,
    };
  }

  // Otherwise counter slightly closer to middle
  const midWage = roundTo((demand.desiredWage * 0.65 + offer.wagePerWeek * 0.35), 500);
  const counterWage = Math.max(demand.minAcceptableWage, Math.min(demand.desiredWage, midWage));
  const counterBonus = roundTo((demand.desiredBonus * 0.65 + offer.signingBonus * 0.35), 5_000);

  return {
    status: 'counter',
    message:
      offer.signingBonus < demand.desiredBonus * 0.55
        ? `${player.name}'s agent wants a higher signing-on fee and slightly improved terms.`
        : `${player.name} is willing to negotiate, but countered closer to his valuation.`,
    counterOffer: {
      wagePerWeek: counterWage,
      signingBonus: Math.max(Math.round(demand.desiredBonus * 0.65), counterBonus),
      years: demand.desiredYears,
      role: offerRoleRank < desiredRoleRank ? demand.desiredRole : offer.role,
    },
  };
}
