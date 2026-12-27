import { clamp, SeededRNG } from '../engine/rng.ts';
import { FORMATIONS, resolvePitchZone } from '../engine/roles.ts';
import type { PlayerAttributes, PositionGroup, Squad, TeamTactic } from '../engine/types.ts';
import type {
  CareerState,
  Club,
  ClubAchievement,
  ClubFacilities,
  ClubHistoricalHonour,
  FinanceEntry,
  LeagueFixture,
  LeagueStanding,
  ManagedPlayer,
  NewsItem,
  SocialPost,
  TicketPriceTier,
  TrainingFocus,
  TrainingPlan,
  UserMatchResultPayload,
} from './types.ts';
import {
  computePlayerOverall,
  estimatePlayerValue,
  generateClubs,
  generateDoubleRoundRobinFixtures,
  generateTransferMarket,
  generateYouthProspect,
} from './worldGen.ts';

function cloneState(state: CareerState): CareerState {
  return {
    ...state,
    clubs: Object.fromEntries(
      Object.entries(state.clubs).map(([id, c]) => [
        id,
        {
          ...c,
          tactic: { ...c.tactic, assignments: c.tactic.assignments.map((a) => ({ ...a })) },
          players: c.players.map((p) => ({ ...p, attrs: { ...p.attrs } })),
        },
      ])
    ),
    fixtures: state.fixtures.map((f) => ({ ...f })),
    transferMarket: state.transferMarket.map((l) => ({
      ...l,
      player: { ...l.player, attrs: { ...l.player.attrs } },
    })),
    finances: state.finances.map((e) => ({ ...e })),
    news: state.news.map((n) => ({ ...n })),
    socialFeed: (state.socialFeed ?? []).map((p) => ({ ...p })),
    achievements: (state.achievements ?? []).map((a) => ({ ...a })),
    training: { ...state.training },
    seasonHistory: state.seasonHistory.map((h) => ({ ...h })),
    youthAcademy: (state.youthAcademy ?? []).map((p) => ({ ...p, attrs: { ...p.attrs } })),
  };
}

export function formatCurrency(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}€${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}€${Math.round(abs / 1_000)}K`;
  return `${sign}€${Math.round(abs)}`;
}

export function createNewCareer(userClubId: string, seed = 202601, managerName = 'Manager'): CareerState {
  const { clubs, clubOrder } = generateClubs(seed);
  const selectedId = clubs[userClubId] ? userClubId : clubOrder[0];
  const totalWeeks = (clubOrder.length - 1) * 2;
  const fixtures = generateDoubleRoundRobinFixtures(clubOrder, 1, seed);
  const transferMarket = generateTransferMarket(clubs, selectedId, seed, 1);
  const userClub = clubs[selectedId];

  const welcomeNews: NewsItem[] = [
    {
      id: `news-welcome-${seed}`,
      season: 1,
      week: 1,
      headline: `Appointed manager of ${userClub.name}`,
      detail: `The board targets a top-${userClub.boardTargetRank} finish this season. Initial transfer budget: ${formatCurrency(userClub.transferBudget)}.`,
      tone: 'positive',
    },
    {
      id: `news-market-${seed}`,
      season: 1,
      week: 1,
      headline: 'Transfer window open',
      detail: `${transferMarket.length} players are available on the market including quality free agents ready to sign immediately.`,
      tone: 'neutral',
    },
  ];

  const initialLedger: FinanceEntry[] = [
    {
      id: `fin-init-${seed}`,
      season: 1,
      week: 1,
      category: 'Sponsorship',
      description: 'Season opening board allocation',
      amount: userClub.transferBudget,
    },
  ];

  const initialSocial = generateInitialSocialFeed(userClub, managerName, seed);

  return {
    seed,
    managerName,
    userClubId: selectedId,
    season: 1,
    currentWeek: 1,
    totalWeeks,
    clubs,
    clubOrder,
    fixtures,
    transferMarket,
    finances: initialLedger,
    news: welcomeNews,
    socialFeed: initialSocial,
    achievements: [],
    training: { focus: 'balanced', intensity: 'normal' },
    seasonHistory: [],
    youthAcademy: generateAcademyPool(seed, 1, 1, userClub),
    youthCooldownWeeks: 0,
    boardFundsRequestedSeason: 0,
    teamTalkUsedWeek: 0,
    lastUpdatedAt: new Date().toISOString(),
  };
}

/**
 * Ensures older localStorage saves safely pick up new FM/FIFA Manager fields.
 */
export function normalizeCareer(raw: CareerState): CareerState {
  const clubs: Record<string, Club> = {};
  for (const [id, c] of Object.entries(raw.clubs)) {
    const wageTotal = c.players.reduce((s, p) => s + p.wagePerWeek, 0);
    const facBase = c.reputation >= 78 ? 3 : c.reputation >= 64 ? 2 : 1;
    clubs[id] = {
      ...c,
      wageBudgetPerWeek: c.wageBudgetPerWeek ?? Math.round((wageTotal * 1.25) / 1000) * 1000,
      ticketPriceTier: c.ticketPriceTier ?? 'standard',
      facilities: c.facilities ?? {
        training: facBase,
        youth: facBase,
        stadium: c.capacity >= 45000 ? 4 : c.capacity >= 36000 ? 3 : c.capacity >= 29000 ? 2 : 1,
        medical: facBase,
      },
      honours: c.honours ?? getClubHonours(c),
    };
  }
  const userClub = clubs[raw.userClubId];
  return {
    ...raw,
    clubs,
    socialFeed:
      raw.socialFeed && raw.socialFeed.length > 0
        ? raw.socialFeed
        : userClub
          ? generateInitialSocialFeed(userClub, raw.managerName, raw.seed)
          : [],
    achievements: raw.achievements ?? [],
    youthAcademy:
      raw.youthAcademy && raw.youthAcademy.length > 0
        ? raw.youthAcademy
        : userClub
          ? generateAcademyPool(raw.seed, raw.season, raw.currentWeek, userClub)
          : [],
    boardFundsRequestedSeason: raw.boardFundsRequestedSeason ?? 0,
    teamTalkUsedWeek: raw.teamTalkUsedWeek ?? 0,
  };
}

/**
 * FM-style realistic fixture date label (Season 1 starts Sat 15 Aug 2026).
 */
export function getFixtureDateLabel(season: number, week: number): { short: string; full: string } {
  const start = new Date(2026 + (season - 1), 7, 15 + (week - 1) * 7);
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dName = days[start.getDay()];
  const day = start.getDate();
  const mon = months[start.getMonth()];
  const yr = start.getFullYear();
  return {
    short: `${day} ${mon}`,
    full: `${dName} ${day} ${mon} ${yr}`,
  };
}

export function getClubHonours(club: Club): ClubHistoricalHonour[] {
  if (club.honours && club.honours.length > 0) return club.honours;
  const rep = club.reputation;
  const titles = rep >= 82 ? 5 : rep >= 76 ? 3 : rep >= 70 ? 2 : rep >= 62 ? 1 : 0;
  const cups = rep >= 78 ? 6 : rep >= 68 ? 3 : rep >= 58 ? 2 : 1;
  const shield = rep >= 75 ? 4 : rep >= 64 ? 1 : 0;
  const list: ClubHistoricalHonour[] = [];
  if (titles > 0) list.push({ label: 'Premier Division Title', count: titles, lastYear: 2025 - (85 - Math.min(85, rep)) });
  if (cups > 0) list.push({ label: 'Domestic Cup', count: cups, lastYear: 2024 - (Math.abs(club.name.length - 10) % 7) });
  if (shield > 0) list.push({ label: 'Super Cup', count: shield, lastYear: 2023 - (club.capacity % 5) });
  return list;
}

function generateInitialSocialFeed(club: Club, managerName: string, seed: number): SocialPost[] {
  const tag = club.shortName;
  return [
    {
      id: `soc-init-1-${seed}`,
      season: 1,
      week: 1,
      author: `${club.name} Daily`,
      handle: `@${tag}Daily`,
      role: 'Fan',
      category: 'club',
      sentiment: 'positive',
      body: `Welcome to ${club.stadium}, ${managerName}! Big expectations around ${club.name} this year — let's push for top ${club.boardTargetRank}. #${tag}`,
      likes: 1420,
      reposts: 286,
      isUserClub: true,
    },
    {
      id: `soc-init-2-${seed}`,
      season: 1,
      week: 1,
      author: 'Premier Pulse',
      handle: '@PremierPulse',
      role: 'Journalist',
      category: 'league',
      sentiment: 'neutral',
      body: `The new Premier Division campaign kicks off Sat 15 Aug. Transfer window is open and several clubs are already hunting for U21 prospects.`,
      likes: 892,
      reposts: 164,
      isUserClub: false,
    },
    {
      id: `soc-init-3-${seed}`,
      season: 1,
      week: 1,
      author: 'Terrace Tactics',
      handle: '@TerraceTactics',
      role: 'Stats',
      category: 'club',
      sentiment: 'neutral',
      body: `Curious to see if ${managerName} sticks with ${club.defaultFormation} or tweaks the tactical shape before Matchweek 1.`,
      likes: 418,
      reposts: 53,
      isUserClub: true,
    },
  ];
}

export const TICKET_TIERS: Record<
  TicketPriceTier,
  { label: string; price: number; fillMin: number; fillMax: number; desc: string }
> = {
  budget: {
    label: 'Budget',
    price: 18,
    fillMin: 0.9,
    fillMax: 0.99,
    desc: 'Packed stadium & higher morale boost',
  },
  standard: {
    label: 'Standard',
    price: 26,
    fillMin: 0.78,
    fillMax: 0.93,
    desc: 'Balanced crowd turnout and matchday revenue',
  },
  premium: {
    label: 'Premium',
    price: 38,
    fillMin: 0.62,
    fillMax: 0.79,
    desc: 'Higher yield per seat, softer crowd fill',
  },
};

export interface ClubFinanceProjection {
  weeklyMatchdayAvg: number; // amortized over home/away (50% of home gate)
  weeklyTvRights: number;
  weeklySponsorship: number;
  weeklyMerchandise: number;
  weeklyTotalIncome: number;
  weeklyWages: number;
  weeklyStaffAndAcademy: number;
  weeklyTotalExpenses: number;
  weeklyNet: number;
  expectedHomeGate: number;
  expectedAttendance: number;
}

