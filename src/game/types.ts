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
  // Unified specific position label & discipline/loan fields
  preferredPosition?: string;
  yellowCards?: number;
  redCards?: number;
  suspendedWeeks?: number;
  loanOutClubName?: string;
  loanWeeks?: number;
  promisedRole?: SquadRole;
  contractRefusedWeeks?: number;
}

export type SquadRole = 'star' | 'first_team' | 'rotation' | 'squad' | 'youth';

export type StaffRole = 'assistant' | 'coach' | 'scout' | 'physio';

export interface StaffMember {
  id: string;
  role: StaffRole;
  name: string;
  nationality: string;
  age: number;
  rating: number; // 1..20 FM-style staff ability
  wagePerWeek: number;
  hireFee: number;
  specialty: string;
}

export interface ContractDemand {
  playerId: string;
  desiredWage: number;
  desiredBonus: number;
  desiredYears: 1 | 2 | 3 | 4;
  desiredRole: SquadRole;
  minAcceptableWage: number;
  minAcceptableRole: SquadRole;
  willingToSign: boolean;
  refusalReason?: string;
}

export interface ContractOffer {
  wagePerWeek: number;
  signingBonus: number;
  years: 1 | 2 | 3 | 4;
  role: SquadRole;
}

export interface ContractNegotiationResult {
  state: CareerState;
  outcome: 'accepted' | 'counter' | 'rejected' | 'error';
  message: string;
  counterOffer?: {
    wagePerWeek: number;
    signingBonus: number;
    years: 1 | 2 | 3 | 4;
    role: SquadRole;
  };
  error?: string;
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
  staff?: StaffMember[];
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
  | 'Transfer In'
  | 'Transfer Out'
  | 'Wages'
  | 'Facilities'
  | 'Staff & Academy'
  | 'Contract'
  | 'Prize Money'
  | 'Competition Entry'
  | 'Board Grant';

export type InboxCategory = 'bid' | 'commercial' | 'competition' | 'squad' | 'match';

export type TransferBidStatus = 'pending' | 'accepted' | 'rejected' | 'expired' | 'withdrawn';

export interface TransferBid {
  id: string;
  season: number;
  week: number;
  expiresWeek: number;
  buyerClubId: string;
  buyerClubName: string;
  playerId: string;
  playerName: string;
  playerOverall: number;
  playerPosition: string;
  offerFee: number;
  playerValueAtBid: number;
  maxBuyerFee: number;
  status: TransferBidStatus;
  roundsLeft: number;
}

export type SponsorSlot = 'front_of_shirt' | 'sleeve' | 'training_kit' | 'stadium_naming';

export interface SponsorDeal {
  id: string;
  slot: SponsorSlot;
  sponsorName: string;
  upfrontBonus: number;
  weeklyFee: number;
  durationSeasons: number;
  seasonsRemaining: number;
  status: 'offered' | 'active' | 'declined' | 'expired';
  winBonusPerMatch: number;
  description: string;
}

export interface InboxMessage {
  id: string;
  season: number;
  week: number;
  category: InboxCategory;
  senderName: string;
  senderRole: string;
  subject: string;
  body: string;
  read: boolean;
  requiresAction?: boolean;
  linkedBidId?: string;
  linkedSponsorId?: string;
  linkedPlayerId?: string;
  linkedClubId?: string;
  actionTakenLabel?: string;
  tone?: 'neutral' | 'positive' | 'warning';
}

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
  cupWinnerName?: string;
  promotedNames?: string[];
  relegatedNames?: string[];
}

export type CupRound = 'R1' | 'QF' | 'SF' | 'FINAL';

export interface CupFixture {
  id: string;
  season: number;
  round: CupRound;
  week: number;
  homeClubId: string;
  awayClubId: string;
  homeName: string;
  awayName: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  winnerClubId?: string;
  extraTime?: boolean;
  decidedByPens?: boolean;
  penHomeGoals?: number;
  penAwayGoals?: number;
}

export interface DomesticCupState {
  season: number;
  fixtures: CupFixture[];
  winnerClubId?: string;
  winnerName?: string;
}

export interface Tier2Club {
  id: string;
  name: string;
  shortName: string;
  city: string;
  stadium: string;
  capacity: number;
  primaryColor: string;
  secondaryColor: string;
  gkColor: string;
  reputation: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  pts: number;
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
  cup?: DomesticCupState;
  tier2Clubs?: Tier2Club[];
  inbox?: InboxMessage[];
  transferBids?: TransferBid[];
  sponsorDeals?: SponsorDeal[];
  worldVersion?: number;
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
  // Live 2D/3D match engine events tied back into career state
  yellowCardPlayerIds?: string[];
  redCardPlayerIds?: string[];
  goalScorerIdsHome?: string[];
  goalScorerIdsAway?: string[];
  injuredPlayerIds?: string[];
}
