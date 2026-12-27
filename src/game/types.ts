import type {
  FormationId,
  PitchCondition,
  PlayerAttributes,
  PositionGroup,
  RoleId,
  TeamTactic,
} from '../engine/types.ts';

export interface ManagedPlayer {
  id: string;
  number: number;
  name: string;
  age: number;
  nationality: string;
  positionGroup: PositionGroup;
  defaultRole: RoleId;
  attrs: PlayerAttributes;
  overall: number;
  potential: number;
  fitness: number; // 0..100
  morale: number; // 0..100
  wagePerWeek: number; // in EUR
  value: number; // in EUR
  contractWeeks: number;
  injuryWeeks: number;
  seasonGrowth: number;
  appearances: number;
  seasonGoals: number;
  seasonCleanSheets: number;
  isStarter: boolean;
  starterSlot: number; // 0..10 if isStarter else -1
  // Youth academy development fields
  academyFocus?: TrainingFocus;
  personality?: 'Wonderkid' | 'Determined' | 'Professional' | 'Flashy' | 'Hardworking' | 'Balanced';
  mentorId?: string;
  scoutedPct?: number; // 0..100 scouting reveal of true potential
  youthApps?: number;
  youthGoals?: number;
}

export type TicketPriceTier = 'budget' | 'standard' | 'premium';

export interface ClubFacilities {
  training: number; // 1..5
  youth: number; // 1..5
  stadium: number; // 1..5
  medical: number; // 1..5
}

export interface Club {
  id: string;
  name: string;
  shortName: string;
  city: string;
  stadium: string;
  capacity: number;
  primaryColor: string;
  secondaryColor: string;
  gkColor: string;
  reputation: number; // 1..100
  cash: number;
  transferBudget: number;
  wageBudgetPerWeek: number;
  ticketPriceTier: TicketPriceTier;
  facilities: ClubFacilities;
  weeklySponsorIncome: number;
  styleLabel: string;
  defaultFormation: FormationId;
  boardTargetRank: number;
  players: ManagedPlayer[];
  tactic: TeamTactic;
  honours?: ClubHistoricalHonour[];
}

export interface ClubHistoricalHonour {
  label: string;
  count: number;
  lastYear: number;
}

export type SocialCategory = 'match' | 'transfer' | 'club' | 'league';
export type SocialSentiment = 'positive' | 'neutral' | 'negative';

export interface SocialPost {
  id: string;
  season: number;
  week: number;
  author: string;
  handle: string;
  role: 'Fan' | 'Pundit' | 'Journalist' | 'Stats';
  category: SocialCategory;
  sentiment: SocialSentiment;
  body: string;
  likes: number;
  reposts: number;
  isUserClub: boolean;
}

export interface ClubAchievement {
  id: string;
  title: string;
  detail: string;
  season: number;
  week: number;
  tier: 'gold' | 'silver' | 'bronze';
}

export interface FixtureStatsSummary {
  homeXG: number;
  awayXG: number;
  homeShots: number;
  awayShots: number;
  homePossession: number;
}

export interface LeagueFixture {
  id: string;
  season: number;
  week: number; // 1..22
  homeClubId: string;
  awayClubId: string;
  seed: number;
  pitchCondition: PitchCondition;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  stats?: FixtureStatsSummary;
}

export interface LeagueStanding {
  clubId: string;
  clubName: string;
  shortName: string;
  primaryColor: string;
  pos: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  form: Array<'W' | 'D' | 'L'>;
}

export interface TransferListing {
  id: string;
  player: ManagedPlayer;
  sellerClubId: string | null; // null = Free Agent
  sellerClubName: string;
  askingPrice: number;
}

export type FinanceCategory =
  | 'Matchday'
  | 'TV Rights'
  | 'Sponsorship'
  | 'Merchandise'
  | 'Wages'
  | 'Facilities'
  | 'Staff & Academy'
  | 'Transfer In'
  | 'Transfer Out'
  | 'Contract'
  | 'Prize Money'
  | 'Board Grant';

export interface FinanceEntry {
  id: string;
  season: number;
  week: number;
  category: FinanceCategory;
  description: string;
  amount: number; // positive income, negative expense
}

export interface NewsItem {
  id: string;
  season: number;
  week: number;
  headline: string;
  detail: string;
  tone: 'neutral' | 'positive' | 'warning';
}

export type TrainingFocus =
  | 'balanced'
  | 'attacking'
  | 'defending'
  | 'possession'
  | 'physical'
  | 'recovery';

export type TrainingIntensity = 'light' | 'normal' | 'intense';

export interface TrainingPlan {
  focus: TrainingFocus;
  intensity: TrainingIntensity;
}

export interface SeasonHistory {
  season: number;
  championClubId: string;
  championName: string;
  userClubPos: number;
  userClubPoints: number;
  userClubGF: number;
  userClubGA: number;
  prizeMoney: number;
}

export interface CareerState {
  seed: number;
  managerName: string;
  userClubId: string;
  season: number;
  currentWeek: number; // 1..22 (23 means season complete, awaiting next season)
  totalWeeks: number;
  clubs: Record<string, Club>;
  clubOrder: string[];
  fixtures: LeagueFixture[];
  transferMarket: TransferListing[];
  finances: FinanceEntry[];
  news: NewsItem[];
  socialFeed: SocialPost[];
  achievements: ClubAchievement[];
  training: TrainingPlan;
  seasonHistory: SeasonHistory[];
  youthAcademy: ManagedPlayer[];
  youthCooldownWeeks: number;
  boardFundsRequestedSeason: number;
  teamTalkUsedWeek: number;
  lastUpdatedAt: string;
}

export interface UserMatchResultPayload {
  fixtureId: string;
  homeGoals: number;
  awayGoals: number;
  homeXG: number;
  awayXG: number;
  homeShots: number;
  awayShots: number;
  homePossession: number;
}