export function getClubWeeklyFinanceProjection(club: Club): ClubFinanceProjection {
  const tier = TICKET_TIERS[club.ticketPriceTier ?? 'standard'];
  const avgFill = (tier.fillMin + tier.fillMax) / 2;
  const expectedAttendance = Math.round(club.capacity * avgFill);
  const expectedHomeGate = Math.round((expectedAttendance * tier.price) / 1000) * 1000;
  const weeklyMatchdayAvg = Math.round(expectedHomeGate / 2);

  const weeklyTvRights = Math.round((club.reputation * 3100) / 1000) * 1000;
  const weeklySponsorship = club.weeklySponsorIncome;
  const weeklyMerchandise = Math.round((club.reputation * 1650 + (club.facilities?.stadium ?? 2) * 14000) / 1000) * 1000;
  const weeklyTotalIncome = weeklyMatchdayAvg + weeklyTvRights + weeklySponsorship + weeklyMerchandise;

  const weeklyWages = getWeeklyWageBill(club);
  const facSum =
    (club.facilities?.training ?? 2) +
    (club.facilities?.youth ?? 2) +
    (club.facilities?.stadium ?? 2) +
    (club.facilities?.medical ?? 2);
  const weeklyStaffAndAcademy = Math.round((facSum * 24000 + 35000) / 1000) * 1000;
  const weeklyTotalExpenses = weeklyWages + weeklyStaffAndAcademy;

  return {
    weeklyMatchdayAvg,
    weeklyTvRights,
    weeklySponsorship,
    weeklyMerchandise,
    weeklyTotalIncome,
    weeklyWages,
    weeklyStaffAndAcademy,
    weeklyTotalExpenses,
    weeklyNet: weeklyTotalIncome - weeklyTotalExpenses,
    expectedHomeGate,
    expectedAttendance,
  };
}

export const FACILITY_META: Record<
  keyof ClubFacilities,
  { label: string; shortEffect: string; baseCost: number }
> = {
  training: {
    label: 'Training Ground',
    shortEffect: 'Boosts weekly player growth rate',
    baseCost: 5500000,
  },
  youth: {
    label: 'Youth Academy',
    shortEffect: 'Raises prospect potential & lowers cooldown',
    baseCost: 4800000,
  },
  stadium: {
    label: 'Stadium Expansion',
    shortEffect: '+4,500 seats for bigger matchday revenue',
    baseCost: 9000000,
  },
  medical: {
    label: 'Medical Center',
    shortEffect: 'Faster injury recovery & lower injury risk',
    baseCost: 4200000,
  },
};

export function getFacilityUpgradeCost(key: keyof ClubFacilities, currentLevel: number): number {
  const meta = FACILITY_META[key];
  return Math.round((meta.baseCost * (1 + (currentLevel - 1) * 0.65)) / 500000) * 500000;
}

/**
 * Ensures the club has exactly 11 healthy/best starters in slots 0..10
 * and syncs `club.tactic.assignments` to match starter IDs.
 */
export function ensureClubLineupAndTactic(club: Club): void {
  const starters = club.players
    .filter((p) => p.isStarter && p.starterSlot >= 0 && p.starterSlot < 11)
    .sort((a, b) => a.starterSlot - b.starterSlot);

  if (starters.length !== 11) {
    // Auto-pick best XI: 1 GK + 10 outfield by overall
    const sortedGK = club.players.filter((p) => p.positionGroup === 'GK').sort((a, b) => b.overall - a.overall);
    const sortedOut = club.players.filter((p) => p.positionGroup !== 'GK').sort((a, b) => b.overall - a.overall);
    for (const p of club.players) {
      p.isStarter = false;
      p.starterSlot = -1;
    }
    const chosen: ManagedPlayer[] = [];
    if (sortedGK[0]) chosen.push(sortedGK[0]);
    for (const p of sortedOut) {
      if (chosen.length >= 11) break;
      chosen.push(p);
    }
    // Fallback if somehow still short
    for (const p of club.players) {
      if (chosen.length >= 11) break;
      if (!chosen.includes(p)) chosen.push(p);
    }
    chosen.forEach((p, idx) => {
      p.isStarter = true;
      p.starterSlot = idx;
    });
  }

  const ordered = club.players
    .filter((p) => p.isStarter)
    .sort((a, b) => a.starterSlot - b.starterSlot);
  const slots = FORMATIONS[club.tactic.formation];

  club.tactic.assignments = slots.map((slot, i) => {
    const prev = club.tactic.assignments[i];
    const next: Club['tactic']['assignments'][number] = {
      slotIndex: i,
      playerId: ordered[i]?.id ?? club.players[0].id,
      role: prev?.role ?? slot.defaultRole,
      duty: prev?.duty ?? slot.defaultDuty,
    };
    if (i > 0 && prev?.xFrac !== undefined) next.xFrac = prev.xFrac;
    if (i > 0 && prev?.yFrac !== undefined) next.yFrac = prev.yFrac;
    if (i > 0 && prev?.positionLabel !== undefined) next.positionLabel = prev.positionLabel;
    return next;
  });
}

/**
 * Converts a Club's active Starting XI into a `Squad` object directly consumable by `MatchSimulation`.
 */
export function buildEngineSquad(club: Club): Squad {
  ensureClubLineupAndTactic(club);
  const ordered = club.players
    .filter((p) => p.isStarter)
    .sort((a, b) => a.starterSlot - b.starterSlot)
    .slice(0, 11);

  return {
    id: club.id,
    name: club.name,
    shortName: club.shortName,
    primaryColor: club.primaryColor,
    secondaryColor: club.secondaryColor,
    gkColor: club.gkColor,
    players: ordered.map((mp) => {
      // Scale physical stamina/pace slightly when fatigued or carrying minor knock
      const fatigueFactor = clamp(0.76 + (mp.fitness / 100) * 0.24, 0.72, 1.0);
      const moraleBonus = Math.round((mp.morale - 70) * 0.08);
      const scaledAttrs: PlayerAttributes = {
        ...mp.attrs,
        pace: clamp(Math.round(mp.attrs.pace * fatigueFactor), 20, 96),
        acceleration: clamp(Math.round(mp.attrs.acceleration * fatigueFactor), 20, 96),
        stamina: clamp(Math.round(mp.attrs.stamina * fatigueFactor), 20, 96),
        composure: clamp(mp.attrs.composure + moraleBonus, 20, 96),
        finishing: clamp(mp.attrs.finishing + moraleBonus, 20, 96),
      };
      return {
        id: mp.id,
        number: mp.number,
        name: mp.name,
        positionGroup: mp.positionGroup,
        defaultRole: mp.defaultRole,
        attrs: scaledAttrs,
      };
    }),
  };
}

export function computeLeagueTable(state: CareerState): LeagueStanding[] {
  const map: Record<string, LeagueStanding> = {};
  for (const id of state.clubOrder) {
    const c = state.clubs[id];
    map[id] = {
      clubId: id,
      clubName: c.name,
      shortName: c.shortName,
      primaryColor: c.primaryColor,
      pos: 1,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      pts: 0,
      form: [],
    };
  }

  const playedFixtures = state.fixtures
    .filter((f) => f.played)
    .sort((a, b) => a.week - b.week);

  for (const f of playedFixtures) {
    const h = map[f.homeClubId];
    const a = map[f.awayClubId];
    if (!h || !a) continue;
    h.played += 1;
    a.played += 1;
    h.gf += f.homeGoals;
    h.ga += f.awayGoals;
    a.gf += f.awayGoals;
    a.ga += f.homeGoals;

    if (f.homeGoals > f.awayGoals) {
      h.won += 1; h.pts += 3; h.form.push('W');
      a.lost += 1; a.form.push('L');
    } else if (f.homeGoals < f.awayGoals) {
      a.won += 1; a.pts += 3; a.form.push('W');
      h.lost += 1; h.form.push('L');
    } else {
      h.drawn += 1; h.pts += 1; h.form.push('D');
      a.drawn += 1; a.pts += 1; a.form.push('D');
    }
  }

  const table = Object.values(map).map((row) => ({
    ...row,
    gd: row.gf - row.ga,
    form: row.form.slice(-5),
  }));

  table.sort((a, b) => {
    if (b.pts !== a.pts) return b.pts - a.pts;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.clubName.localeCompare(b.clubName);
  });

  table.forEach((row, idx) => {
    row.pos = idx + 1;
  });

  return table;
}

export function getWeeklyWageBill(club: Club): number {
  return club.players.reduce((sum, p) => sum + p.wagePerWeek, 0);
}

export function getUserNextFixture(state: CareerState): LeagueFixture | null {
  if (state.currentWeek > state.totalWeeks) return null;
  return (
    state.fixtures.find(
      (f) =>
        f.week === state.currentWeek &&
        !f.played &&
        (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
    ) ?? null
  );
}

function samplePoisson(lambda: number, rng: SeededRNG): number {
  const L = Math.exp(-Math.max(0.05, lambda));
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= rng.next();
  } while (p > L && k < 12);
  return k - 1;
}

function getLineRating(club: Club, group: 'GK' | 'DEF' | 'MID' | 'FWD'): number {
  const starters = club.players.filter((p) => p.isStarter && p.positionGroup === group);
  if (starters.length === 0) {
    const anyStarters = club.players.filter((p) => p.isStarter);
    return anyStarters.reduce((s, p) => s + p.overall, 0) / Math.max(1, anyStarters.length);
  }
  const sum = starters.reduce((acc, p) => {
    const fitMod = 0.86 + (p.fitness / 100) * 0.14;
    const morMod = 0.94 + (p.morale / 100) * 0.1;
    return acc + p.overall * fitMod * morMod;
  }, 0);
  return sum / starters.length;
}

function getMentalityAttackBoost(m: TeamTactic['mentality']): { att: number; def: number } {
  if (m === 'attacking') return { att: 0.24, def: -0.2 };
  if (m === 'positive') return { att: 0.12, def: -0.08 };
  if (m === 'cautious') return { att: -0.1, def: 0.1 };
  if (m === 'very_cautious') return { att: -0.2, def: 0.18 };
  return { att: 0, def: 0 };
}

/**
 * Fast deterministic match resolver (<1ms) driven directly by each club's active Starting XI
 * attributes, fitness, morale, home advantage, and tactical mentality.
 * Used for background league fixtures and Quick Sim Week; live matchdays run directly
 * inside the real 3D/2D MatchSimulation Web Worker.
 */
export function simulateFixtureWithEngine(
  fixture: LeagueFixture,
  homeClub: Club,
  awayClub: Club
): UserMatchResultPayload {
  const rng = new SeededRNG(fixture.seed);

  const hAtt = getLineRating(homeClub, 'FWD') * 0.58 + getLineRating(homeClub, 'MID') * 0.42;
  const hDef = getLineRating(homeClub, 'DEF') * 0.62 + getLineRating(homeClub, 'GK') * 0.38;
  const aAtt = getLineRating(awayClub, 'FWD') * 0.58 + getLineRating(awayClub, 'MID') * 0.42;
  const aDef = getLineRating(awayClub, 'DEF') * 0.62 + getLineRating(awayClub, 'GK') * 0.38;

  const hMid = getLineRating(homeClub, 'MID');
  const aMid = getLineRating(awayClub, 'MID');
  const hMent = getMentalityAttackBoost(homeClub.tactic.mentality);
  const aMent = getMentalityAttackBoost(awayClub.tactic.mentality);

  const homeAdv = 0.26;
  const hLambda = clamp(1.38 + (hAtt - aDef) * 0.068 + homeAdv + hMent.att - aMent.def, 0.35, 3.6);
  const aLambda = clamp(1.12 + (aAtt - hDef) * 0.068 + aMent.att - hMent.def, 0.25, 3.2);

  const homeGoals = samplePoisson(hLambda, rng);
  const awayGoals = samplePoisson(aLambda, rng);

  const possBase = 50 + (hMid - aMid) * 0.65 + (homeClub.tactic.passingDirectness < awayClub.tactic.passingDirectness ? 2.5 : -1.5) + rng.range(-4.5, 4.5);
  const homePossession = clamp(Math.round(possBase), 34, 68);
  const homeXG = Number(clamp(hLambda * rng.range(0.76, 1.28), 0.18, 4.2).toFixed(2));
  const awayXG = Number(clamp(aLambda * rng.range(0.76, 1.28), 0.15, 3.9).toFixed(2));
  const homeShots = Math.max(homeGoals + 2, Math.round(homeXG * rng.range(6.5, 9.5) + rng.range(1, 5)));
  const awayShots = Math.max(awayGoals + 2, Math.round(awayXG * rng.range(6.5, 9.5) + rng.range(1, 5)));

  return {
    fixtureId: fixture.id,
    homeGoals,
    awayGoals,
    homeXG,
    awayXG,
    homeShots,
    awayShots,
    homePossession,
  };
}

