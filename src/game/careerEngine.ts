import { clamp, SeededRNG } from '../engine/rng.ts';
import { FORMATIONS, getEffectiveSlots, resolvePitchZone } from '../engine/roles.ts';
import type { FormationSlot, PlayerAttributes, PositionGroup, RoleId, Squad, TeamTactic } from '../engine/types.ts';
import type {
  CareerState,
  Club,
  ClubAchievement,
  ClubFacilities,
  ClubHistoricalHonour,
  ContractNegotiationResult,
  ContractOffer,
  CupFixture,
  DomesticCupState,
  FinanceEntry,
  InboxMessage,
  LeagueFixture,
  LeagueStanding,
  ManagedPlayer,
  NewsItem,
  SocialPost,
  SponsorDeal,
  SponsorSlot,
  StaffMember,
  Tier2Club,
  TicketPriceTier,
  TrainingFocus,
  TrainingPlan,
  TransferBid,
  UserMatchResultPayload,
} from './types.ts';
import {
  buildWelcomeInbox,
  COMPETITION_PAYOUTS,
  generateAiTransferBid,
  generateInitialSponsorOffers,
  generateSponsorOffer,
  getActiveSponsorWeeklyFee,
  getActiveSponsorWinBonus,
  SPONSOR_SLOT_META,
} from './inboxAndCommercial.ts';
import {
  computeContractDemand,
  evaluateContractOffer,
  generateDefaultClubStaff,
  getStaffBonusSummary,
  SQUAD_ROLE_META,
  STAFF_ROLE_META,
} from './staffAndContracts.ts';
import {
  computePlayerOverall,
  createManagedPlayer,
  derivePreferredPosition,
  estimatePlayerValue,
  estimatePlayerWage,
  generateClubs,
  generateDomesticCup,
  generateDoubleRoundRobinFixtures,
  generateTier2Clubs,
  generateTransferMarket,
  generateYouthProspect,
  makeAttrsForPosition,
} from './worldGen.ts';

export const WORLD_VERSION = 2;
export const MAX_SQUAD_SIZE = 28;
export const TARGET_INITIAL_SQUAD_SIZE = 22;

/**
 * Single source of truth for displaying consistent specific position labels
 * (GK, LB, CB, RB, LWB, RWB, DM, CM, CAM, LW, RW, ST) everywhere across the UI.
 */
export function getPlayerPositionLabel(
  player: Pick<ManagedPlayer, 'id' | 'isStarter' | 'starterSlot' | 'positionGroup' | 'defaultRole' | 'preferredPosition'>,
  slots?: FormationSlot[]
): string {
  if (player.isStarter && slots && player.starterSlot >= 0 && slots[player.starterSlot]?.label) {
    return slots[player.starterSlot].label;
  }
  if (player.preferredPosition) return player.preferredPosition;
  return derivePreferredPosition(player.positionGroup, player.defaultRole, player.id);
}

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
          staff: c.staff ? c.staff.map((st) => ({ ...st })) : undefined,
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
    cup: state.cup
      ? { ...state.cup, fixtures: state.cup.fixtures.map((f) => ({ ...f })) }
      : undefined,
    tier2Clubs: state.tier2Clubs ? state.tier2Clubs.map((c) => ({ ...c })) : undefined,
    inbox: (state.inbox ?? []).map((m) => ({ ...m })),
    transferBids: (state.transferBids ?? []).map((b) => ({ ...b })),
    sponsorDeals: (state.sponsorDeals ?? []).map((d) => ({ ...d })),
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

  const entryGrantTotal = COMPETITION_PAYOUTS.leagueEntryBase + COMPETITION_PAYOUTS.cupEntry;
  userClub.cash += entryGrantTotal;

  const initialLedger: FinanceEntry[] = [
    {
      id: `fin-cup-entry-${seed}-s1`,
      season: 1,
      week: 1,
      category: 'Competition Entry',
      description: 'Domestic Cup registration & entry fee',
      amount: COMPETITION_PAYOUTS.cupEntry,
    },
    {
      id: `fin-lg-entry-${seed}-s1`,
      season: 1,
      week: 1,
      category: 'Competition Entry',
      description: 'Premier Division Season 1 participation grant',
      amount: COMPETITION_PAYOUTS.leagueEntryBase,
    },
    {
      id: `fin-init-${seed}`,
      season: 1,
      week: 1,
      category: 'Board Grant',
      description: 'Season opening board allocation',
      amount: userClub.transferBudget,
    },
  ];

  const initialSocial = generateInitialSocialFeed(userClub, managerName, seed);
  const initialSponsors = generateInitialSponsorOffers(seed, userClub, 1);
  const initialInbox = buildWelcomeInbox(userClub, managerName, seed, initialSponsors, 1);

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
    cup: generateDomesticCup(clubs, clubOrder, 1, seed),
    tier2Clubs: generateTier2Clubs(),
    inbox: initialInbox,
    transferBids: [],
    sponsorDeals: initialSponsors,
    worldVersion: WORLD_VERSION,
    lastUpdatedAt: new Date().toISOString(),
  };
}

/**
 * Ensures older localStorage saves safely pick up new FM/FIFA Manager fields.
 */