function applyTrainingAndRecovery(
  club: Club,
  plan: TrainingPlan,
  isUserClub: boolean,
  rng: SeededRNG,
  newsOut: NewsItem[],
  season: number,
  week: number,
  playedMatch: boolean
): void {
  const intensityMod = plan.intensity === 'intense' ? 1.55 : plan.intensity === 'light' ? 0.65 : 1.0;
  const fatigueDelta =
    plan.focus === 'recovery'
      ? 14
      : plan.intensity === 'intense'
        ? -7
        : plan.intensity === 'light'
          ? 7
          : 1;

  const focusAttrs: Record<TrainingPlan['focus'], Array<keyof PlayerAttributes>> = {
    balanced: ['passing', 'decisions', 'stamina', 'positioning', 'finishing'],
    attacking: ['finishing', 'offTheBall', 'dribbling', 'composure', 'crossing'],
    defending: ['tackling', 'positioning', 'heading', 'anticipation', 'strength'],
    possession: ['passing', 'vision', 'technique', 'decisions', 'composure'],
    physical: ['pace', 'acceleration', 'stamina', 'strength', 'workRate'],
    recovery: [],
  };

  const medicalLv = club.facilities?.medical ?? 2;
  const trainingLv = club.facilities?.training ?? 2;
  const growthFacilityMult = 0.85 + trainingLv * 0.14;
  const injuryFacilityMult = clamp(1.18 - medicalLv * 0.13, 0.52, 1.05);

  for (const p of club.players) {
    // Contract tick
    if (p.contractWeeks > 0) p.contractWeeks = Math.max(0, p.contractWeeks - 1);

    // Injury recovery (medical center can shave an extra week!)
    if (p.injuryWeeks > 0) {
      const recoveryStep = medicalLv >= 4 && rng.chance(0.35) ? 2 : 1;
      p.injuryWeeks = Math.max(0, p.injuryWeeks - recoveryStep);
      p.fitness = clamp(p.fitness + 10 + medicalLv * 2, 40, 100);
      if (p.injuryWeeks === 0 && isUserClub) {
        newsOut.unshift({
          id: `news-fit-${p.id}-s${season}w${week}`,
          season,
          week,
          headline: `${p.name} returns to full training`,
          detail: 'Medical team cleared the player for matchday selection.',
          tone: 'positive',
        });
      }
      continue;
    }

    // Match fatigue vs bench recovery
    if (playedMatch && p.isStarter) {
      p.fitness = clamp(p.fitness - rng.int(10, 16) + fatigueDelta + Math.floor((medicalLv - 1) * 0.8), 42, 100);
      p.appearances += 1;
    } else {
      p.fitness = clamp(p.fitness + 11 + fatigueDelta + Math.floor((medicalLv - 1) * 0.6), 45, 100);
    }

    // Training growth (younger players + upgraded training ground develop faster!)
    const ageRate = p.age <= 21 ? 0.34 : p.age <= 25 ? 0.18 : p.age <= 28 ? 0.08 : 0.0;
    const headroom = Math.max(0, p.potential - p.overall);
    if (plan.focus !== 'recovery' && headroom > 0 && ageRate > 0) {
      const chance = clamp(ageRate * intensityMod * growthFacilityMult * (headroom / 8), 0, 0.62);
      if (rng.chance(chance)) {
        const pool = focusAttrs[plan.focus];
        const key = pool[rng.int(0, pool.length - 1)];
        const oldOvr = p.overall;
        p.attrs[key] = clamp(p.attrs[key] + 1, 20, 96);
        const newOvr = computePlayerOverall(p.attrs, p.positionGroup);
        if (newOvr > oldOvr) {
          p.overall = newOvr;
          p.seasonGrowth += newOvr - oldOvr;
          p.value = estimatePlayerValue(p.overall, p.age);
          if (isUserClub && p.seasonGrowth >= 1) {
            newsOut.unshift({
              id: `news-grw-${p.id}-s${season}w${week}`,
              season,
              week,
              headline: `${p.name} improved to ${p.overall} OVR`,
              detail: `Weekly ${plan.focus} training lifted ${key} and overall readiness.`,
              tone: 'positive',
            });
          }
        }
      }
    }

    // Minor injury risk (reduced by Medical Center upgrades)
    if (isUserClub && plan.focus !== 'recovery') {
      const risk = (plan.intensity === 'intense' ? 0.022 : 0.008) * injuryFacilityMult * (p.fitness < 65 ? 2.2 : 1.0);
      if (rng.chance(risk)) {
        const wks = rng.int(1, 3);
        p.injuryWeeks = wks;
        newsOut.unshift({
          id: `news-inj-${p.id}-s${season}w${week}`,
          season,
          week,
          headline: `${p.name} sidelined for ${wks} week${wks > 1 ? 's' : ''}`,
          detail: 'Minor muscular strain sustained during training. Rotate squad or switch to recovery.',
          tone: 'warning',
        });
      }
    }
  }
}

export function advanceMatchweek(
  prevState: CareerState,
  userResult?: UserMatchResultPayload
): CareerState {
  const state = cloneState(prevState);
  if (state.currentWeek > state.totalWeeks) return state;

  const week = state.currentWeek;
  const rng = new SeededRNG(state.seed + state.season * 1009 + week * 97);
  const weekFixtures = state.fixtures.filter((f) => f.week === week && !f.played);
  const newNews: NewsItem[] = [];

  for (const fixture of weekFixtures) {
    const home = state.clubs[fixture.homeClubId];
    const away = state.clubs[fixture.awayClubId];
    const isUserMatch = fixture.homeClubId === state.userClubId || fixture.awayClubId === state.userClubId;

    const result =
      isUserMatch && userResult && userResult.fixtureId === fixture.id
        ? userResult
        : simulateFixtureWithEngine(fixture, home, away);

    fixture.played = true;
    fixture.homeGoals = result.homeGoals;
    fixture.awayGoals = result.awayGoals;
    fixture.stats = {
      homeXG: result.homeXG,
      awayXG: result.awayXG,
      homeShots: result.homeShots,
      awayShots: result.awayShots,
      homePossession: result.homePossession,
    };

    // Attribute goals realistically to attacking starters
    const creditGoals = (club: Club, goals: number) => {
      if (goals <= 0) return;
      const scorers = club.players.filter((p) => p.isStarter && p.positionGroup !== 'GK');
      for (let g = 0; g < goals; g++) {
        const fwds = scorers.filter((p) => p.positionGroup === 'FWD');
        const pool = fwds.length > 0 && rng.chance(0.68) ? fwds : scorers;
        const pick = pool[rng.int(0, Math.max(0, pool.length - 1))];
        if (pick) pick.seasonGoals += 1;
      }
    };
    creditGoals(home, result.homeGoals);
    creditGoals(away, result.awayGoals);

    // Clean sheets
    if (result.awayGoals === 0) {
      const hgk = home.players.find((p) => p.isStarter && p.positionGroup === 'GK');
      if (hgk) hgk.seasonCleanSheets += 1;
    }
    if (result.homeGoals === 0) {
      const agk = away.players.find((p) => p.isStarter && p.positionGroup === 'GK');
      if (agk) agk.seasonCleanSheets += 1;
    }

    // Morale update
    const adjustMorale = (club: Club, delta: number) => {
      for (const p of club.players) {
        p.morale = clamp(p.morale + delta, 35, 98);
      }
    };
    if (result.homeGoals > result.awayGoals) {
      adjustMorale(home, 4); adjustMorale(away, -3);
    } else if (result.homeGoals < result.awayGoals) {
      adjustMorale(away, 4); adjustMorale(home, -3);
    } else {
      adjustMorale(home, 1); adjustMorale(away, 1);
    }

    if (isUserMatch) {
      const userWon =
        (fixture.homeClubId === state.userClubId && result.homeGoals > result.awayGoals) ||
        (fixture.awayClubId === state.userClubId && result.awayGoals > result.homeGoals);
      const userLost =
        (fixture.homeClubId === state.userClubId && result.homeGoals < result.awayGoals) ||
        (fixture.awayClubId === state.userClubId && result.awayGoals < result.homeGoals);
      newNews.unshift({
        id: `news-res-${fixture.id}`,
        season: state.season,
        week,
        headline: `${home.shortName} ${result.homeGoals}–${result.awayGoals} ${away.shortName}`,
        detail: `Week ${week} full-time · xG ${result.homeXG.toFixed(2)}–${result.awayXG.toFixed(2)} · Shots ${result.homeShots}–${result.awayShots}.`,
        tone: userWon ? 'positive' : userLost ? 'warning' : 'neutral',
      });

      // Home matchday gate receipts (elastic to ticket price tier!)
      if (fixture.homeClubId === state.userClubId) {
        const tier = TICKET_TIERS[home.ticketPriceTier ?? 'standard'];
        const attendance = Math.round(home.capacity * rng.range(tier.fillMin, tier.fillMax));
        const gateIncome = Math.round((attendance * tier.price) / 1000) * 1000;
        home.cash += gateIncome;
        home.transferBudget += Math.round(gateIncome * 0.45);
        state.finances.unshift({
          id: `fin-gate-s${state.season}w${week}`,
          season: state.season,
          week,
          category: 'Matchday',
          description: `Gate receipts vs ${away.name} (${attendance.toLocaleString()} fans @ €${tier.price})`,
          amount: gateIncome,
        });
      }
    }
  }

  // Itemized weekly income & expenses for user club
  const userClub = state.clubs[state.userClubId];
  const proj = getClubWeeklyFinanceProjection(userClub);
  const netNoGate =
    proj.weeklyTvRights +
    proj.weeklySponsorship +
    proj.weeklyMerchandise -
    proj.weeklyWages -
    proj.weeklyStaffAndAcademy;

  userClub.cash += netNoGate;
  if (netNoGate > 0) {
    userClub.transferBudget += Math.round(netNoGate * 0.25);
  }

  state.finances.unshift(
    {
      id: `fin-tv-s${state.season}w${week}`,
      season: state.season,
      week,
      category: 'TV Rights',
      description: `Premier Division broadcast distribution`,
      amount: proj.weeklyTvRights,
    },
    {
      id: `fin-spn-s${state.season}w${week}`,
      season: state.season,
      week,
      category: 'Sponsorship',
      description: `Kit & commercial partner income`,
      amount: proj.weeklySponsorship,
    },
    {
      id: `fin-mer-s${state.season}w${week}`,
      season: state.season,
      week,
      category: 'Merchandise',
      description: `Club shop & shirt sales`,
      amount: proj.weeklyMerchandise,
    },
    {
      id: `fin-wag-s${state.season}w${week}`,
      season: state.season,
      week,
      category: 'Wages',
      description: `Squad payroll (${userClub.players.length} players)`,
      amount: -proj.weeklyWages,
    },
    {
      id: `fin-stf-s${state.season}w${week}`,
      season: state.season,
      week,
      category: 'Staff & Academy',
      description: `Coaches, scouting & facility upkeep`,
      amount: -proj.weeklyStaffAndAcademy,
    }
  );
  state.finances = state.finances.slice(0, 120);

  // Training, fatigue, injuries & attribute development across all clubs
  for (const id of state.clubOrder) {
    const club = state.clubs[id];
    const plan: TrainingPlan = id === state.userClubId ? state.training : { focus: 'balanced', intensity: 'normal' };
    applyTrainingAndRecovery(club, plan, id === state.userClubId, rng, newNews, state.season, week, true);
  }

  // Weekly Youth Academy progression: U19 matches, mentoring, scouting reveal & growth
  advanceYouthAcademyWeek(state, rng, newNews, week);

  if (state.youthCooldownWeeks > 0) state.youthCooldownWeeks -= 1;
  state.currentWeek += 1;

  // End of season summary
  if (state.currentWeek > state.totalWeeks) {
    const table = computeLeagueTable(state);
    const champion = table[0];
    const userRow = table.find((r) => r.clubId === state.userClubId)!;
    const prize = Math.max(2000000, (13 - userRow.pos) * 2800000);
    userClub.cash += prize;
    userClub.transferBudget += Math.round(prize * 0.65);

    state.finances.unshift({
      id: `fin-prize-s${state.season}`,
      season: state.season,
      week: state.totalWeeks,
      category: 'Prize Money',
      description: `Season ${state.season} finish #${userRow.pos} league payout`,
      amount: prize,
    });

    state.seasonHistory.unshift({
      season: state.season,
      championClubId: champion.clubId,
      championName: champion.clubName,
      userClubPos: userRow.pos,
      userClubPoints: userRow.pts,
      userClubGF: userRow.gf,
      userClubGA: userRow.ga,
      prizeMoney: prize,
    });

    newNews.unshift({
      id: `news-end-s${state.season}`,
      season: state.season,
      week: state.totalWeeks,
      headline: `Season ${state.season} complete — Finished #${userRow.pos}`,
      detail: `${champion.clubName} lifted the title (${champion.pts} pts). You earned ${formatCurrency(prize)} in league prize money.`,
      tone: userRow.pos <= userClub.boardTargetRank ? 'positive' : 'warning',
    });

    if (userRow.pos === 1) {
      const existing = userClub.honours ?? getClubHonours(userClub);
      const tIdx = existing.findIndex((h) => h.label === 'Premier Division Title');
      const yr = 2026 + state.season;
      if (tIdx >= 0) existing[tIdx] = { ...existing[tIdx], count: existing[tIdx].count + 1, lastYear: yr };
      else existing.unshift({ label: 'Premier Division Title', count: 1, lastYear: yr });
      userClub.honours = existing;
    }
  }

  // Generate lively FM-style social media reactions for this matchweek
  const wkPosts: SocialPost[] = [];
  const userFixture = weekFixtures.find(
    (f) => f.homeClubId === state.userClubId || f.awayClubId === state.userClubId
  );
  if (userFixture) {
    const hClub = state.clubs[userFixture.homeClubId];
    const aClub = state.clubs[userFixture.awayClubId];
    const isHome = userFixture.homeClubId === state.userClubId;
    const uGoals = isHome ? userFixture.homeGoals : userFixture.awayGoals;
    const oGoals = isHome ? userFixture.awayGoals : userFixture.homeGoals;
    const opp = isHome ? aClub : hClub;
    const won = uGoals > oGoals;
    const drew = uGoals === oGoals;
    const margin = uGoals - oGoals;
    const tag = userClub.shortName;

    wkPosts.push({
      id: `soc-res-s${state.season}w${week}`,
      season: state.season,
      week,
      author: `${userClub.name} Daily`,
      handle: `@${tag}Daily`,
      role: 'Fan',
      category: 'match',
      sentiment: won ? 'positive' : drew ? 'neutral' : 'negative',
      body: won
        ? margin >= 3
          ? `Statement win! ${hClub.shortName} ${userFixture.homeGoals}–${userFixture.awayGoals} ${aClub.shortName}. Pure dominance from ${state.managerName}'s side today! #${tag}`
          : `Huge three points against ${opp.name} (${userFixture.homeGoals}–${userFixture.awayGoals}). Love the fight from the lads! #${tag}`
        : drew
          ? `Shared the points vs ${opp.name} (${userFixture.homeGoals}–${userFixture.awayGoals}). Plenty to build on heading into next week.`
          : `Tough defeat against ${opp.name} (${userFixture.homeGoals}–${userFixture.awayGoals}). Time to tweak the tactics and bounce back. #${tag}`,
      likes: rng.int(won ? 900 : 140, won ? 3600 : 780),
      reposts: rng.int(won ? 180 : 30, won ? 920 : 190),
      isUserClub: true,
    });

    if (userFixture.stats) {
      const uXG = isHome ? userFixture.stats.homeXG : userFixture.stats.awayXG;
      const oXG = isHome ? userFixture.stats.awayXG : userFixture.stats.homeXG;
      wkPosts.push({
        id: `soc-xg-s${state.season}w${week}`,
        season: state.season,
        week,
        author: 'Expected Goals Desk',
        handle: '@xGDesk',
        role: 'Stats',
        category: 'match',
        sentiment: uXG >= oXG ? 'positive' : 'negative',
        body: `FT xG: ${hClub.shortName} ${userFixture.stats.homeXG.toFixed(2)} – ${userFixture.stats.awayXG.toFixed(2)} ${aClub.shortName}. Possession: ${userFixture.stats.homePossession}% / ${100 - userFixture.stats.homePossession}%.`,
        likes: rng.int(210, 1150),
        reposts: rng.int(40, 260),
        isUserClub: true,
      });
    }
  }

  // League roundup post from another match this week
  const otherFixture = weekFixtures.find(
    (f) => f.homeClubId !== state.userClubId && f.awayClubId !== state.userClubId
  );
  if (otherFixture) {
    const oh = state.clubs[otherFixture.homeClubId];
    const oa = state.clubs[otherFixture.awayClubId];
    const tableNow = computeLeagueTable(state);
    wkPosts.push({
      id: `soc-lg-s${state.season}w${week}`,
      season: state.season,
      week,
      author: 'Premier Pulse',
      handle: '@PremierPulse',
      role: 'Journalist',
      category: 'league',
      sentiment: 'neutral',
      body: `Around the league: ${oh.name} ${otherFixture.homeGoals}–${otherFixture.awayGoals} ${oa.name}. ${tableNow[0].clubName} currently top the table on ${tableNow[0].pts} pts.`,
      likes: rng.int(310, 1480),
      reposts: rng.int(55, 310),
      isUserClub: false,
    });
  }

  state.socialFeed = [...wkPosts, ...(state.socialFeed ?? [])].slice(0, 80);
  state.achievements = evaluateAchievements(state, week);

  state.news = [...newNews, ...state.news].slice(0, 30);
  state.lastUpdatedAt = new Date().toISOString();
  return state;
}

/**
 * FM-style "Sim to Date": simulates all matchweeks strictly BEFORE targetWeek
 * so you arrive ready on targetWeek's matchday (or pass inclusive=true to play through it).
 */
export function simulateToWeek(
  prevState: CareerState,
  targetWeek: number,
  inclusive = false
): CareerState {
  let s = prevState;
  const limit = inclusive ? Math.min(targetWeek, s.totalWeeks) : Math.min(targetWeek - 1, s.totalWeeks);
  let guard = 0;
  while (s.currentWeek <= limit && s.currentWeek <= s.totalWeeks && guard < 30) {
    s = advanceMatchweek(s);
    guard += 1;
  }
  return s;
}

function evaluateAchievements(state: CareerState, week: number): ClubAchievement[] {
  const existing = [...(state.achievements ?? [])];
  const has = (id: string) => existing.some((a) => a.id === id);
  const userClub = state.clubs[state.userClubId];
  const table = computeLeagueTable(state);
  const row = table.find((r) => r.clubId === state.userClubId);
  if (!row) return existing;

  const unlock = (id: string, title: string, detail: string, tier: ClubAchievement['tier']) => {
    if (!has(id)) {
      existing.unshift({ id, title, detail, season: state.season, week: Math.min(week, state.totalWeeks), tier });
    }
  };

  if (row.won >= 1) unlock('first-win', 'First Victory', `Picked up your first Premier Division win with ${userClub.name}.`, 'bronze');
  if (row.form.length >= 5 && row.form.every((r) => r !== 'L')) {
    unlock('unbeaten-5', 'Unbeaten Run', 'Went 5 consecutive league matches without defeat.', 'silver');
  }
  if (row.gf >= 25) unlock('goal-machine', 'Attacking Force', 'Scored 25+ league goals in a single campaign.', 'silver');
  if (userClub.cash >= 50_000_000) {
    unlock('mogul', 'Financial Powerhouse', 'Grew club cash balance beyond €50.0M.', 'gold');
  }
  if (userClub.facilities?.training >= 5 || userClub.facilities?.stadium >= 5) {
    unlock('builder', 'World-Class Facilities', 'Upgraded a core club facility to Level 5.', 'gold');
  }
  if (state.currentWeek > state.totalWeeks) {
    if (row.pos === 1) unlock(`champ-s${state.season}`, `Season ${state.season} Champion`, `Lifted the Premier Division trophy with ${row.pts} points.`, 'gold');
    else if (row.pos <= 4) unlock(`top4-s${state.season}`, `Season ${state.season} Top 4`, `Secured a top-4 finish (#${row.pos}) with ${row.pts} points.`, 'silver');
  }

  return existing;
}