export function normalizeCareer(raw: CareerState): CareerState {
  const needsV2 = (raw.worldVersion ?? 1) < WORLD_VERSION;
  const rng = new SeededRNG((raw.seed ?? 202601) + 991);
  const clubs: Record<string, Club> = {};

  for (const [id, c] of Object.entries(raw.clubs)) {
    const slots = getEffectiveSlots(c.tactic);
    const updatedPlayers: ManagedPlayer[] = c.players.map((p) => {
      let attrs = { ...p.attrs };
      let ovr = p.overall;
      let pot = p.potential;
      let value = p.value;
      let wage = p.wagePerWeek;

      if (needsV2) {
        // Detect flat/cloned physical attributes (e.g. all 6 identical like S. Morales) and re-roll distinct stats
        const phys = [attrs.pace, attrs.acceleration, attrs.agility, attrs.balance, attrs.stamina, attrs.strength];
        const physSpread = Math.max(...phys) - Math.min(...phys);
        if (physSpread <= 3) {
          attrs = makeAttrsForPosition(rng, p.positionGroup, p.overall, p.defaultRole);
          ovr = computePlayerOverall(attrs, p.positionGroup);
          pot = Math.max(ovr, p.potential);
        }
        value = estimatePlayerValue(ovr, p.age, pot);
        wage = estimatePlayerWage(ovr, p.age);
      }

      const preferredPosition =
        p.preferredPosition ??
        (p.isStarter && slots[p.starterSlot]?.label
          ? slots[p.starterSlot].label
          : derivePreferredPosition(p.positionGroup, p.defaultRole, p.id));

      return {
        ...p,
        attrs,
        overall: ovr,
        potential: pot,
        value,
        wagePerWeek: wage,
        preferredPosition,
        yellowCards: p.yellowCards ?? 0,
        redCards: p.redCards ?? 0,
        suspendedWeeks: p.suspendedWeeks ?? 0,
      };
    });

    // Top up older 16-player squads to 22 players for real rotation
    if (needsV2 && updatedPlayers.length < TARGET_INITIAL_SQUAD_SIZE) {
      const benchSpecs: Array<{ group: PositionGroup; role: RoleId; pos: string }> = [
        { group: 'DEF', role: 'FB',  pos: 'LB' },
        { group: 'DEF', role: 'CD',  pos: 'CB' },
        { group: 'DEF', role: 'WB',  pos: 'RB' },
        { group: 'MID', role: 'DM',  pos: 'DM' },
        { group: 'MID', role: 'BBM', pos: 'CM' },
        { group: 'MID', role: 'AM',  pos: 'CAM' },
        { group: 'FWD', role: 'W',   pos: 'RW' },
      ];
      const baseRating = Math.round(
        updatedPlayers.reduce((s, p) => s + p.overall, 0) / Math.max(1, updatedPlayers.length)
      );
      const usedNums = new Set(updatedPlayers.map((p) => p.number));
      let specIdx = 0;
      while (updatedPlayers.length < TARGET_INITIAL_SQUAD_SIZE && specIdx < benchSpecs.length) {
        const spec = benchSpecs[specIdx++];
        let num = 17 + specIdx;
        while (usedNums.has(num)) num++;
        usedNums.add(num);
        updatedPlayers.push(
          createManagedPlayer(
            rng,
            `${id}-d${specIdx}-v2`,
            num,
            spec.group,
            Math.max(48, baseRating - rng.int(2, 7)),
            false,
            -1,
            { defaultRole: spec.role, preferredPosition: spec.pos }
          )
        );
      }
    }

    const wageTotal = updatedPlayers.reduce(
      (s, p) => s + (p.loanOutClubName ? Math.round(p.wagePerWeek * 0.4) : p.wagePerWeek),
      0
    );
    const facBase = c.reputation >= 78 ? 3 : c.reputation >= 64 ? 2 : 1;
    clubs[id] = {
      ...c,
      players: updatedPlayers,
      wageBudgetPerWeek: needsV2
        ? Math.round((wageTotal * 1.32) / 1000) * 1000
        : c.wageBudgetPerWeek ?? Math.round((wageTotal * 1.25) / 1000) * 1000,
      ticketPriceTier: c.ticketPriceTier ?? 'standard',
      facilities: c.facilities ?? {
        training: facBase,
        youth: facBase,
        stadium: c.capacity >= 45000 ? 4 : c.capacity >= 36000 ? 3 : c.capacity >= 29000 ? 2 : 1,
        medical: facBase,
      },
      staff:
        c.staff && c.staff.length > 0
          ? c.staff
          : generateDefaultClubStaff(raw.seed ?? 202601, id, c.reputation),
      honours: c.honours ?? getClubHonours(c),
    };
  }

  const userClub = clubs[raw.userClubId];
  const transferMarket = needsV2
    ? (raw.transferMarket ?? []).map((l) => {
        const p = l.player;
        const val = estimatePlayerValue(p.overall, p.age, p.potential);
        const wage = estimatePlayerWage(p.overall, p.age);
        return {
          ...l,
          player: {
            ...p,
            value: val,
            wagePerWeek: wage,
            preferredPosition:
              p.preferredPosition ?? derivePreferredPosition(p.positionGroup, p.defaultRole, p.id),
          },
          askingPrice:
            l.sellerClubId === null
              ? Math.round((val * 0.25) / 50000) * 50000
              : Math.round((val * 1.08) / 50000) * 50000,
        };
      })
    : raw.transferMarket;

  return {
    ...raw,
    clubs,
    transferMarket,
    socialFeed:
      raw.socialFeed && raw.socialFeed.length > 0
        ? raw.socialFeed
        : userClub
          ? generateInitialSocialFeed(userClub, raw.managerName, raw.seed)
          : [],
    achievements: raw.achievements ?? [],
    youthAcademy:
      raw.youthAcademy && raw.youthAcademy.length > 0
        ? raw.youthAcademy.map((y) =>
            needsV2
              ? {
                  ...y,
                  value: estimatePlayerValue(y.overall, y.age, y.potential),
                  wagePerWeek: estimatePlayerWage(y.overall, y.age),
                  preferredPosition:
                    y.preferredPosition ?? derivePreferredPosition(y.positionGroup, y.defaultRole, y.id),
                }
              : y
          )
        : userClub
          ? generateAcademyPool(raw.seed, raw.season, raw.currentWeek, userClub)
          : [],
    boardFundsRequestedSeason: raw.boardFundsRequestedSeason ?? 0,
    teamTalkUsedWeek: raw.teamTalkUsedWeek ?? 0,
    cup: raw.cup ?? generateDomesticCup(clubs, raw.clubOrder, raw.season, raw.seed),
    tier2Clubs: raw.tier2Clubs && raw.tier2Clubs.length > 0 ? raw.tier2Clubs : generateTier2Clubs(),
    inbox:
      raw.inbox && raw.inbox.length > 0
        ? raw.inbox
        : userClub
          ? buildWelcomeInbox(
              userClub,
              raw.managerName,
              raw.seed,
              raw.sponsorDeals && raw.sponsorDeals.length > 0
                ? raw.sponsorDeals
                : generateInitialSponsorOffers(raw.seed, userClub, raw.season),
              raw.season
            )
          : [],
    transferBids: raw.transferBids ?? [],
    sponsorDeals:
      raw.sponsorDeals && raw.sponsorDeals.length > 0
        ? raw.sponsorDeals
        : userClub
          ? generateInitialSponsorOffers(raw.seed, userClub, raw.season)
          : [],
    worldVersion: WORLD_VERSION,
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

export function getClubWeeklyFinanceProjection(
  club: Club,
  sponsorDeals?: SponsorDeal[]
): ClubFinanceProjection {
  const tier = TICKET_TIERS[club.ticketPriceTier ?? 'standard'];
  const avgFill = (tier.fillMin + tier.fillMax) / 2;
  const expectedAttendance = Math.round(club.capacity * avgFill);
  const expectedHomeGate = Math.round((expectedAttendance * tier.price) / 1000) * 1000;
  const weeklyMatchdayAvg = Math.round(expectedHomeGate / 2);

  const weeklyTvRights = Math.round((club.reputation * 1650) / 1000) * 1000;
  const activeDealWeekly = getActiveSponsorWeeklyFee(sponsorDeals);
  const weeklySponsorship =
    Math.round((club.weeklySponsorIncome * 0.72) / 1000) * 1000 + activeDealWeekly;
  const weeklyMerchandise = Math.round((club.reputation * 900 + (club.facilities?.stadium ?? 2) * 9000) / 1000) * 1000;
  const weeklyTotalIncome = weeklyMatchdayAvg + weeklyTvRights + weeklySponsorship + weeklyMerchandise;

  const weeklyWages = getWeeklyWageBill(club);
  const facSum =
    (club.facilities?.training ?? 2) +
    (club.facilities?.youth ?? 2) +
    (club.facilities?.stadium ?? 2) +
    (club.facilities?.medical ?? 2);
  const staffBonuses = getStaffBonusSummary(club);
  const weeklyStaffAndAcademy = Math.round((facSum * 20000 + staffBonuses.weeklyStaffWages) / 1000) * 1000;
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
  return club.players.reduce(
    (sum, p) => sum + (p.loanOutClubName ? Math.round(p.wagePerWeek * 0.4) : p.wagePerWeek),
    0
  );
}

export function getTier2Table(state: CareerState): Tier2Club[] {
  return [...(state.tier2Clubs ?? [])].sort((a, b) => {
    if (b.pts !== a.pts) return b.pts - a.pts;
    const bGd = b.gf - b.ga;
    const aGd = a.gf - a.ga;
    if (bGd !== aGd) return bGd - aGd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.name.localeCompare(b.name);
  });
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
  const staffBonus = getStaffBonusSummary(club);
  const growthFacilityMult = (0.85 + trainingLv * 0.14) * staffBonus.growthMult;
  const injuryFacilityMult = clamp(1.18 - medicalLv * 0.13, 0.52, 1.05) * staffBonus.injuryRiskMult;

  for (const p of club.players) {
    // Contract & negotiation refusal cooldown ticks
    if (p.contractWeeks > 0) p.contractWeeks = Math.max(0, p.contractWeeks - 1);
    if ((p.contractRefusedWeeks ?? 0) > 0) {
      p.contractRefusedWeeks = Math.max(0, (p.contractRefusedWeeks ?? 0) - 1);
    }
    if (staffBonus.moraleRecoveryBonus > 0 && p.morale < 88) {
      p.morale = clamp(p.morale + (rng.chance(0.45) ? staffBonus.moraleRecoveryBonus : 0), 35, 99);
    }

    // Suspension tick down
    if ((p.suspendedWeeks ?? 0) > 0) {
      p.suspendedWeeks = Math.max(0, (p.suspendedWeeks ?? 0) - 1);
      if (p.suspendedWeeks === 0 && isUserClub) {
        newsOut.unshift({
          id: `news-sus-end-${p.id}-s${season}w${week}`,
          season,
          week,
          headline: `${p.name} suspension complete`,
          detail: 'Player is eligible for matchday selection again.',
          tone: 'positive',
        });
      }
    }

    // Loan-out progression: gains match experience & grows 40% faster while away!
    if (p.loanOutClubName) {
      p.appearances += rng.chance(0.82) ? 1 : 0;
      p.fitness = clamp(p.fitness + 4, 80, 100);
      const loanHeadroom = Math.max(0, p.potential - p.overall);
      if (loanHeadroom > 0 && rng.chance(0.42)) {
        const pool = focusAttrs.balanced;
        const key = pool[rng.int(0, pool.length - 1)];
        const oldOvr = p.overall;
        p.attrs[key] = clamp(p.attrs[key] + 1, 20, 96);
        const newOvr = computePlayerOverall(p.attrs, p.positionGroup);
        if (newOvr > oldOvr) {
          p.overall = newOvr;
          p.seasonGrowth += newOvr - oldOvr;
          p.value = estimatePlayerValue(p.overall, p.age, p.potential);
        }
      }
      if ((p.loanWeeks ?? 0) > 0) {
        p.loanWeeks = Math.max(0, (p.loanWeeks ?? 0) - 1);
        if (p.loanWeeks === 0) {
          const from = p.loanOutClubName;
          p.loanOutClubName = undefined;
          p.loanWeeks = undefined;
          if (isUserClub) {
            newsOut.unshift({
              id: `news-loan-ret-${p.id}-s${season}w${week}`,
              season,
              week,
              headline: `${p.name} returns from loan at ${from}`,
              detail: `Now ${p.overall} OVR after gaining regular first-team minutes.`,
              tone: 'positive',
            });
          }
        }
      }
      continue;
    }

    // Injury recovery (medical center + head physio can shave an extra week!)
    if (p.injuryWeeks > 0) {
      const bonusChance = (medicalLv >= 4 ? 0.25 : 0) + staffBonus.extraRecoveryChance;
      const recoveryStep = bonusChance > 0 && rng.chance(bonusChance) ? 2 : 1;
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
          p.value = estimatePlayerValue(p.overall, p.age, p.potential);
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

function advanceTier2Week(state: CareerState, rng: SeededRNG): void {
  const list = state.tier2Clubs;
  if (!list || list.length < 2) return;
  const order = [...list];
  for (let i = order.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const t = order[i];
    order[i] = order[j];
    order[j] = t;
  }
  for (let i = 0; i + 1 < order.length; i += 2) {
    const h = order[i];
    const a = order[i + 1];
    const hLam = clamp(1.32 + (h.reputation - a.reputation) * 0.045 + 0.2, 0.4, 3.0);
    const aLam = clamp(1.12 + (a.reputation - h.reputation) * 0.045, 0.3, 2.8);
    const hg = samplePoisson(hLam, rng);
    const ag = samplePoisson(aLam, rng);
    h.played += 1; a.played += 1;
    h.gf += hg; h.ga += ag;
    a.gf += ag; a.ga += hg;
    if (hg > ag) { h.won += 1; h.pts += 3; a.lost += 1; }
    else if (ag > hg) { a.won += 1; a.pts += 3; h.lost += 1; }
    else { h.drawn += 1; h.pts += 1; a.drawn += 1; a.pts += 1; }
  }
}

function advanceDomesticCupWeek(
  state: CareerState,
  week: number,
  rng: SeededRNG,
  newNews: NewsItem[]
): void {
  if (!state.cup) state.cup = generateDomesticCup(state.clubs, state.clubOrder, state.season, state.seed);
  const cup: DomesticCupState = state.cup;
  const due = cup.fixtures.filter((f) => f.week === week && !f.played);
  if (due.length === 0) return;

  for (const fx of due) {
    const h = state.clubs[fx.homeClubId];
    const a = state.clubs[fx.awayClubId];
    if (!h || !a) continue;
    const res = simulateFixtureWithEngine(
      {
        id: fx.id,
        season: fx.season,
        week,
        homeClubId: h.id,
        awayClubId: a.id,
        seed: rng.int(100000, 999999),
        pitchCondition: 'lush',
        played: false,
        homeGoals: 0,
        awayGoals: 0,
      },
      h,
      a
    );
    fx.played = true;
    fx.homeGoals = res.homeGoals;
    fx.awayGoals = res.awayGoals;
    if (res.homeGoals > res.awayGoals) fx.winnerClubId = h.id;
    else if (res.awayGoals > res.homeGoals) fx.winnerClubId = a.id;
    else {
      // Extra time first (45% chance a winner is found in AET)
      fx.extraTime = true;
      if (rng.chance(0.45)) {
        if (rng.chance(0.54)) {
          fx.homeGoals += 1;
          fx.winnerClubId = h.id;
        } else {
          fx.awayGoals += 1;
          fx.winnerClubId = a.id;
        }
      } else {
        // Penalty shootout
        fx.decidedByPens = true;
        let hp = rng.int(3, 5);
        let ap = rng.int(3, 5);
        if (hp === ap) {
          if (rng.chance(0.5)) hp += 1;
          else ap += 1;
        }
        fx.penHomeGoals = hp;
        fx.penAwayGoals = ap;
        fx.winnerClubId = hp > ap ? h.id : a.id;
      }
    }

    const involvesUser = h.id === state.userClubId || a.id === state.userClubId;
    if (involvesUser) {
      const userWon = fx.winnerClubId === state.userClubId;
      const suffix = fx.decidedByPens
        ? ` (AET, ${fx.penHomeGoals}–${fx.penAwayGoals} pens)`
        : fx.extraTime
          ? ' (AET)'
          : '';
      newNews.unshift({
        id: `news-cup-${fx.id}`,
        season: state.season,
        week,
        headline: `Cup ${fx.round}: ${h.shortName} ${fx.homeGoals}–${fx.awayGoals} ${a.shortName}${suffix}`,
        detail: userWon
          ? fx.round === 'FINAL'
            ? `CHAMPIONS! You lifted the Domestic Cup and earned ${formatCurrency(COMPETITION_PAYOUTS.cupWinner)}!`
            : `Through to the next round of the Domestic Cup!`
          : `Eliminated from the Domestic Cup in ${fx.round}.`,
        tone: userWon ? 'positive' : 'warning',
      });

      const userClub = state.clubs[state.userClubId];
      if (!state.inbox) state.inbox = [];

      // Award Domestic Cup round progression & runner-up payouts
      let roundPayout = 0;
      let payoutLabel = '';
      if (userWon && fx.round === 'R1') {
        roundPayout = COMPETITION_PAYOUTS.cupR1Advance;
        payoutLabel = 'Domestic Cup Round 1 progression bonus';
      } else if (userWon && fx.round === 'QF') {
        roundPayout = COMPETITION_PAYOUTS.cupQFAdvance;
        payoutLabel = 'Domestic Cup Quarter-Final victory bonus';
      } else if (userWon && fx.round === 'SF') {
        roundPayout = COMPETITION_PAYOUTS.cupSFAdvance;
        payoutLabel = 'Domestic Cup Semi-Final victory bonus';
      } else if (!userWon && fx.round === 'FINAL') {
        roundPayout = COMPETITION_PAYOUTS.cupRunnerUp;
        payoutLabel = 'Domestic Cup runner-up prize money';
      }

      if (roundPayout > 0 && userClub) {
        userClub.cash += roundPayout;
        userClub.transferBudget += Math.round(roundPayout * 0.55);
        state.finances.unshift({
          id: `fin-cup-${fx.id}`,
          season: state.season,
          week,
          category: 'Prize Money',
          description: payoutLabel,
          amount: roundPayout,
        });
      }

      // Sponsor win bonus on Domestic Cup win
      const cupWinSponsorBonus = userWon ? getActiveSponsorWinBonus(state.sponsorDeals) : 0;
      if (cupWinSponsorBonus > 0 && userClub) {
        userClub.cash += cupWinSponsorBonus;
        state.finances.unshift({
          id: `fin-spn-cupwin-${fx.id}`,
          season: state.season,
          week,
          category: 'Sponsorship',
          description: `Sponsor win bonus — Domestic Cup ${fx.round}`,
          amount: cupWinSponsorBonus,
        });
      }

      state.inbox.unshift({
        id: `msg-cup-${fx.id}`,
        season: state.season,
        week,
        category: 'competition',
        senderName: 'Domestic Cup Committee',
        senderRole: 'Competition Desk',
        subject: `Cup ${fx.round}: ${h.shortName} ${fx.homeGoals}–${fx.awayGoals} ${a.shortName}${suffix}`,
        body: userWon
          ? `Congratulations! ${userClub?.name ?? 'Your club'} defeated ${h.id === state.userClubId ? a.name : h.name} in the ${fx.round}.${roundPayout > 0 ? `\n\n• Progression Payout: ${formatCurrency(roundPayout)} credited to club finances.` : ''}${cupWinSponsorBonus > 0 ? `\n• Sponsor Win Bonus: ${formatCurrency(cupWinSponsorBonus)} credited.` : ''}`
          : `${userClub?.name ?? 'Your club'} bowed out of the Domestic Cup in the ${fx.round}.${roundPayout > 0 ? `\n\n• Runner-up Prize Money: ${formatCurrency(roundPayout)} credited to club finances.` : ''}`,
        read: false,
        tone: userWon ? 'positive' : 'warning',
      });
    }
  }

  // Build next knockout round
  const winners = due.map((f) => f.winnerClubId).filter((id): id is string => Boolean(id));
  const mkMatch = (id: string, round: CupFixture['round'], wk: number, hId: string, aId: string): CupFixture => ({
    id,
    season: state.season,
    round,
    week: wk,
    homeClubId: hId,
    awayClubId: aId,
    homeName: state.clubs[hId]?.name ?? hId,
    awayName: state.clubs[aId]?.name ?? aId,
    played: false,
    homeGoals: 0,
    awayGoals: 0,
  });

  if (week === 5 && winners.length === 4) {
    const byRep = [...state.clubOrder].sort(
      (a, b) => (state.clubs[b]?.reputation ?? 50) - (state.clubs[a]?.reputation ?? 50)
    );
    const byes = byRep.slice(0, 4);
    for (let i = 0; i < 4; i++) {
      cup.fixtures.push(mkMatch(`cup-s${state.season}-qf-${i + 1}`, 'QF', 10, byes[i], winners[i]));
    }
  } else if (week === 10 && winners.length === 4) {
    cup.fixtures.push(mkMatch(`cup-s${state.season}-sf-1`, 'SF', 15, winners[0], winners[1]));
    cup.fixtures.push(mkMatch(`cup-s${state.season}-sf-2`, 'SF', 15, winners[2], winners[3]));
  } else if (week === 15 && winners.length === 2) {
    cup.fixtures.push(mkMatch(`cup-s${state.season}-final`, 'FINAL', 20, winners[0], winners[1]));
  } else if (week === 20 && winners.length === 1) {
    const winId = winners[0];
    const winClub = state.clubs[winId];
    cup.winnerClubId = winId;
    cup.winnerName = winClub?.name ?? winId;
    if (winId === state.userClubId && winClub) {
      const prize = COMPETITION_PAYOUTS.cupWinner;
      winClub.cash += prize;
      winClub.transferBudget += Math.round(prize * 0.7);
      state.finances.unshift({
        id: `fin-cup-s${state.season}`,
        season: state.season,
        week,
        category: 'Prize Money',
        description: 'Domestic Cup winners prize money',
        amount: prize,
      });
      if (!state.inbox) state.inbox = [];
      state.inbox.unshift({
        id: `msg-cup-win-s${state.season}`,
        season: state.season,
        week,
        category: 'competition',
        senderName: 'Domestic Cup Committee',
        senderRole: 'Competition Desk',
        subject: `Domestic Cup Champions — ${formatCurrency(prize)} Prize Paid`,
        body: `Your victory in the Domestic Cup Final earned ${winClub.name} ${formatCurrency(prize)} in prize money (70% added to transfer budget) and another major honour for the trophy cabinet.`,
        read: false,
        tone: 'positive',
      });
      const honours = winClub.honours ?? getClubHonours(winClub);
      const idx = honours.findIndex((h) => h.label === 'Domestic Cup');
      const yr = 2026 + state.season;
      if (idx >= 0) honours[idx] = { ...honours[idx], count: honours[idx].count + 1, lastYear: yr };
      else honours.unshift({ label: 'Domestic Cup', count: 1, lastYear: yr });
      winClub.honours = honours;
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

    // Attribute goals: use real live 2D/3D scorer IDs when available!
    const creditGoals = (club: Club, goals: number, liveScorerIds?: string[]) => {
      if (goals <= 0) return;
      if (liveScorerIds && liveScorerIds.length > 0) {
        let credited = 0;
        for (const pid of liveScorerIds) {
          const pl = club.players.find((p) => p.id === pid);
          if (pl) {
            pl.seasonGoals += 1;
            credited += 1;
          }
        }
        if (credited >= goals) return;
        goals -= credited;
      }
      const scorers = club.players.filter((p) => p.isStarter && p.positionGroup !== 'GK');
      for (let g = 0; g < goals; g++) {
        const fwds = scorers.filter((p) => p.positionGroup === 'FWD');
        const pool = fwds.length > 0 && rng.chance(0.68) ? fwds : scorers;
        const pick = pool[rng.int(0, Math.max(0, pool.length - 1))];
        if (pick) pick.seasonGoals += 1;
      }
    };
    const isLiveUserResult = Boolean(isUserMatch && userResult && userResult.fixtureId === fixture.id);
    creditGoals(home, result.homeGoals, isLiveUserResult ? result.goalScorerIdsHome : undefined);
    creditGoals(away, result.awayGoals, isLiveUserResult ? result.goalScorerIdsAway : undefined);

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

    // Match discipline & matchday injuries: use real live 2D/3D events when played live!
    const applyBookingToPlayer = (p: ManagedPlayer, type: 'yellow' | 'red', clubIsUser: boolean) => {
      if (type === 'yellow') {
        p.yellowCards = (p.yellowCards ?? 0) + 1;
        if (p.yellowCards % 5 === 0) {
          p.suspendedWeeks = Math.max(p.suspendedWeeks ?? 0, 1);
          if (clubIsUser) {
            newNews.unshift({
              id: `news-yban-${p.id}-s${state.season}w${week}`,
              season: state.season,
              week,
              headline: `${p.name} suspended (5 yellow cards)`,
              detail: 'Accumulated 5 bookings — banned for the next matchweek.',
              tone: 'warning',
            });
          }
        }
      } else {
        p.redCards = (p.redCards ?? 0) + 1;
        const ban = rng.chance(0.35) ? 2 : 1;
        p.suspendedWeeks = Math.max(p.suspendedWeeks ?? 0, ban);
        if (clubIsUser) {
          newNews.unshift({
            id: `news-red-${p.id}-s${state.season}w${week}`,
            season: state.season,
            week,
            headline: `${p.name} sent off — ${ban}-match ban`,
            detail: 'Suspended following a red card. Rotate a replacement into the Starting XI.',
            tone: 'warning',
          });
        }
      }
    };

    const applyMatchInjuries = (club: Club, clubIsUser: boolean, liveIds?: string[]) => {
      const physioMult = getStaffBonusSummary(club).injuryRiskMult;
      if (liveIds && liveIds.length > 0) {
        for (const pid of liveIds) {
          const pl = club.players.find((p) => p.id === pid);
          if (!pl || pl.injuryWeeks > 0) continue;
          const wks = rng.int(1, 4);
          pl.injuryWeeks = wks;
          if (clubIsUser) {
            newNews.unshift({
              id: `news-minj-${pl.id}-s${state.season}w${week}`,
              season: state.season,
              week,
              headline: `${pl.name} injured in match (${wks}w out)`,
              detail: 'Picked up a knock during the fixture. Medical staff recommend rotation.',
              tone: 'warning',
            });
          }
        }
        return;
      }
      for (const p of club.players) {
        if (!p.isStarter || p.loanOutClubName || p.injuryWeeks > 0) continue;
        const risk = 0.008 * physioMult * (p.fitness < 62 ? 2.4 : 1.0);
        if (rng.chance(risk)) {
          const wks = rng.int(1, 3);
          p.injuryWeeks = wks;
          if (clubIsUser) {
            newNews.unshift({
              id: `news-minj-${p.id}-s${state.season}w${week}`,
              season: state.season,
              week,
              headline: `${p.name} injured in match (${wks}w out)`,
              detail: 'Sustained a muscular knock during the fixture.',
              tone: 'warning',
            });
          }
        }
      }
    };

    if (isLiveUserResult && (result.yellowCardPlayerIds || result.redCardPlayerIds)) {
      const yIds = result.yellowCardPlayerIds ?? [];
      const rIds = result.redCardPlayerIds ?? [];
      for (const pid of yIds) {
        const hp = home.players.find((p) => p.id === pid);
        if (hp) applyBookingToPlayer(hp, 'yellow', home.id === state.userClubId);
        const ap = away.players.find((p) => p.id === pid);
        if (ap) applyBookingToPlayer(ap, 'yellow', away.id === state.userClubId);
      }
      for (const pid of rIds) {
        const hp = home.players.find((p) => p.id === pid);
        if (hp) applyBookingToPlayer(hp, 'red', home.id === state.userClubId);
        const ap = away.players.find((p) => p.id === pid);
        if (ap) applyBookingToPlayer(ap, 'red', away.id === state.userClubId);
      }
    } else {
      const applyCardsSim = (club: Club, clubIsUser: boolean) => {
        const pressMod = 0.75 + club.tactic.pressing / 120;
        for (const p of club.players) {
          if (!p.isStarter || p.loanOutClubName || p.injuryWeeks > 0 || (p.suspendedWeeks ?? 0) > 0) continue;
          const aggMod = 0.55 + p.attrs.aggression / 100;
          const yellowChance = (p.positionGroup === 'GK' ? 0.015 : 0.095) * aggMod * pressMod;
          if (rng.chance(yellowChance)) applyBookingToPlayer(p, 'yellow', clubIsUser);
          else if (p.positionGroup !== 'GK' && rng.chance(0.008 * aggMod * pressMod)) {
            applyBookingToPlayer(p, 'red', clubIsUser);
          }
        }
      };
      applyCardsSim(home, home.id === state.userClubId);
      applyCardsSim(away, away.id === state.userClubId);
    }

    applyMatchInjuries(home, home.id === state.userClubId, isLiveUserResult ? result.injuredPlayerIds : undefined);
    applyMatchInjuries(away, away.id === state.userClubId, isLiveUserResult ? result.injuredPlayerIds : undefined);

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

      // Sponsor per-win bonus on league victories
      if (userWon) {
        const winBonus = getActiveSponsorWinBonus(state.sponsorDeals);
        if (winBonus > 0) {
          const uClub = state.clubs[state.userClubId];
          uClub.cash += winBonus;
          state.finances.unshift({
            id: `fin-spn-win-s${state.season}w${week}`,
            season: state.season,
            week,
            category: 'Sponsorship',
            description: `Sponsor win bonuses (${home.shortName} ${result.homeGoals}–${result.awayGoals} ${away.shortName})`,
            amount: winBonus,
          });
        }
      }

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
  const proj = getClubWeeklyFinanceProjection(userClub, state.sponsorDeals);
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
  state.finances = state.finances.slice(0, 140);

  // Training, fatigue, injuries & attribute development across all clubs
  for (const id of state.clubOrder) {
    const club = state.clubs[id];
    const plan: TrainingPlan = id === state.userClubId ? state.training : { focus: 'balanced', intensity: 'normal' };
    applyTrainingAndRecovery(club, plan, id === state.userClubId, rng, newNews, state.season, week, true);
  }

  // Domestic Cup knockout round (Weeks 5, 10, 15, 20) & Championship (Tier 2) background league
  advanceDomesticCupWeek(state, week, rng, newNews);
  advanceTier2Week(state, rng);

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
      cupWinnerName: state.cup?.winnerName,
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

  // --- Inbox maintenance, AI transfer bids, and sponsor offers ---
  if (!state.inbox) state.inbox = [];
  if (!state.transferBids) state.transferBids = [];
  if (!state.sponsorDeals) state.sponsorDeals = [];

  // Expire stale pending AI transfer bids
  for (const bid of state.transferBids) {
    if (bid.status === 'pending' && state.currentWeek >= bid.expiresWeek) {
      bid.status = 'expired';
      const msg = state.inbox.find((m) => m.linkedBidId === bid.id);
      if (msg && !msg.actionTakenLabel) {
        msg.actionTakenLabel = 'Expired';
        msg.requiresAction = false;
      }
    }
  }

  // Mirror notable news events (suspensions, red cards, injuries, loans, season finish) into Inbox
  const inboxAdditions: InboxMessage[] = [];
  for (const item of newNews) {
    const hLow = item.headline.toLowerCase();
    const isCup = hLow.includes('cup ');
    const isSquadAlert =
      hLow.includes('suspended') ||
      hLow.includes('red card') ||
      hLow.includes('injured') ||
      hLow.includes('injury') ||
      hLow.includes('returned from loan');
    const isSeasonEnd = hLow.includes('season ') && hLow.includes('complete');
    if (isCup) continue; // Already pushed detailed cup message above
    if (isSquadAlert || isSeasonEnd) {
      inboxAdditions.push({
        id: `msg-${item.id}`,
        season: item.season,
        week: item.week,
        category: isSeasonEnd ? 'competition' : 'squad',
        senderName: isSeasonEnd ? 'League Board' : 'Medical & Selection Desk',
        senderRole: isSeasonEnd ? 'End of Season Review' : 'First Team Staff',
        subject: item.headline,
        body: item.detail,
        read: false,
        tone: item.tone,
      });
    }
  }

  // Periodically generate an AI transfer bid for one of the user's players
  if (state.currentWeek <= state.totalWeeks) {
    const bidChance = week <= 12 ? 0.42 : 0.30;
    if (rng.chance(bidChance)) {
      const generated = generateAiTransferBid(state, rng);
      if (generated) {
        state.transferBids.unshift(generated.bid);
        inboxAdditions.unshift(generated.message);
        newNews.unshift({
          id: `news-${generated.bid.id}`,
          season: state.season,
          week: Math.min(state.currentWeek, state.totalWeeks),
          headline: `${generated.bid.buyerClubName} bid ${formatCurrency(generated.bid.offerFee)} for ${generated.bid.playerName}`,
          detail: `Check your Inbox to accept, counter, or reject the transfer offer.`,
          tone: 'neutral',
        });
      }
    }

    // Occasionally deliver a new commercial sponsor offer for any open slot
    if (rng.chance(0.18)) {
      const allSlots: SponsorSlot[] = ['front_of_shirt', 'sleeve', 'training_kit', 'stadium_naming'];
      const openSlots = allSlots.filter(
        (slot) =>
          !state.sponsorDeals!.some(
            (d) => d.slot === slot && (d.status === 'active' || d.status === 'offered')
          )
      );
      if (openSlots.length > 0) {
        const chosenSlot = openSlots[rng.int(0, openSlots.length - 1)];
        const newDeal = generateSponsorOffer(state.seed, userClub, chosenSlot, state.season, week, rng.int(2, 99));
        state.sponsorDeals.unshift(newDeal);
        inboxAdditions.unshift({
          id: `msg-spn-${newDeal.id}`,
          season: state.season,
          week,
          category: 'commercial',
          senderName: newDeal.sponsorName,
          senderRole: 'Commercial Partner',
          subject: `${SPONSOR_SLOT_META[chosenSlot].label} Sponsorship Offer — ${newDeal.sponsorName}`,
          body: `${newDeal.description}\n\n• Upfront Signing Bonus: ${formatCurrency(newDeal.upfrontBonus)}\n• Weekly Income: ${formatCurrency(newDeal.weeklyFee)}/wk\n• Win Bonus: ${formatCurrency(newDeal.winBonusPerMatch)} per competitive win\n• Term: ${newDeal.durationSeasons} season${newDeal.durationSeasons > 1 ? 's' : ''}`,
          read: false,
          requiresAction: true,
          linkedSponsorId: newDeal.id,
          tone: 'positive',
        });
      }
    }
  }

  state.inbox = [...inboxAdditions, ...state.inbox].slice(0, 60);
  state.transferBids = state.transferBids.slice(0, 30);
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

  // Promotion / Relegation between Premier Division & Championship (Tier 2)
  const finalTable = computeLeagueTable(prevState);
  const relCandidates = finalTable.filter((r) => r.clubId !== state.userClubId).slice(-2);
  const tier2Sorted = getTier2Table(state);
  const promotedT2 = tier2Sorted.slice(0, 2);
  const promotedNames: string[] = [];
  const relegatedNames: string[] = [];

  if (relCandidates.length === 2 && promotedT2.length === 2 && state.tier2Clubs) {
    const newTier2: Tier2Club[] = tier2Sorted.slice(2).map((c) => ({
      ...c,
      played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, pts: 0,
    }));

    for (let i = 0; i < 2; i++) {
      const dropRow = relCandidates[i];
      const dropClub = state.clubs[dropRow.clubId];
      const upClub = promotedT2[i];
      if (!dropClub || !upClub) continue;

      relegatedNames.push(dropClub.name);
      promotedNames.push(upClub.name);

      // Push relegated club into Tier 2 pool
      newTier2.push({
        id: dropClub.id,
        name: dropClub.name,
        shortName: dropClub.shortName,
        city: dropClub.city,
        stadium: dropClub.stadium,
        capacity: dropClub.capacity,
        primaryColor: dropClub.primaryColor,
        secondaryColor: dropClub.secondaryColor,
        gkColor: dropClub.gkColor,
        reputation: Math.max(44, dropClub.reputation - 4),
        played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, pts: 0,
      });

      // Build fresh 22-player squad for promoted Tier 2 club if not already in state.clubs
      if (!state.clubs[upClub.id]) {
        const players: ManagedPlayer[] = [];
        const baseSpecs: Array<{ group: PositionGroup; role: RoleId; pos: string }> = [
          { group: 'GK',  role: 'GK',  pos: 'GK' },
          { group: 'DEF', role: 'FB',  pos: 'LB' },
          { group: 'DEF', role: 'CD',  pos: 'CB' },
          { group: 'DEF', role: 'BPD', pos: 'CB' },
          { group: 'DEF', role: 'FB',  pos: 'RB' },
          { group: 'MID', role: 'DM',  pos: 'DM' },
          { group: 'MID', role: 'CM',  pos: 'CM' },
          { group: 'MID', role: 'BBM', pos: 'CM' },
          { group: 'FWD', role: 'W',   pos: 'LW' },
          { group: 'FWD', role: 'W',   pos: 'RW' },
          { group: 'FWD', role: 'P',   pos: 'ST' },
          { group: 'GK',  role: 'GK',  pos: 'GK' },
          { group: 'DEF', role: 'FB',  pos: 'LB' },
          { group: 'DEF', role: 'CD',  pos: 'CB' },
          { group: 'DEF', role: 'CD',  pos: 'CB' },
          { group: 'DEF', role: 'WB',  pos: 'RB' },
          { group: 'MID', role: 'DM',  pos: 'DM' },
          { group: 'MID', role: 'CM',  pos: 'CM' },
          { group: 'MID', role: 'BBM', pos: 'CM' },
          { group: 'MID', role: 'AM',  pos: 'CAM' },
          { group: 'FWD', role: 'W',   pos: 'LW' },
          { group: 'FWD', role: 'P',   pos: 'ST' },
        ];
        baseSpecs.forEach((spec, idx) => {
          players.push(
            createManagedPlayer(
              rng,
              `${upClub.id}-${idx + 1}`,
              idx + 1,
              spec.group,
              (idx < 11 ? 57 : 52) + rng.int(-3, 4),
              idx < 11,
              idx < 11 ? idx : -1,
              { defaultRole: spec.role, preferredPosition: spec.pos }
            )
          );
        });
        const wageTotal = players.reduce((s, p) => s + p.wagePerWeek, 0);
        const promClub: Club = {
          id: upClub.id,
          name: upClub.name,
          shortName: upClub.shortName,
          city: upClub.city,
          stadium: upClub.stadium,
          capacity: upClub.capacity,
          primaryColor: upClub.primaryColor,
          secondaryColor: upClub.secondaryColor,
          gkColor: upClub.gkColor,
          reputation: Math.min(62, upClub.reputation + 5),
          cash: 14000000,
          transferBudget: 10000000,
          wageBudgetPerWeek: Math.round((wageTotal * 1.28) / 1000) * 1000,
          ticketPriceTier: 'standard',
          facilities: { training: 2, youth: 2, stadium: 2, medical: 2 },
          weeklySponsorIncome: 250000,
          styleLabel: 'Newly Promoted',
          defaultFormation: '4-3-3',
          boardTargetRank: 10,
          players,
          tactic: { ...dropClub.tactic, assignments: dropClub.tactic.assignments.map((a) => ({ ...a })) },
        };
        ensureClubLineupAndTactic(promClub);
        state.clubs[upClub.id] = promClub;
      }

      const oIdx = state.clubOrder.indexOf(dropRow.clubId);
      if (oIdx >= 0) state.clubOrder[oIdx] = upClub.id;
    }

    state.tier2Clubs = newTier2;
    if (state.seasonHistory[0] && state.seasonHistory[0].season === prevState.season) {
      state.seasonHistory[0].promotedNames = promotedNames;
      state.seasonHistory[0].relegatedNames = relegatedNames;
    }
  }

  for (const id of state.clubOrder) {
    const club = state.clubs[id];
    const survivors: ManagedPlayer[] = [];
    for (const p of club.players) {
      p.age += 1;
      p.seasonGrowth = 0;
      p.appearances = 0;
      p.seasonGoals = 0;
      p.seasonCleanSheets = 0;
      p.yellowCards = 0;
      p.redCards = 0;
      p.suspendedWeeks = 0;
      p.loanOutClubName = undefined;
      p.loanWeeks = undefined;
      p.fitness = 100;
      p.injuryWeeks = 0;
      p.morale = 76;
      if ((p.age >= 34 || (p.age >= 33 && p.overall < 59)) && club.players.length > 16) {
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
          p.attrs.acceleration = Math.max(30, p.attrs.acceleration - rng.int(1, 2));
          p.attrs.stamina = Math.max(32, p.attrs.stamina - 1);
          p.attrs.agility = Math.max(32, p.attrs.agility - 1);
          p.overall = computePlayerOverall(p.attrs, p.positionGroup);
        }
        p.value = estimatePlayerValue(p.overall, p.age, p.potential);
        // Preserve negotiated wages on user club; let expiring contracts gently tick toward renewal prompts
        if (id !== state.userClubId) {
          p.wagePerWeek = estimatePlayerWage(p.overall, p.age);
          if (p.contractWeeks < 24) p.contractWeeks = 52;
        } else if (p.contractWeeks < 8) {
          p.morale = Math.max(40, p.morale - 6);
        }
        p.contractRefusedWeeks = 0;
        survivors.push(p);
      }
    }
    club.players = survivors;
    if (!club.staff || club.staff.length === 0) {
      club.staff = generateDefaultClubStaff(state.seed, id, club.reputation);
    }
    ensureClubLineupAndTactic(club);
  }

  state.season = nextSeason;
  state.currentWeek = 1;
  state.fixtures = generateDoubleRoundRobinFixtures(state.clubOrder, nextSeason, state.seed);
  state.cup = generateDomesticCup(state.clubs, state.clubOrder, nextSeason, state.seed);
  state.transferMarket = generateTransferMarket(state.clubs, state.userClubId, state.seed, nextSeason);
  state.youthCooldownWeeks = 0;

  // Tick down active sponsor deals & expire old pending offers
  const activeDeals: SponsorDeal[] = [];
  const pastDeals: SponsorDeal[] = [];
  const expiredSponsorIds = new Set<string>();
  for (const deal of state.sponsorDeals ?? []) {
    if (deal.status === 'active') {
      const rem = deal.seasonsRemaining - 1;
      if (rem > 0) activeDeals.push({ ...deal, seasonsRemaining: rem });
      else pastDeals.push({ ...deal, seasonsRemaining: 0, status: 'expired' });
    } else if (deal.status === 'offered') {
      expiredSponsorIds.add(deal.id);
      pastDeals.push({ ...deal, status: 'expired', seasonsRemaining: 0 });
    } else if (deal.status === 'expired' || deal.status === 'declined') {
      pastDeals.push(deal);
    }
  }
  const nextDeals: SponsorDeal[] = [...activeDeals, ...pastDeals.slice(0, 12)];
  const userClubNext = state.clubs[state.userClubId];
  // Award new season competition entry grants
  const entryTotal = COMPETITION_PAYOUTS.leagueEntryBase + COMPETITION_PAYOUTS.cupEntry;
  userClubNext.cash += entryTotal;
  state.finances.unshift(
    {
      id: `fin-cup-entry-${state.seed}-s${nextSeason}`,
      season: nextSeason,
      week: 1,
      category: 'Competition Entry',
      description: `Season ${nextSeason} Domestic Cup registration & entry fee`,
      amount: COMPETITION_PAYOUTS.cupEntry,
    },
    {
      id: `fin-lg-entry-${state.seed}-s${nextSeason}`,
      season: nextSeason,
      week: 1,
      category: 'Competition Entry',
      description: `Season ${nextSeason} Premier Division participation grant`,
      amount: COMPETITION_PAYOUTS.leagueEntryBase,
    }
  );
  // Expire any lingering pending bids from last season
  const expiredBidIds = new Set<string>();
  state.transferBids = (state.transferBids ?? []).map((b) => {
    if (b.status === 'pending') {
      expiredBidIds.add(b.id);
      return { ...b, status: 'expired' };
    }
    return b;
  });
  // Sync linked Inbox messages so expired offers from last season never stay stuck as actionable
  if (expiredSponsorIds.size > 0 || expiredBidIds.size > 0) {
    state.inbox = (state.inbox ?? []).map((m) => {
      if (m.linkedSponsorId && expiredSponsorIds.has(m.linkedSponsorId) && m.requiresAction) {
        return { ...m, requiresAction: false, actionTakenLabel: m.actionTakenLabel ?? 'Expired' };
      }
      if (m.linkedBidId && expiredBidIds.has(m.linkedBidId) && m.requiresAction) {
        return { ...m, requiresAction: false, actionTakenLabel: m.actionTakenLabel ?? 'Expired' };
      }
      return m;
    });
  }
  // Offer a fresh sponsor deal for up to 2 open slots
  const allSlots: SponsorSlot[] = ['front_of_shirt', 'sleeve', 'training_kit', 'stadium_naming'];
  const openSlots = allSlots.filter(
    (sl) => !nextDeals.some((d) => d.slot === sl && d.status === 'active')
  );
  const seasonInbox: InboxMessage[] = [
    {
      id: `msg-season-start-s${nextSeason}`,
      season: nextSeason,
      week: 1,
      category: 'competition',
      senderName: 'League Board',
      senderRole: 'Premier Division',
      subject: `Season ${nextSeason} Competition Entry Grants Paid (${formatCurrency(entryTotal)})`,
      body: `Welcome to Season ${nextSeason}!\n\n• Premier Division Entry Grant: ${formatCurrency(COMPETITION_PAYOUTS.leagueEntryBase)}\n• Domestic Cup Entry Fee: ${formatCurrency(COMPETITION_PAYOUTS.cupEntry)}\n\n${promotedNames.length > 0 ? `Promoted from Championship: ${promotedNames.join(', ')}.\nRelegated: ${relegatedNames.join(', ')}.` : 'All fixtures and Domestic Cup draws are live.'}`,
      read: false,
      tone: 'positive',
    },
  ];
  for (const sl of openSlots.slice(0, 2)) {
    const offer = generateSponsorOffer(state.seed, userClubNext, sl, nextSeason, 1, nextSeason * 10);
    nextDeals.unshift(offer);
    seasonInbox.unshift({
      id: `msg-spn-${offer.id}`,
      season: nextSeason,
      week: 1,
      category: 'commercial',
      senderName: offer.sponsorName,
      senderRole: 'Commercial Partner',
      subject: `${SPONSOR_SLOT_META[sl].label} Sponsorship Offer — ${offer.sponsorName}`,
      body: `${offer.description}\n\n• Upfront Signing Bonus: ${formatCurrency(offer.upfrontBonus)}\n• Weekly Income: ${formatCurrency(offer.weeklyFee)}/wk\n• Win Bonus: ${formatCurrency(offer.winBonusPerMatch)} per competitive win\n• Term: ${offer.durationSeasons} season${offer.durationSeasons > 1 ? 's' : ''}`,
      read: false,
      requiresAction: true,
      linkedSponsorId: offer.id,
      tone: 'positive',
    });
  }
  state.sponsorDeals = nextDeals;
  state.inbox = [...seasonInbox, ...(state.inbox ?? [])].slice(0, 60);

  state.news.unshift({
    id: `news-start-s${nextSeason}`,
    season: nextSeason,
    week: 1,
    headline: `Season ${nextSeason} fixtures & Domestic Cup released`,
    detail:
      promotedNames.length > 0
        ? `Promoted: ${promotedNames.join(', ')}. Relegated: ${relegatedNames.join(', ')}. Market refreshed (${state.transferMarket.length} players).`
        : `New 22-matchweek campaign + Cup ready. Transfer market refreshed with ${state.transferMarket.length} players.`,
    tone: 'positive',
  });
  state.news = state.news.slice(0, 30);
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
  const b = club.players.find((p) => p.id === benchPlayerId && !p.isStarter && !p.loanOutClubName);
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
  if (club.players.length >= MAX_SQUAD_SIZE) return { state: prevState, error: `Squad limit reached (${MAX_SQUAD_SIZE} players max).` };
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
  if (!state.inbox) state.inbox = [];
  state.inbox.unshift({
    id: `msg-sell-${target.id}-s${state.season}w${state.currentWeek}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    category: 'commercial',
    senderName: 'Club Finance Office',
    senderRole: 'Transfer Accounts',
    subject: `Sale Completed: ${target.name} — ${formatCurrency(fee)} Received`,
    body: `The transfer of ${target.name} (${target.overall} OVR) has cleared.\n\n• Gross Sale Fee: ${formatCurrency(fee)}\n• Transfer Budget Allocation (85%): ${formatCurrency(Math.round(fee * 0.85))}`,
    read: false,
    tone: 'positive',
  });
  state.inbox = state.inbox.slice(0, 60);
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
  if (club.players.length >= MAX_SQUAD_SIZE) {
    return { state: prevState, error: `First-team squad limit reached (${MAX_SQUAD_SIZE} players max). Sell or loan a player first.` };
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
  const scoutBonus = getStaffBonusSummary(club).scoutRevealBonus;
  p.scoutedPct = Math.min(100, (p.scoutedPct ?? 45) + 40 + scoutBonus);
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
  if (club.players.length >= MAX_SQUAD_SIZE) return { state: prevState, error: `Squad limit reached (${MAX_SQUAD_SIZE} players max).` };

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

export function loanOutPlayer(
  prevState: CareerState,
  playerId: string
): { state: CareerState; error?: string; clubName?: string } {
  const state = cloneState(prevState);
  const club = state.clubs[state.userClubId];
  const player = club.players.find((p) => p.id === playerId);
  if (!player) return { state: prevState, error: 'Player not found in your squad.' };
  if (player.loanOutClubName) return { state: prevState, error: `${player.name} is already out on loan at ${player.loanOutClubName}.` };
  if (player.isStarter) return { state: prevState, error: 'Move this player to the bench before loaning them out.' };

  const available = club.players.filter((p) => !p.loanOutClubName);
  if (available.length <= 15) {
    return { state: prevState, error: 'Keep at least 15 active players at the club.' };
  }
  const samePosGKs = player.positionGroup === 'GK' ? available.filter((p) => p.positionGroup === 'GK') : [];
  if (player.positionGroup === 'GK' && samePosGKs.length <= 1) {
    return { state: prevState, error: 'Cannot loan out your only available goalkeeper.' };
  }

  const tier2 = state.tier2Clubs ?? [];
  const rng = new SeededRNG(state.seed + state.season * 997 + state.currentWeek * 41 + player.id.length * 13);
  const destName = tier2.length > 0
    ? tier2[rng.int(0, tier2.length - 1)].name
    : 'Championship Select';
  const duration = clamp(state.totalWeeks - state.currentWeek + 1, 6, 16);

  player.loanOutClubName = destName;
  player.loanWeeks = duration;
  player.isStarter = false;
  player.starterSlot = -1;
  ensureClubLineupAndTactic(club);

  const savedWeekly = Math.round(player.wagePerWeek * 0.6);
  state.news.unshift({
    id: `news-loan-${player.id}-s${state.season}w${state.currentWeek}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    headline: `${player.name} loaned to ${destName}`,
    detail: `${duration}-week loan agreed. Saves ${formatCurrency(savedWeekly)}/wk (60% wages covered) and accelerates youth development.`,
    tone: 'neutral',
  });
  state.news = state.news.slice(0, 30);
  state.lastUpdatedAt = new Date().toISOString();
  return { state, clubName: destName };
}

export function recallLoanPlayer(
  prevState: CareerState,
  playerId: string
): { state: CareerState; error?: string } {
  const state = cloneState(prevState);
  const club = state.clubs[state.userClubId];
  const player = club.players.find((p) => p.id === playerId);
  if (!player) return { state: prevState, error: 'Player not found in your squad.' };
  if (!player.loanOutClubName) return { state: prevState, error: `${player.name} is not currently on loan.` };

  const fromClub = player.loanOutClubName;
  player.loanOutClubName = undefined;
  player.loanWeeks = undefined;
  ensureClubLineupAndTactic(club);

  state.news.unshift({
    id: `news-recall-${player.id}-s${state.season}w${state.currentWeek}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    headline: `${player.name} recalled from ${fromClub}`,
    detail: `Back in the first-team squad and eligible for selection immediately.`,
    tone: 'neutral',
  });
  state.news = state.news.slice(0, 30);
  state.lastUpdatedAt = new Date().toISOString();
  return { state };
}

export function getClubStaff(club: Club, seed = 202601): StaffMember[] {
  if (club.staff && club.staff.length > 0) return club.staff;
  return generateDefaultClubStaff(seed, club.id, club.reputation);
}

export function hireStaffMember(
  prevState: CareerState,
  candidate: StaffMember
): { state: CareerState; error?: string } {
  const state = cloneState(prevState);
  const club = state.clubs[state.userClubId];
  if (club.cash < candidate.hireFee) {
    return { state: prevState, error: `Insufficient cash — need ${formatCurrency(candidate.hireFee)} hiring fee.` };
  }
  const staff = club.staff && club.staff.length > 0
    ? [...club.staff]
    : generateDefaultClubStaff(state.seed, club.id, club.reputation);

  const idx = staff.findIndex((s) => s.role === candidate.role);
  const prevName = idx >= 0 ? staff[idx].name : null;
  if (idx >= 0) staff[idx] = { ...candidate };
  else staff.push({ ...candidate });

  club.staff = staff;
  club.cash -= candidate.hireFee;

  state.finances.unshift({
    id: `fin-stf-hire-${candidate.id}-s${state.season}w${state.currentWeek}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    category: 'Staff & Academy',
    description: `Appointed ${STAFF_ROLE_META[candidate.role].shortLabel}: ${candidate.name}`,
    amount: -candidate.hireFee,
  });
  state.finances = state.finances.slice(0, 120);

  state.news.unshift({
    id: `news-stf-${candidate.id}-s${state.season}w${state.currentWeek}`,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    headline: `Appointed ${candidate.name} (${STAFF_ROLE_META[candidate.role].shortLabel})`,
    detail: prevName
      ? `Replaces ${prevName}. Rating ${candidate.rating}/20 · ${candidate.specialty}.`
      : `Rating ${candidate.rating}/20 · ${candidate.specialty}.`,
    tone: 'positive',
  });
  state.news = state.news.slice(0, 30);
  state.lastUpdatedAt = new Date().toISOString();
  return { state };
}

export function negotiatePlayerContract(
  prevState: CareerState,
  playerId: string,
  offer: ContractOffer,
  round: number
): ContractNegotiationResult {
  const clubNow = prevState.clubs[prevState.userClubId];
  const playerNow = clubNow.players.find((pl) => pl.id === playerId);
  if (!playerNow) {
    return { state: prevState, outcome: 'error', message: 'Player not found.', error: 'Player not found.' };
  }
  const demand = computeContractDemand(playerNow, clubNow);
  if (!demand.willingToSign) {
    return {
      state: prevState,
      outcome: 'rejected',
      message: demand.refusalReason ?? `${playerNow.name} is refusing contract talks right now.`,
      error: demand.refusalReason,
    };
  }
  if (clubNow.cash < offer.signingBonus) {
    return {
      state: prevState,
      outcome: 'error',
      message: `Insufficient cash for ${formatCurrency(offer.signingBonus)} signing-on bonus.`,
      error: 'Insufficient cash for signing bonus.',
    };
  }

  const evalRes = evaluateContractOffer(playerNow, demand, offer, round);
  const state = cloneState(prevState);
  const club = state.clubs[state.userClubId];
  const p = club.players.find((pl) => pl.id === playerId)!;

  if (evalRes.status === 'accepted') {
    club.cash -= offer.signingBonus;
    p.wagePerWeek = offer.wagePerWeek;
    p.contractWeeks = offer.years * 52;
    p.promisedRole = offer.role;
    p.contractRefusedWeeks = 0;
    p.morale = clamp(p.morale + 10, 40, 99);

    state.finances.unshift({
      id: `fin-ctr-${p.id}-s${state.season}w${state.currentWeek}`,
      season: state.season,
      week: Math.min(state.currentWeek, state.totalWeeks),
      category: 'Contract',
      description: `Signed ${p.name} (${offer.years}y, ${SQUAD_ROLE_META[offer.role].shortLabel})`,
      amount: -offer.signingBonus,
    });
    state.finances = state.finances.slice(0, 120);

    state.news.unshift({
      id: `news-ctr-${p.id}-s${state.season}w${state.currentWeek}`,
      season: state.season,
      week: Math.min(state.currentWeek, state.totalWeeks),
      headline: `${p.name} signed a ${offer.years}-year deal`,
      detail: `${formatCurrency(offer.wagePerWeek)}/wk · Promised role: ${SQUAD_ROLE_META[offer.role].label}.`,
      tone: 'positive',
    });
    state.news = state.news.slice(0, 30);
    state.lastUpdatedAt = new Date().toISOString();
    return { state, outcome: 'accepted', message: evalRes.message };
  }

  if (evalRes.status === 'rejected') {
    p.contractRefusedWeeks = 6;
    p.morale = clamp(p.morale - 6, 35, 99);
    state.news.unshift({
      id: `news-ctr-fail-${p.id}-s${state.season}w${state.currentWeek}`,
      season: state.season,
      week: Math.min(state.currentWeek, state.totalWeeks),
      headline: `${p.name} rejected contract offer`,
      detail: evalRes.message,
      tone: 'warning',
    });
    state.news = state.news.slice(0, 30);
    state.lastUpdatedAt = new Date().toISOString();
    return { state, outcome: 'rejected', message: evalRes.message };
  }

  return {
    state: prevState,
    outcome: 'counter',
    message: evalRes.message,
    counterOffer: evalRes.counterOffer,
  };
}

// ---------------------------------------------------------------------------
// Inbox, AI Transfer Bids & Commercial Sponsor Actions
// ---------------------------------------------------------------------------

export function markInboxMessageRead(prevState: CareerState, messageId: string): CareerState {
  const list = prevState.inbox ?? [];
  const target = list.find((m) => m.id === messageId);
  if (!target || target.read) return prevState;
  const state = cloneState(prevState);
  state.inbox = (state.inbox ?? []).map((m) => (m.id === messageId ? { ...m, read: true } : m));
  state.lastUpdatedAt = new Date().toISOString();
  return state;
}

export function markAllInboxRead(prevState: CareerState): CareerState {
  const state = cloneState(prevState);
  state.inbox = (state.inbox ?? []).map((m) => ({ ...m, read: true }));
  state.lastUpdatedAt = new Date().toISOString();
  return state;
}

function finalizeAiBidSale(
  state: CareerState,
  bid: TransferBid,
  finalFee: number
): { ok: true } | { ok: false; error: string } {
  const userClub = state.clubs[state.userClubId];
  const buyerClub = state.clubs[bid.buyerClubId];
  const player = userClub.players.find((p) => p.id === bid.playerId);
  if (!player) return { ok: false, error: 'Player is no longer at your club.' };
  if (userClub.players.length <= 12) return { ok: false, error: 'You must keep at least 12 players in your squad.' };
  if (player.positionGroup === 'GK' && userClub.players.filter((p) => p.positionGroup === 'GK').length <= 1) {
    return { ok: false, error: 'You must keep at least one goalkeeper.' };
  }

  userClub.players = userClub.players.filter((p) => p.id !== player.id);
  const budgetShare = Math.round(finalFee * 0.85);
  userClub.cash += finalFee;
  userClub.transferBudget += budgetShare;
  ensureClubLineupAndTactic(userClub);

  if (buyerClub && buyerClub.players.length < MAX_SQUAD_SIZE) {
    const usedNums = new Set(buyerClub.players.map((p) => p.number));
    let num = player.number;
    while (usedNums.has(num)) num = num >= 99 ? 1 : num + 1;
    buyerClub.players.push({
      ...player,
      number: num,
      isStarter: false,
      starterSlot: -1,
      loanOutClubName: undefined,
      loanWeeks: undefined,
      contractWeeks: Math.max(52, player.contractWeeks),
      morale: 78,
    });
    buyerClub.cash = Math.max(0, buyerClub.cash - Math.round(finalFee * 0.6));
    ensureClubLineupAndTactic(buyerClub);
  }

  bid.status = 'accepted';
  bid.offerFee = finalFee;

  const wk = Math.min(state.currentWeek, state.totalWeeks);
  state.finances.unshift({
    id: `fin-bid-${bid.id}`,
    season: state.season,
    week: wk,
    category: 'Transfer Out',
    description: `Sold ${player.name} to ${bid.buyerClubName}`,
    amount: finalFee,
  });
  state.news.unshift({
    id: `news-bidsold-${bid.id}`,
    season: state.season,
    week: wk,
    headline: `${player.name} sold to ${bid.buyerClubName} for ${formatCurrency(finalFee)}`,
    detail: `85% (${formatCurrency(budgetShare)}) added to your transfer budget.`,
    tone: 'positive',
  });
  state.news = state.news.slice(0, 30);

  const msg = (state.inbox ?? []).find((m) => m.linkedBidId === bid.id);
  if (msg) {
    msg.read = true;
    msg.requiresAction = false;
    msg.actionTakenLabel = `Sold for ${formatCurrency(finalFee)}`;
  }
  return { ok: true };
}

export function respondToTransferBid(
  prevState: CareerState,
  bidId: string,
  action: 'accept' | 'reject' | 'counter',
  counterFee?: number
): { state: CareerState; message: string; error?: string; outcome?: 'accepted' | 'rejected' | 'counter' } {
  const existing = (prevState.transferBids ?? []).find((b) => b.id === bidId);
  if (!existing) return { state: prevState, message: 'Offer not found.', error: 'Offer not found.' };
  if (existing.status !== 'pending') {
    return { state: prevState, message: `Offer already ${existing.status}.`, error: `Offer already ${existing.status}.` };
  }

  const state = cloneState(prevState);
  const bid = (state.transferBids ?? []).find((b) => b.id === bidId)!;
  const userClub = state.clubs[state.userClubId];
  const player = userClub.players.find((p) => p.id === bid.playerId);

  if (action === 'accept') {
    const res = finalizeAiBidSale(state, bid, bid.offerFee);
    if (!res.ok) return { state: prevState, message: res.error, error: res.error };
    state.lastUpdatedAt = new Date().toISOString();
    return {
      state,
      outcome: 'accepted',
      message: `Deal completed! ${bid.playerName} joined ${bid.buyerClubName} for ${formatCurrency(bid.offerFee)}.`,
    };
  }

  if (action === 'reject') {
    bid.status = 'rejected';
    if (player && bid.offerFee >= bid.playerValueAtBid * 0.98) {
      player.morale = clamp(player.morale - 4, 35, 99);
    }
    const msg = (state.inbox ?? []).find((m) => m.linkedBidId === bid.id);
    if (msg) {
      msg.read = true;
      msg.requiresAction = false;
      msg.actionTakenLabel = 'Rejected';
    }
    state.lastUpdatedAt = new Date().toISOString();
    return {
      state,
      outcome: 'rejected',
      message: `You rejected ${bid.buyerClubName}'s ${formatCurrency(bid.offerFee)} bid for ${bid.playerName}.`,
    };
  }

  // Counter offer negotiation
  const asked = Math.max(bid.offerFee, Math.round((counterFee ?? bid.offerFee * 1.15) / 50_000) * 50_000);
  if (asked <= bid.maxBuyerFee) {
    const res = finalizeAiBidSale(state, bid, asked);
    if (!res.ok) return { state: prevState, message: res.error, error: res.error };
    state.lastUpdatedAt = new Date().toISOString();
    return {
      state,
      outcome: 'accepted',
      message: `${bid.buyerClubName} accepted your ${formatCurrency(asked)} counter-offer for ${bid.playerName}!`,
    };
  }

  bid.roundsLeft = Math.max(0, bid.roundsLeft - 1);
  if (bid.roundsLeft === 0 || asked > bid.maxBuyerFee * 1.35) {
    bid.status = 'withdrawn';
    const msg = (state.inbox ?? []).find((m) => m.linkedBidId === bid.id);
    if (msg) {
      msg.read = true;
      msg.requiresAction = false;
      msg.actionTakenLabel = 'Withdrawn';
    }
    state.lastUpdatedAt = new Date().toISOString();
    return {
      state,
      outcome: 'rejected',
      message: `${bid.buyerClubName} balked at ${formatCurrency(asked)} and withdrew their offer.`,
    };
  }

  // Raise buyer offer halfway toward their max
  const improved = Math.min(bid.maxBuyerFee, Math.round(((bid.offerFee + bid.maxBuyerFee) * 0.52) / 50_000) * 50_000);
  bid.offerFee = Math.max(bid.offerFee + 50_000, improved);
  const msg = (state.inbox ?? []).find((m) => m.linkedBidId === bid.id);
  if (msg) {
    msg.subject = `Revised Bid: ${formatCurrency(bid.offerFee)} for ${bid.playerName}`;
    msg.body = `${bid.buyerClubName} rejected ${formatCurrency(asked)}, but came back with a final improved offer of ${formatCurrency(bid.offerFee)} for ${bid.playerName} (value ${formatCurrency(bid.playerValueAtBid)}).\n\n85% goes directly into your transfer budget. Respond before Week ${bid.expiresWeek}.`;
    msg.read = true;
  }
  state.lastUpdatedAt = new Date().toISOString();
  return {
    state,
    outcome: 'counter',
    message: `${bid.buyerClubName} won't go to ${formatCurrency(asked)}, but raised their offer to ${formatCurrency(bid.offerFee)}.`,
  };
}

export function respondToSponsorDeal(
  prevState: CareerState,
  dealId: string,
  accept: boolean
): { state: CareerState; message: string; error?: string } {
  const existing = (prevState.sponsorDeals ?? []).find((d) => d.id === dealId);
  if (!existing) return { state: prevState, message: 'Sponsor offer not found.', error: 'Offer not found.' };
  if (existing.status !== 'offered') {
    return { state: prevState, message: `Deal already ${existing.status}.`, error: `Deal already ${existing.status}.` };
  }

  const state = cloneState(prevState);
  const deals = state.sponsorDeals ?? [];
  const deal = deals.find((d) => d.id === dealId)!;
  const userClub = state.clubs[state.userClubId];
  const wk = Math.min(state.currentWeek, state.totalWeeks);

  if (accept) {
    // Supersede any previous active deal in the same slot
    for (const d of deals) {
      if (d.id !== deal.id && d.slot === deal.slot && d.status === 'active') {
        d.status = 'expired';
        d.seasonsRemaining = 0;
      }
    }
    deal.status = 'active';
    const budgetAdd = Math.round(deal.upfrontBonus * 0.5);
    userClub.cash += deal.upfrontBonus;
    userClub.transferBudget += budgetAdd;

    state.finances.unshift({
      id: `fin-spn-sign-${deal.id}`,
      season: state.season,
      week: wk,
      category: 'Sponsorship',
      description: `${deal.sponsorName} ${SPONSOR_SLOT_META[deal.slot].label} signing bonus`,
      amount: deal.upfrontBonus,
    });
    state.news.unshift({
      id: `news-spn-${deal.id}`,
      season: state.season,
      week: wk,
      headline: `Signed ${deal.sponsorName} (${SPONSOR_SLOT_META[deal.slot].label})`,
      detail: `${formatCurrency(deal.upfrontBonus)} upfront + ${formatCurrency(deal.weeklyFee)}/wk + ${formatCurrency(deal.winBonusPerMatch)}/win.`,
      tone: 'positive',
    });
    state.news = state.news.slice(0, 30);

    const msg = (state.inbox ?? []).find((m) => m.linkedSponsorId === deal.id);
    if (msg) {
      msg.read = true;
      msg.requiresAction = false;
      msg.actionTakenLabel = `Signed (+${formatCurrency(deal.upfrontBonus)})`;
    }
    state.lastUpdatedAt = new Date().toISOString();
    return {
      state,
      message: `Signed ${deal.sponsorName}! ${formatCurrency(deal.upfrontBonus)} upfront bonus credited.`,
    };
  }

  deal.status = 'declined';
  const msg = (state.inbox ?? []).find((m) => m.linkedSponsorId === deal.id);
  if (msg) {
    msg.read = true;
    msg.requiresAction = false;
    msg.actionTakenLabel = 'Declined';
  }
  state.lastUpdatedAt = new Date().toISOString();
  return {
    state,
    message: `Declined ${deal.sponsorName}'s sponsorship offer.`,
  };
}