export function startNextSeason(prevState: CareerState): CareerState {
  const state = cloneState(prevState);
  const nextSeason = state.season + 1;
  const rng = new SeededRNG(state.seed + nextSeason * 1553);

  for (const id of state.clubOrder) {
    const club = state.clubs[id];
    const survivors: ManagedPlayer[] = [];
    for (const p of club.players) {
      p.age += 1;
      p.seasonGrowth = 0;
      p.appearances = 0;
      p.seasonGoals = 0;
      p.seasonCleanSheets = 0;
      p.fitness = 100;
      p.injuryWeeks = 0;
      p.morale = 76;
      if (p.age >= 35 && club.players.length > 13) {
        if (id === state.userClubId) {
          state.news.unshift({
            id: `news-ret-${p.id}-s${nextSeason}`,
            season: nextSeason,
            week: 1,
            headline: `${p.name} retired from football`,
            detail: `A youth academy prospect has stepped up to replace the veteran.`,
            tone: 'neutral',
          });
        }
        const youth = generateYouthProspect(rng, id, p.number, `r${nextSeason}-${p.number}`);
        survivors.push(youth);
      } else {
        // Gentle decline after 31
        if (p.age >= 32) {
          p.attrs.pace = Math.max(30, p.attrs.pace - rng.int(1, 2));
          p.attrs.stamina = Math.max(32, p.attrs.stamina - 1);
          p.overall = computePlayerOverall(p.attrs, p.positionGroup);
        }
        p.value = estimatePlayerValue(p.overall, p.age);
        if (p.contractWeeks < 24) p.contractWeeks = 52;
        survivors.push(p);
      }
    }
    club.players = survivors;
    ensureClubLineupAndTactic(club);
  }

  state.season = nextSeason;
  state.currentWeek = 1;
  state.fixtures = generateDoubleRoundRobinFixtures(state.clubOrder, nextSeason, state.seed);
  state.transferMarket = generateTransferMarket(state.clubs, state.userClubId, state.seed, nextSeason);
  state.youthCooldownWeeks = 0;
  state.news.unshift({
    id: `news-start-s${nextSeason}`,
    season: nextSeason,
    week: 1,
    headline: `Season ${nextSeason} fixtures released`,
    detail: `New 22-matchweek campaign ready. Transfer market refreshed with ${state.transferMarket.length} players.`,
    tone: 'positive',
  });
  state.news = state.news.slice(0, 24);
  state.lastUpdatedAt = new Date().toISOString();
  return state;
}

export function swapLineupPlayers(
  prevState: CareerState,
  starterPlayerId: string,
  benchPlayerId: string
): CareerState {
  const state = cloneState(prevState);
  const club = state.clubs[state.userClubId];
  const s = club.players.find((p) => p.id === starterPlayerId && p.isStarter);
  const b = club.players.find((p) => p.id === benchPlayerId && !p.isStarter);
  if (!s || !b) return prevState;

  const slot = s.starterSlot;
  s.isStarter = false;
  s.starterSlot = -1;
  b.isStarter = true;
  b.starterSlot = slot;
  ensureClubLineupAndTactic(club);
  state.lastUpdatedAt = new Date().toISOString();
  return state;
}

export function updateClubTactic(prevState: CareerState, tactic: TeamTactic): CareerState {
  const state = cloneState(prevState);
  const club = state.clubs[state.userClubId];
  club.tactic = { ...tactic, assignments: tactic.assignments.map((a) => ({ ...a })) };

  // Sync starterSlot order with any drag-swaps made on the Tactics board
  const assignedIds = club.tactic.assignments.map((a) => a.playerId);
  const uniqueValid =
    assignedIds.length === 11 &&
    new Set(assignedIds).size === 11 &&
    assignedIds.every((id) => club.players.some((p) => p.id === id));

  if (uniqueValid) {
    for (const p of club.players) {
      p.isStarter = false;
      p.starterSlot = -1;
    }
    club.tactic.assignments.forEach((a, i) => {
      const pl = club.players.find((p) => p.id === a.playerId);
      if (!pl) return;
      pl.isStarter = true;
      pl.starterSlot = i;
      if (i > 0 && a.xFrac !== undefined && a.yFrac !== undefined) {
        const zone = resolvePitchZone(a.xFrac, a.yFrac, false);
        a.positionLabel = zone.label;
        pl.positionGroup = zone.group;
        pl.defaultRole = a.role;
      }
    });
  }

  ensureClubLineupAndTactic(club);
  state.lastUpdatedAt = new Date().toISOString();
  return state;
}

export function setTrainingPlan(prevState: CareerState, training: TrainingPlan): CareerState {
  const state = cloneState(prevState);
  state.training = { ...training };
  state.lastUpdatedAt = new Date().toISOString();
  return state;
}

export function buyTransferPlayer(
  prevState: CareerState,
  listingId: string
): { state: CareerState; error?: string } {
  const state = cloneState(prevState);
  const club = state.clubs[state.userClubId];
  const idx = state.transferMarket.findIndex((l) => l.id === listingId);
  if (idx < 0) return { state: prevState, error: 'Listing no longer available.' };
  const listing = state.transferMarket[idx];
  if (club.players.length >= 22) return { state: prevState, error: 'Squad limit reached (22 players max).' };
  if (club.transferBudget < listing.askingPrice) return { state: prevState, error: 'Insufficient transfer budget.' };

  club.transferBudget -= listing.askingPrice;
  club.cash -= listing.askingPrice;

  // Pick free squad number
  const usedNums = new Set(club.players.map((p) => p.number));
  let num = listing.player.number;
  while (usedNums.has(num) || num < 1) num = ((num % 45) + 1);

  const signed: ManagedPlayer = {
    ...listing.player,
    attrs: { ...listing.player.attrs },
    number: num,
    isStarter: false,
    starterSlot: -1,
    contractWeeks: 156,
    morale: 82,
    appearances: 0,
    seasonGoals: 0,
    seasonCleanSheets: 0,
    seasonGrowth: 0,
  };
  club.players.push(signed);

  // Remove from rival club if club-owned
  if (listing.sellerClubId && state.clubs[listing.sellerClubId]) {
    const seller = state.clubs[listing.sellerClubId];
    seller.cash += listing.askingPrice;
    seller.transferBudget += Math.round(listing.askingPrice * 0.7);
    seller.players = seller.players.filter((p) => p.id !== listing.player.id);
    ensureClubLineupAndTactic(seller);
  }

  state.transferMarket.splice(idx, 1);
  state.finances.unshift({
    id: `fin-buy-${signed.id}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    category: 'Transfer In',
    description: `Signed ${signed.name} from ${listing.sellerClubName}`,
    amount: -listing.askingPrice,
  });
  state.news.unshift({
    id: `news-buy-${signed.id}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    headline: `Signed ${signed.name} (${signed.overall} OVR)`,
    detail: `Joined from ${listing.sellerClubName} for ${formatCurrency(listing.askingPrice)}.`,
    tone: 'positive',
  });
  state.socialFeed = [
    {
      id: `soc-buy-${signed.id}`,
      season: state.season,
      week: Math.min(state.currentWeek, state.totalWeeks),
      author: 'Transfer Insider',
      handle: '@TransferInsider',
      role: 'Journalist' as const,
      category: 'transfer' as const,
      sentiment: 'positive' as const,
      body: `HERE WE GO! ${club.name} complete the signing of ${signed.name} (${signed.overall} OVR, ${signed.positionGroup}) from ${listing.sellerClubName} for ${formatCurrency(listing.askingPrice)}. #${club.shortName}`,
      likes: 2450,
      reposts: 618,
      isUserClub: true,
    },
    ...(state.socialFeed ?? []),
  ].slice(0, 80);
  state.lastUpdatedAt = new Date().toISOString();
  return { state };
}

export function sellSquadPlayer(
  prevState: CareerState,
  playerId: string
): { state: CareerState; error?: string } {
  const state = cloneState(prevState);
  const club = state.clubs[state.userClubId];
  const target = club.players.find((p) => p.id === playerId);
  if (!target) return { state: prevState, error: 'Player not found.' };
  if (club.players.length <= 12) return { state: prevState, error: 'Keep at least 12 players in the squad.' };
  if (target.positionGroup === 'GK' && club.players.filter((p) => p.positionGroup === 'GK').length <= 1) {
    return { state: prevState, error: 'You must keep at least one goalkeeper.' };
  }

  const fee = Math.round((target.value * 0.92) / 50000) * 50000;
  club.players = club.players.filter((p) => p.id !== playerId);
  club.cash += fee;
  club.transferBudget += Math.round(fee * 0.85);
  ensureClubLineupAndTactic(club);

  state.finances.unshift({
    id: `fin-sell-${target.id}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    category: 'Transfer Out',
    description: `Sold ${target.name} (${target.overall} OVR)`,
    amount: fee,
  });
  state.news.unshift({
    id: `news-sell-${target.id}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    headline: `Sold ${target.name} for ${formatCurrency(fee)}`,
    detail: `85% of the fee was added directly to your transfer budget.`,
    tone: 'neutral',
  });
  state.lastUpdatedAt = new Date().toISOString();
  return { state };
}

export function renewPlayerContract(
  prevState: CareerState,
  playerId: string
): { state: CareerState; error?: string } {
  const state = cloneState(prevState);
  const club = state.clubs[state.userClubId];
  const p = club.players.find((pl) => pl.id === playerId);
  if (!p) return { state: prevState, error: 'Player not found.' };
  const bonus = Math.round(p.wagePerWeek * 8);
  if (club.cash < bonus) return { state: prevState, error: 'Insufficient cash for signing bonus.' };

  club.cash -= bonus;
  p.contractWeeks += 52;
  p.wagePerWeek = Math.round((p.wagePerWeek * 1.08) / 500) * 500;
  p.morale = clamp(p.morale + 10, 40, 99);

  state.finances.unshift({
    id: `fin-ren-${p.id}-s${state.season}w${state.currentWeek}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    category: 'Contract',
    description: `Extended ${p.name} (+52 weeks)`,
    amount: -bonus,
  });
  state.news.unshift({
    id: `news-ren-${p.id}-s${state.season}w${state.currentWeek}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    headline: `${p.name} signed a new contract`,
    detail: `Extended by 1 full year (${formatCurrency(p.wagePerWeek)}/wk).`,
    tone: 'positive',
  });
  state.lastUpdatedAt = new Date().toISOString();
  return { state };
}

const PERSONALITIES: Array<NonNullable<ManagedPlayer['personality']>> = [
  'Determined',
  'Professional',
  'Hardworking',
  'Flashy',
  'Balanced',
];

const PERSONALITY_GROWTH_MULT: Record<NonNullable<ManagedPlayer['personality']>, number> = {
  Wonderkid: 1.45,
  Determined: 1.25,
  Professional: 1.18,
  Hardworking: 1.15,
  Flashy: 1.05,
  Balanced: 1.0,
};

const FOCUS_ATTR_MAP: Record<TrainingFocus, Array<keyof PlayerAttributes>> = {
  balanced: ['passing', 'dribbling', 'finishing', 'tackling', 'decisions', 'stamina'],
  attacking: ['finishing', 'offTheBall', 'dribbling', 'composure', 'acceleration'],
  defending: ['tackling', 'positioning', 'heading', 'anticipation', 'strength'],
  possession: ['passing', 'vision', 'technique', 'decisions', 'composure'],
  physical: ['pace', 'acceleration', 'stamina', 'strength', 'workRate'],
  recovery: ['stamina', 'balance', 'decisions'],
};

function defaultFocusForPos(pos: PositionGroup): TrainingFocus {
  if (pos === 'FWD') return 'attacking';
  if (pos === 'DEF') return 'defending';
  if (pos === 'MID') return 'possession';
  return 'balanced';
}

function advanceYouthAcademyWeek(
  state: CareerState,
  rng: SeededRNG,
  newNews: NewsItem[],
  week: number
): void {
  const club = state.clubs[state.userClubId];
  const academy = state.youthAcademy ?? [];
  if (academy.length === 0) return;

  const youthLv = club.facilities?.youth ?? 2;
  const scoutGain = 10 + youthLv * 4;

  for (const p of academy) {
    // U19 Academy match simulation
    p.youthApps = (p.youthApps ?? 0) + 1;
    const goalChance =
      p.positionGroup === 'FWD' ? 0.52 : p.positionGroup === 'MID' ? 0.24 : p.positionGroup === 'DEF' ? 0.08 : 0.0;
    if (rng.next() < goalChance * (0.75 + p.overall / 140)) {
      p.youthGoals = (p.youthGoals ?? 0) + (rng.next() < 0.18 ? 2 : 1);
    }

    // Gradual scouting reveal of true potential
    const prevScout = p.scoutedPct ?? 45;
    if (prevScout < 100) {
      p.scoutedPct = Math.min(100, prevScout + scoutGain);
      if (prevScout < 100 && p.scoutedPct >= 100 && p.potential >= 84) {
        newNews.unshift({
          id: `news-wk-${p.id}-s${state.season}w${week}`,
          season: state.season,
          week,
          headline: `Wonderkid identified: ${p.name}`,
          detail: `Scouts completed their full report — ${p.name} (${p.age}yo ${p.positionGroup}) has an elite ${p.potential} POT ceiling!`,
          tone: 'positive',
        });
      }
    }

    // Individual training progression
    const focus = p.academyFocus ?? defaultFocusForPos(p.positionGroup);
    const pers = p.personality ?? 'Balanced';
    const hasMentor = Boolean(p.mentorId && club.players.some((sp) => sp.id === p.mentorId));
    const room = Math.max(0, p.potential - p.overall);
    if (room <= 0) continue;

    const growthProb = clamp(
      (0.18 + youthLv * 0.065) *
        (PERSONALITY_GROWTH_MULT[pers] ?? 1.0) *
        (hasMentor ? 1.35 : 1.0) *
        (focus === 'recovery' ? 0.45 : 1.0),
      0.08,
      0.85
    );

    if (rng.next() < growthProb) {
      const attrs = p.positionGroup === 'GK'
        ? (['reflexes', 'handling', 'oneOnOnes', 'aerialReach', 'commandOfArea', 'kicking'] as Array<keyof PlayerAttributes>)
        : FOCUS_ATTR_MAP[focus];
      const prevOvr = p.overall;
      const picks = rng.next() < 0.35 ? 2 : 1;
      for (let k = 0; k < picks; k++) {
        const key = attrs[Math.floor(rng.next() * attrs.length)];
        p.attrs[key] = clamp(p.attrs[key] + 1, 25, 95);
      }
      const nextOvr = computePlayerOverall(p.attrs, p.positionGroup);
      if (nextOvr > prevOvr) {
        p.overall = nextOvr;
        p.seasonGrowth += nextOvr - prevOvr;
        p.value = estimatePlayerValue(p.overall, p.age);
        if (p.seasonGrowth === 2 || p.seasonGrowth === 4) {
          newNews.unshift({
            id: `news-yr-${p.id}-${p.seasonGrowth}`,
            season: state.season,
            week,
            headline: `Academy breakout: ${p.name} (+${p.seasonGrowth} OVR)`,
            detail: `Under ${focus} training${hasMentor ? ' and senior mentoring' : ''}, ${p.name} reached ${p.overall} OVR.`,
            tone: 'positive',
          });
        }
      }
    }
  }
}

export function generateAcademyPool(
  seed: number,
  season: number,
  week: number,
  club: Club,
  count = 6,
  focusPos: 'ALL' | PositionGroup = 'ALL'
): ManagedPlayer[] {
  const rng = new SeededRNG(seed + season * 947 + week * 61 + club.reputation * 17);
  const youthLv = club.facilities?.youth ?? 2;
  const pool: ManagedPlayer[] = [];
  for (let i = 0; i < count; i++) {
    let p = generateYouthProspect(rng, `${club.id}-acad`, 31 + i, `s${season}w${week}-${i}`);
    // If targeted scouting is requested, nudge at least 3 of the intake into that position
    if (focusPos !== 'ALL' && i < 3) {
      let tries = 0;
      while (p.positionGroup !== focusPos && tries < 14) {
        p = generateYouthProspect(rng, `${club.id}-acad`, 31 + i, `s${season}w${week}-${i}-${tries}`);
        tries += 1;
      }
    }
    p.potential = clamp(p.potential + (youthLv - 1) * 3, 66, 95);
    p.overall = clamp(p.overall + Math.floor((youthLv - 1) * 0.9), 46, 68);
    p.value = estimatePlayerValue(p.overall, p.age);
    p.wagePerWeek = Math.max(1500, Math.round((p.overall * 140) / 500) * 500);
    p.academyFocus = defaultFocusForPos(p.positionGroup);
    p.personality =
      p.potential >= 86
        ? 'Wonderkid'
        : PERSONALITIES[Math.floor(rng.next() * PERSONALITIES.length)];
    p.scoutedPct = clamp(32 + youthLv * 8 + Math.floor(rng.next() * 18), 30, 88);
    p.youthApps = 0;
    p.youthGoals = 0;
    pool.push(p);
  }
  return pool.sort((a, b) => b.potential - a.potential || b.overall - a.overall);
}

export function promoteAcademyPlayer(
  prevState: CareerState,
  playerId: string
): { state: CareerState; error?: string; player?: ManagedPlayer } {
  const state = cloneState(prevState);
  const club = state.clubs[state.userClubId];
  const idx = (state.youthAcademy ?? []).findIndex((p) => p.id === playerId);
  if (idx === -1) return { state: prevState, error: 'Academy prospect not found.' };
  if (club.players.length >= 22) {
    return { state: prevState, error: 'First-team squad limit reached (22 players max). Sell a player first.' };
  }

  const [prospect] = state.youthAcademy.splice(idx, 1);
  const usedNums = new Set(club.players.map((p) => p.number));
  let num = 24;
  while (usedNums.has(num)) num += 1;
  prospect.number = num;
  prospect.isStarter = false;
  prospect.starterSlot = -1;
  club.players.push(prospect);

  state.news.unshift({
    id: `news-acad-${prospect.id}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    headline: `Academy graduate ${prospect.name} promoted`,
    detail: `${prospect.age}yo ${prospect.positionGroup} (${prospect.overall} OVR, ${prospect.potential} POT) stepped up to the first team.`,
    tone: 'positive',
  });
  state.socialFeed = [
    {
      id: `soc-acad-${prospect.id}`,
      season: state.season,
      week: Math.min(state.currentWeek, state.totalWeeks),
      author: `${club.shortName} Academy`,
      handle: `@${club.shortName}Academy`,
      role: 'Fan' as const,
      category: 'club' as const,
      sentiment: 'positive' as const,
      body: `One of our own! ${prospect.name} (${prospect.age}, ${prospect.positionGroup}) has been promoted from the ${club.name} Youth Academy to the senior squad. #${club.shortName}`,
      likes: 820,
      reposts: 194,
      isUserClub: true,
    },
    ...(state.socialFeed ?? []),
  ].slice(0, 80);
  state.lastUpdatedAt = new Date().toISOString();
  return { state, player: prospect };
}

export function releaseAcademyPlayer(
  prevState: CareerState,
  playerId: string
): CareerState {
  const state = cloneState(prevState);
  state.youthAcademy = (state.youthAcademy ?? []).filter((p) => p.id !== playerId);
  state.lastUpdatedAt = new Date().toISOString();
  return state;
}

export function setAcademyPlayerFocus(
  prevState: CareerState,
  playerId: string,
  focus: TrainingFocus
): CareerState {
  const state = cloneState(prevState);
  const p = (state.youthAcademy ?? []).find((x) => x.id === playerId);
  if (!p) return prevState;
  p.academyFocus = focus;
  state.lastUpdatedAt = new Date().toISOString();
  return state;
}

export function setAcademyPlayerMentor(
  prevState: CareerState,
  playerId: string,
  mentorId: string | undefined
): CareerState {
  const state = cloneState(prevState);
  const p = (state.youthAcademy ?? []).find((x) => x.id === playerId);
  if (!p) return prevState;
  p.mentorId = mentorId || undefined;
  state.lastUpdatedAt = new Date().toISOString();
  return state;
}

export function scoutAcademyProspect(
  prevState: CareerState,
  playerId: string
): { state: CareerState; error?: string } {
  const FEE = 50_000;
  const state = cloneState(prevState);
  const club = state.clubs[state.userClubId];
  const p = (state.youthAcademy ?? []).find((x) => x.id === playerId);
  if (!p) return { state: prevState, error: 'Prospect not found.' };
  if ((p.scoutedPct ?? 0) >= 100) return { state: prevState, error: 'Prospect already fully scouted.' };
  if (club.cash < FEE) return { state: prevState, error: 'Need €50K to send a youth scout.' };

  club.cash -= FEE;
  p.scoutedPct = Math.min(100, (p.scoutedPct ?? 45) + 40);
  state.finances.unshift({
    id: `fin-ysc-${p.id}-${Date.now()}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    category: 'Staff & Academy',
    description: `Detailed scouting report: ${p.name}`,
    amount: -FEE,
  });
  state.finances = state.finances.slice(0, 120);
  state.lastUpdatedAt = new Date().toISOString();
  return { state };
}

export function scoutNewAcademyIntake(
  prevState: CareerState,
  focusPos: 'ALL' | PositionGroup = 'ALL'
): { state: CareerState; error?: string } {
  const state = cloneState(prevState);
  const club = state.clubs[state.userClubId];
  if (state.youthCooldownWeeks > 0) {
    return {
      state: prevState,
      error: `Next youth intake trial ready in ${state.youthCooldownWeeks} week(s).`,
    };
  }
  const youthLv = club.facilities?.youth ?? 2;
  const fresh = generateAcademyPool(
    state.seed + state.season * 131 + Math.floor(Math.random() * 500),
    state.season,
    state.currentWeek + (state.youthAcademy?.length ?? 0),
    club,
    5,
    focusPos
  );
  // Keep top existing prospects up to 10 total so you don't lose gems you are training!
  const existing = state.youthAcademy ?? [];
  state.youthAcademy = [...fresh, ...existing]
    .sort((a, b) => b.potential - a.potential || b.overall - a.overall)
    .slice(0, 10);
  state.youthCooldownWeeks = Math.max(2, 6 - youthLv);

  state.news.unshift({
    id: `news-intake-s${state.season}w${state.currentWeek}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    headline: `New youth academy intake arrived`,
    detail: `Scouts delivered ${fresh.length} fresh ${focusPos === 'ALL' ? '' : `${focusPos} `}prospects.`,
    tone: 'positive',
  });
  state.lastUpdatedAt = new Date().toISOString();
  return { state };
}

export function findPlayerLocation(
  state: CareerState,
  playerId: string
): {
  player: ManagedPlayer;
  club: Club | null;
  source: 'club' | 'market' | 'academy';
  listingId?: string;
  askingPrice?: number;
} | null {
  for (const club of Object.values(state.clubs)) {
    const found = club.players.find((p) => p.id === playerId);
    if (found) return { player: found, club, source: 'club' };
  }
  const acad = (state.youthAcademy ?? []).find((p) => p.id === playerId);
  if (acad) {
    return { player: acad, club: state.clubs[state.userClubId], source: 'academy' };
  }
  const listing = state.transferMarket.find((l) => l.player.id === playerId);
  if (listing) {
    return {
      player: listing.player,
      club: listing.sellerClubId ? state.clubs[listing.sellerClubId] ?? null : null,
      source: 'market',
      listingId: listing.id,
      askingPrice: listing.askingPrice,
    };
  }
  return null;
}

export function promoteYouthProspect(
  prevState: CareerState
): { state: CareerState; error?: string } {
  const state = cloneState(prevState);
  const club = state.clubs[state.userClubId];
  if (state.youthCooldownWeeks > 0) {
    return { state: prevState, error: `Next academy intake ready in ${state.youthCooldownWeeks} week(s).` };
  }
  if (club.players.length >= 22) return { state: prevState, error: 'Squad limit reached (22 players max).' };

  const rng = new SeededRNG(state.seed + state.season * 719 + state.currentWeek * 31 + club.players.length * 13);
  const usedNums = new Set(club.players.map((p) => p.number));
  let num = 24;
  while (usedNums.has(num)) num += 1;

  const prospect = generateYouthProspect(rng, club.id, num, `s${state.season}w${state.currentWeek}`);
  const youthLv = club.facilities?.youth ?? 2;
  prospect.potential = clamp(prospect.potential + (youthLv - 1) * 3, 68, 95);
  prospect.overall = clamp(prospect.overall + Math.floor((youthLv - 1) * 0.9), 48, 68);
  prospect.value = estimatePlayerValue(prospect.overall, prospect.age);
  club.players.push(prospect);
  state.youthCooldownWeeks = Math.max(2, 6 - youthLv);

  state.news.unshift({
    id: `news-yth-${prospect.id}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    headline: `Promoted youth prospect ${prospect.name}`,
    detail: `${prospect.age}yo ${prospect.positionGroup} · ${prospect.overall} OVR (potential up to ${prospect.potential}).`,
    tone: 'positive',
  });
  state.lastUpdatedAt = new Date().toISOString();
  return { state };
}

/**
 * Classic FM / EA FC Manager budget slider: convert €1M of transfer budget ↔ ~€45K/wk wage cap.
 */
export function adjustBudgetAllocation(
  prevState: CareerState,
  transferToWageAmount: number
): CareerState {
  const state = cloneState(prevState);
  const club = state.clubs[state.userClubId];
  const wageRatePerEuro = 1 / 22; // €2.2M transfer ≈ €100K/wk wage budget across a 22-week season

  if (transferToWageAmount > 0) {
    const move = Math.min(club.transferBudget, transferToWageAmount);
    if (move <= 0) return prevState;
    club.transferBudget -= move;
    club.wageBudgetPerWeek += Math.round((move * wageRatePerEuro) / 1000) * 1000;
  } else if (transferToWageAmount < 0) {
    const wageBill = getWeeklyWageBill(club);
    const surplusWage = Math.max(0, club.wageBudgetPerWeek - wageBill);
    const reqWage = Math.round(Math.abs(transferToWageAmount) * wageRatePerEuro);
    const moveWage = Math.min(surplusWage, reqWage);
    if (moveWage <= 0) return prevState;
    club.wageBudgetPerWeek -= moveWage;
    club.transferBudget += Math.round((moveWage / wageRatePerEuro) / 100000) * 100000;
  }
  state.lastUpdatedAt = new Date().toISOString();
  return state;
}

export function setTicketPriceTier(prevState: CareerState, tier: TicketPriceTier): CareerState {
  const state = cloneState(prevState);
  state.clubs[state.userClubId].ticketPriceTier = tier;
  state.lastUpdatedAt = new Date().toISOString();
  return state;
}

export function upgradeFacility(
  prevState: CareerState,
  key: keyof ClubFacilities
): { state: CareerState; error?: string } {
  const state = cloneState(prevState);
  const club = state.clubs[state.userClubId];
  const cur = club.facilities[key];
  if (cur >= 5) return { state: prevState, error: `${FACILITY_META[key].label} is already at max level (5).` };

  const cost = getFacilityUpgradeCost(key, cur);
  if (club.cash < cost) {
    return { state: prevState, error: `Insufficient club cash. Need ${formatCurrency(cost)}.` };
  }

  club.cash -= cost;
  club.facilities[key] = cur + 1;
  if (key === 'stadium') {
    club.capacity += 4500;
  }

  state.finances.unshift({
    id: `fin-fac-${key}-${cur + 1}-s${state.season}w${state.currentWeek}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    category: 'Facilities',
    description: `Upgraded ${FACILITY_META[key].label} to Lv ${cur + 1}`,
    amount: -cost,
  });
  state.news.unshift({
    id: `news-fac-${key}-${cur + 1}-s${state.season}w${state.currentWeek}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    headline: `${FACILITY_META[key].label} upgraded to Level ${cur + 1}`,
    detail: key === 'stadium'
      ? `Stadium expanded to ${club.capacity.toLocaleString()} seats.`
      : FACILITY_META[key].shortEffect,
    tone: 'positive',
  });
  state.lastUpdatedAt = new Date().toISOString();
  return { state };
}

export interface ConfidencePillar {
  id: string;
  label: string;
  score: number; // 0..100
  weight: number; // percentage weight summing to 100
  impact: 'positive' | 'neutral' | 'negative';
  detail: string;
  status: 'met' | 'on_track' | 'at_risk';
}

export type ConfidenceGrade = 'A+' | 'A' | 'B+' | 'B' | 'C+' | 'C' | 'D' | 'E';

function scoreToGrade(score: number): ConfidenceGrade {
  if (score >= 90) return 'A+';
  if (score >= 82) return 'A';
  if (score >= 74) return 'B+';
  if (score >= 66) return 'B';
  if (score >= 58) return 'C+';
  if (score >= 48) return 'C';
  if (score >= 36) return 'D';
  return 'E';
}

function pillarFromScore(
  id: string,
  label: string,
  rawScore: number,
  weight: number,
  detail: string
): ConfidencePillar {
  const score = clamp(Math.round(rawScore), 10, 100);
  const status: ConfidencePillar['status'] =
    score >= 70 ? 'met' : score >= 48 ? 'on_track' : 'at_risk';
  const impact: ConfidencePillar['impact'] =
    score >= 68 ? 'positive' : score >= 48 ? 'neutral' : 'negative';
  return { id, label, score, weight, impact, detail, status };
}

export interface BoardStatus {
  confidence: number; // 0..100
  grade: ConfidenceGrade;
  label: 'Delighted' | 'Satisfied' | 'Content' | 'Under Pressure' | 'At Risk';
  objectives: Array<{ label: string; target: string; status: 'met' | 'on_track' | 'at_risk' }>;
  breakdown: ConfidencePillar[];
  canRequestFunds: boolean;
}

export interface SupporterViewItem {
  group: string;
  mood: 'positive' | 'neutral' | 'negative';
  quote: string;
}

export interface SupportersStatus {
  confidence: number; // 0..100
  grade: ConfidenceGrade;
  label: 'Euphoric' | 'Thriving' | 'Encouraged' | 'Restless' | 'Furious';
  attendancePct: number;
  seasonTicketTrend: 'Rising' | 'Steady' | 'Falling';
  breakdown: ConfidencePillar[];
  views: SupporterViewItem[];
  latestSocialQuote?: { author: string; handle: string; body: string };
}

export function getBoardConfidence(state: CareerState): BoardStatus {
  const club = state.clubs[state.userClubId];
  const table = computeLeagueTable(state);
  const row = table.find((r) => r.clubId === state.userClubId) ?? table[0];
  const wageBill = getWeeklyWageBill(club);
  const avgMorale = Math.round(
    club.players.reduce((s, p) => s + p.morale, 0) / Math.max(1, club.players.length)
  );

  // Pillar scores (0..100) — neutral pre-season optimism before kickoff
  const rankDiff = club.boardTargetRank - row.pos;
  const leagueScore = row.played === 0 ? 72 : clamp(74 + rankDiff * 9, 15, 99);
  const leagueDetail =
    row.played === 0
      ? `Pre-season · Target Top ${club.boardTargetRank}`
      : `#${row.pos} vs Top ${club.boardTargetRank} target`;

  const wageRatio = club.wageBudgetPerWeek > 0 ? wageBill / club.wageBudgetPerWeek : 1;
  const wageScore =
    wageRatio <= 0.9
      ? 92
      : wageRatio <= 1
        ? 82
        : wageRatio <= 1.1
          ? 52
          : clamp(45 - (wageRatio - 1.1) * 120, 12, 45);

  const cashScore =
    club.cash >= 15000000
      ? 95
      : club.cash >= 5000000
        ? 82
        : club.cash >= 0
          ? 62
          : clamp(38 + club.cash / 500000, 12, 40);

  const moraleScore = clamp(avgMorale, 20, 96);

  const breakdown: ConfidencePillar[] = [
    pillarFromScore(
      'league',
      'League Position',
      leagueScore,
      45,
      leagueDetail
    ),
    pillarFromScore(
      'wages',
      'Wage Control',
      wageScore,
      20,
      `${formatCurrency(wageBill)} / ${formatCurrency(club.wageBudgetPerWeek)}/wk`
    ),
    pillarFromScore(
      'finance',
      'Financial Health',
      cashScore,
      20,
      `${formatCurrency(club.cash)} cash reserve`
    ),
    pillarFromScore(
      'morale',
      'Squad Harmony',
      moraleScore,
      15,
      `${avgMorale}% average squad morale`
    ),
  ];

  const weightedScore = breakdown.reduce((s, p) => s + p.score * (p.weight / 100), 0);
  const confidence = clamp(Math.round(weightedScore), 18, 99);
  const grade = scoreToGrade(confidence);
  const label: BoardStatus['label'] =
    confidence >= 85
      ? 'Delighted'
      : confidence >= 72
        ? 'Satisfied'
        : confidence >= 58
          ? 'Content'
          : confidence >= 42
            ? 'Under Pressure'
            : 'At Risk';

  const objectives: BoardStatus['objectives'] = [
    {
      label: 'League finish',
      target: `Top ${club.boardTargetRank} (now #${row.pos})`,
      status: row.pos <= club.boardTargetRank ? 'met' : row.pos <= club.boardTargetRank + 2 ? 'on_track' : 'at_risk',
    },
    {
      label: 'Wage control',
      target: `${formatCurrency(wageBill)} / ${formatCurrency(club.wageBudgetPerWeek)}/wk`,
      status: wageBill <= club.wageBudgetPerWeek ? 'met' : 'at_risk',
    },
    {
      label: 'Financial health',
      target: `${formatCurrency(club.cash)} cash balance`,
      status: club.cash >= 5000000 ? 'met' : club.cash >= 0 ? 'on_track' : 'at_risk',
    },
    {
      label: 'Squad morale',
      target: `${avgMorale}% average morale`,
      status: avgMorale >= 75 ? 'met' : avgMorale >= 60 ? 'on_track' : 'at_risk',
    },
  ];

  return {
    confidence,
    grade,
    label,
    objectives,
    breakdown,
    canRequestFunds: confidence >= 68 && state.boardFundsRequestedSeason < state.season,
  };
}

export function getSupportersConfidence(state: CareerState): SupportersStatus {
  const club = state.clubs[state.userClubId];
  const table = computeLeagueTable(state);
  const row = table.find((r) => r.clubId === state.userClubId) ?? table[0];
  const userFixtures = state.fixtures
    .filter(
      (f) =>
        f.played &&
        f.season === state.season &&
        (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
    )
    .sort((a, b) => a.week - b.week);

  // 1. Recent Form & Expectation (last 5 games + table standing)
  const lastFive = userFixtures.slice(-5);
  let formPts = 0;
  let formGF = 0;
  let formGA = 0;
  for (const f of lastFive) {
    const isHome = f.homeClubId === state.userClubId;
    const gf = isHome ? f.homeGoals : f.awayGoals;
    const ga = isHome ? f.awayGoals : f.homeGoals;
    formGF += gf;
    formGA += ga;
    if (gf > ga) formPts += 3;
    else if (gf === ga) formPts += 1;
  }
  const rankDiff = club.boardTargetRank - row.pos;
  const formScore =
    lastFive.length === 0
      ? 70
      : clamp(
          ((formPts / (lastFive.length * 3)) * 100) * 0.72 +
            clamp(68 + rankDiff * 7, 20, 98) * 0.28,
          16,
          98
        );

  // 2. Attacking Football & Entertainment
  const gpg = row.played > 0 ? row.gf / row.played : 1.4;
  const cleanSheetRatio =
    row.played > 0
      ? userFixtures.filter((f) =>
          f.homeClubId === state.userClubId ? f.awayGoals === 0 : f.homeGoals === 0
        ).length / row.played
      : 0.25;
  const entertainmentScore = clamp(42 + gpg * 24 + cleanSheetRatio * 18, 20, 98);

  // 3. Matchday Value (Ticket Pricing vs Results)
  const ticketTier = club.ticketPriceTier ?? 'standard';
  const ticketBase = ticketTier === 'budget' ? 92 : ticketTier === 'standard' ? 72 : 44;
  const ticketResultsAdj = row.pos <= club.boardTargetRank ? 12 : row.pos > club.boardTargetRank + 2 ? -12 : 0;
  const ticketScore = clamp(ticketBase + (ticketTier === 'premium' ? ticketResultsAdj : Math.max(0, ticketResultsAdj / 2)), 18, 98);
  const ticketLabel =
    ticketTier === 'budget' ? 'Fan-friendly pricing' : ticketTier === 'standard' ? 'Standard pricing' : 'Premium pricing';

  // 4. Home Fortress
  const homeFixtures = userFixtures.filter((f) => f.homeClubId === state.userClubId);
  let homeW = 0;
  let homeD = 0;
  let homeL = 0;
  for (const f of homeFixtures) {
    if (f.homeGoals > f.awayGoals) homeW += 1;
    else if (f.homeGoals === f.awayGoals) homeD += 1;
    else homeL += 1;
  }
  const homeScore =
    homeFixtures.length > 0
      ? clamp(((homeW * 3 + homeD) / (homeFixtures.length * 3)) * 96 + 8, 18, 99)
      : 68;

  // 5. Youth & Club Identity
  const u21Players = club.players.filter((p) => p.age <= 21);
  const u21Apps = u21Players.reduce((s, p) => s + p.appearances, 0);
  const youthLv = club.facilities?.youth ?? 2;
  const youthScore = clamp(46 + youthLv * 8 + Math.min(24, u21Apps * 1.4), 25, 98);

  const breakdown: ConfidencePillar[] = [
    pillarFromScore(
      'form',
      'Recent Form & Standing',
      formScore,
      32,
      lastFive.length > 0
        ? `${formPts} pts from last ${lastFive.length} · #${row.pos} in table`
        : `Pre-season optimism · Target Top ${club.boardTargetRank}`
    ),
    pillarFromScore(
      'style',
      'Attacking Football',
      entertainmentScore,
      20,
      row.played > 0
        ? `${gpg.toFixed(1)} goals/game · ${row.gf} scored`
        : `Fans hoping for bold, attacking play`
    ),
    pillarFromScore(
      'home',
      'Home Fortress',
      homeScore,
      18,
      homeFixtures.length > 0
        ? `${homeW}W–${homeD}D–${homeL}L at ${club.stadium}`
        : `Opening home fixture awaited`
    ),
    pillarFromScore(
      'tickets',
      'Ticket Value',
      ticketScore,
      18,
      `${ticketLabel} at ${club.stadium}`
    ),
    pillarFromScore(
      'youth',
      'Youth Pathway',
      youthScore,
      12,
      `${u21Players.length} U21s (${u21Apps} apps) · Academy Lv ${youthLv}`
    ),
  ];

  const weighted = breakdown.reduce((s, p) => s + p.score * (p.weight / 100), 0);
  const confidence = clamp(Math.round(weighted), 18, 99);
  const grade = scoreToGrade(confidence);
  const label: SupportersStatus['label'] =
    confidence >= 85
      ? 'Euphoric'
      : confidence >= 72
        ? 'Thriving'
        : confidence >= 56
          ? 'Encouraged'
          : confidence >= 42
            ? 'Restless'
            : 'Furious';

  const attendancePct = clamp(
    Math.round(
      62 +
        (confidence - 50) * 0.65 +
        (ticketTier === 'budget' ? 6 : ticketTier === 'premium' ? -7 : 0) +
        (club.facilities?.stadium ?? 2) * 2
    ),
    48,
    99
  );
  const seasonTicketTrend: SupportersStatus['seasonTicketTrend'] =
    confidence >= 70 ? 'Rising' : confidence >= 48 ? 'Steady' : 'Falling';

  // Dynamic supporter group views
  const views: SupporterViewItem[] = [
    {
      group: 'North Stand Ultras',
      mood: formScore >= 66 && homeScore >= 60 ? 'positive' : formScore < 48 || homeScore < 45 ? 'negative' : 'neutral',
      quote:
        formScore >= 72
          ? `The atmosphere at ${club.stadium} is electric right now — keep playing on the front foot and backing the lads!`
          : lastFive.length === 0
            ? `New season, full voice. Show us passion from kickoff and ${club.stadium} will be a fortress.`
            : formScore < 48
              ? `Results have dipped and patience is wearing thin in the stands. We need a reaction on the pitch fast.`
              : `Decent spells lately, ${formGF} scored in our last ${lastFive.length}, but we want sharper consistency.`,
    },
    {
      group: 'Season Ticket Holders',
      mood: ticketScore >= 70 ? 'positive' : ticketScore < 48 ? 'negative' : 'neutral',
      quote:
        ticketTier === 'budget'
          ? `Affordable tickets make matchday feel like ours again. Great gesture from the club — stands are packed.`
          : ticketTier === 'premium'
            ? row.pos <= club.boardTargetRank
              ? `Prices are steep, but at least the team is delivering value on the pitch this season.`
              : `Paying premium prices while sitting #${row.pos} is a tough pill to swallow for loyal fans.`
            : `Fair pricing overall, and fans are happy to back the project as long as effort matches ambition.`,
    },
    {
      group: 'Academy Watchers',
      mood: youthScore >= 68 ? 'positive' : youthScore < 48 ? 'negative' : 'neutral',
      quote:
        u21Apps >= 8
          ? `Love seeing our youngsters earn real minutes — developing our own keeps the soul of ${club.shortName} alive.`
          : `Our Lv ${youthLv} academy has real talent waiting. Supporters would love to see more U21 breakthroughs.`,
    },
  ];

  const latestUserPost = (state.socialFeed ?? []).find((p) => p.isUserClub && p.role === 'Fan');
  const latestSocialQuote = latestUserPost
    ? { author: latestUserPost.author, handle: latestUserPost.handle, body: latestUserPost.body }
    : undefined;

  return {
    confidence,
    grade,
    label,
    attendancePct,
    seasonTicketTrend,
    breakdown,
    views,
    latestSocialQuote,
  };
}

export function requestBoardTransferFunds(
  prevState: CareerState
): { state: CareerState; error?: string; granted?: number } {
  const status = getBoardConfidence(prevState);
  if (prevState.boardFundsRequestedSeason >= prevState.season) {
    return { state: prevState, error: 'Already requested extra funds this season.' };
  }
  if (status.confidence < 68) {
    return { state: prevState, error: 'Board confidence must be 68%+ to approve extra funds.' };
  }

  const state = cloneState(prevState);
  const club = state.clubs[state.userClubId];
  const grant = Math.round((club.reputation * 75000 + (status.confidence - 60) * 120000) / 500000) * 500000;
  club.cash += grant;
  club.transferBudget += grant;
  state.boardFundsRequestedSeason = state.season;

  state.finances.unshift({
    id: `fin-brd-s${state.season}w${state.currentWeek}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    category: 'Board Grant',
    description: `Approved extra transfer budget injection`,
    amount: grant,
  });
  state.news.unshift({
    id: `news-brd-s${state.season}w${state.currentWeek}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    headline: `Board approved ${formatCurrency(grant)} transfer boost`,
    detail: `Backed by strong board confidence (${status.confidence}%). Funds are available immediately.`,
    tone: 'positive',
  });
  state.lastUpdatedAt = new Date().toISOString();
  return { state, granted: grant };
}

export function giveTeamTalk(
  prevState: CareerState,
  tone: 'encourage' | 'demand' | 'praise'
): { state: CareerState; error?: string } {
  if (prevState.teamTalkUsedWeek === prevState.currentWeek) {
    return { state: prevState, error: 'You already gave your pre-match team talk this week.' };
  }
  const state = cloneState(prevState);
  const club = state.clubs[state.userClubId];
  const rng = new SeededRNG(state.seed + state.season * 313 + state.currentWeek * 19 + tone.length);
  const delta = tone === 'praise' ? rng.int(4, 7) : tone === 'encourage' ? rng.int(3, 6) : rng.int(-2, 8);
  for (const p of club.players) {
    p.morale = clamp(p.morale + delta, 35, 99);
  }
  state.teamTalkUsedWeek = state.currentWeek;

  const label = tone === 'praise' ? 'Praised squad effort' : tone === 'encourage' ? 'Backed the players' : 'Demanded maximum focus';
  state.news.unshift({
    id: `news-talk-s${state.season}w${state.currentWeek}`,
    season: state.season,
    week: state.currentWeek,
    headline: `Team talk: ${label}`,
    detail: delta >= 0
      ? `Dressing room responded positively (+${delta} morale across the squad).`
      : `Squad looked tense after the stern message (${delta} morale).`,
    tone: delta >= 0 ? 'positive' : 'warning',
  });
  state.lastUpdatedAt = new Date().toISOString();
  return { state };
}
