export const ENGINE_VERSION = '1.0.0-m1';

export const PITCH_LENGTH = 105; // meters
export const PITCH_WIDTH = 68;   // meters
export const HALF_LENGTH = PITCH_LENGTH / 2;
export const HALF_WIDTH = PITCH_WIDTH / 2;
export const GOAL_WIDTH = 7.32;
export const GOAL_HALF_WIDTH = GOAL_WIDTH / 2;
export const GOAL_HEIGHT = 2.44;
export const PENALTY_BOX_LENGTH = 16.5;
export const PENALTY_BOX_WIDTH = 40.32;
export const SIX_YARD_LENGTH = 5.5;
export const SIX_YARD_WIDTH = 18.32;
export const PENALTY_SPOT_DIST = 11;
export const CENTER_CIRCLE_RADIUS = 9.15;
export const SIM_DT = 0.1; // 10 Hz fixed simulation timestep
export const MATCH_SECONDS = 5400; // 90 minutes (excl. stoppage handled in engine)
export const TICKS_PER_HALF = 27000; // 45 * 60 * 10
export const MAX_TOTAL_SECONDS = 5880; // safety cap (~98')

export type TeamSide = 'home' | 'away';

export type PositionGroup = 'GK' | 'DEF' | 'MID' | 'FWD';

export type FormationId =
  | '4-3-3'
  | '4-2-3-1'
  | '4-4-2'
  | '4-4-2-diamond'
  | '4-1-4-1'
  | '3-5-2'
  | '3-4-2-1'
  | '3-4-3'
  | '5-3-2'
  | '4-2-4';

export type InPossessionShape = 'default' | 'rest_defense_3' | 'inverted_fb' | 'high_wingers';
export type PressingTrap = 'balanced' | 'wide' | 'central';
export type AttackFocus = 'balanced' | 'left' | 'right' | 'middle';
export type BuildUpStyle = 'short_gk' | 'mixed' | 'long_direct';
export type LineBehavior = 'offside_trap' | 'balanced' | 'drop_deep';

export type RoleId =
  | 'GK'
  | 'SK'
  | 'BPD'
  | 'CD'
  | 'STOPPER'
  | 'COVER'
  | 'FB'
  | 'WB'
  | 'DM'
  | 'DLP'
  | 'CM'
  | 'BBM'
  | 'MEZ'
  | 'AM'
  | 'W'
  | 'IW'
  | 'IF'
  | 'TF'
  | 'P'
  | 'F9';

export type Duty = 'defend' | 'support' | 'attack';

export type Mentality = 'very_cautious' | 'cautious' | 'balanced' | 'positive' | 'attacking';

export type CornerRoutine = 'in_swing' | 'out_swing' | 'short';

export type PitchCondition = 'dry' | 'lush' | 'wet';

export type MatchPhase =
  | 'OPEN_PLAY'
  | 'KICK_OFF'
  | 'THROW_IN'
  | 'GOAL_KICK'
  | 'CORNER'
  | 'FREE_KICK_DIRECT'
  | 'FREE_KICK_INDIRECT'
  | 'PENALTY'
  | 'GOAL_RESET'
  | 'HALF_TIME'
  | 'FULL_TIME';

export type PlayerAction =
  | 'idle'
  | 'run'
  | 'sprint'
  | 'carry'
  | 'pass'
  | 'cross'
  | 'shoot'
  | 'tackle'
  | 'slide_tackle'
  | 'trip'
  | 'intercept'
  | 'clear'
  | 'gk_hold'
  | 'gk_dive'
  | 'gk_rush'
  | 'gk_claim'
  | 'set_piece';

export interface PlayerAttributes {
  // Technical (0–100)
  passing: number;
  technique: number;
  dribbling: number;
  finishing: number;
  longShots: number;
  crossing: number;
  heading: number;
  tackling: number;
  freeKick: number;
  penaltyTaking: number;
  // Mental (0–100)
  decisions: number;
  composure: number;
  vision: number;
  anticipation: number;
  positioning: number;
  offTheBall: number;
  workRate: number;
  aggression: number;
  // Physical (0–100)
  pace: number;
  acceleration: number;
  agility: number;
  balance: number;
  stamina: number;
  strength: number;
  // Goalkeeping (0–100)
  reflexes: number;
  handling: number;
  oneOnOnes: number;
  aerialReach: number;
  commandOfArea: number;
  kicking: number;
}

export interface PlayerProfile {
  id: string;
  number: number;
  name: string;
  positionGroup: PositionGroup;
  defaultRole: RoleId;
  attrs: PlayerAttributes;
}

export interface Squad {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  gkColor: string;
  players: PlayerProfile[]; // 11 starters in slot order
}

export interface SlotAssignment {
  slotIndex: number; // 0 = GK, 1..10 outfield
  playerId: string;
  role: RoleId;
  duty: Duty;
  xFrac?: number; // 0 (own goal) .. 1 (opponent goal) custom pitch-zone placement
  yFrac?: number; // 0 (left touchline) .. 1 (right touchline) custom pitch-zone placement
  positionLabel?: string; // FM/PES zone label derived from (xFrac, yFrac)
}

export interface TeamTactic {
  formation: FormationId;
  mentality: Mentality;
  /** 0..100 (0 deep low block, 100 very high line) */
  defensiveLine: number;
  /** 0..100 (0 compact sit-off, 100 relentless high press) */
  pressing: number;
  /** 0..100 (0 narrow, 100 wide) */
  width: number;
  /** 0..100 (0 short tiki-taka, 100 direct long ball) */
  passingDirectness: number;
  /** 0..100 (0 patient/slow, 100 urgent/fast) */
  tempo: number;
  cornerRoutine: CornerRoutine;
  inPossessionShape: InPossessionShape;
  pressingTrap: PressingTrap;
  attackFocus: AttackFocus;
  buildUpStyle: BuildUpStyle;
  lineBehavior: LineBehavior;
  manMarking?: boolean;
  assignments: SlotAssignment[];
}

export interface FormationSlot {
  xFrac: number; // 0 (own goal) .. 1 (opponent goal) in normalized attack-right frame
  yFrac: number; // 0 (left touchline) .. 1 (right touchline)
  group: PositionGroup;
  defaultRole: RoleId;
  defaultDuty: Duty;
  label: string;
}

export interface RoleProfile {
  id: RoleId;
  label: string;
  shortLabel: string;
  allowedGroups: PositionGroup[];
  roamRadius: number;       // meters of freedom around anchor
  verticalOffset: number;   // meters forward (+) or back (-)
  widthOffset: number;      // meters wide (+) or cut inside (-)
  pressMultiplier: number;  // multiplier on pressing trigger & drain
  passRisk: number;         // multiplier on risky pass utility
  throughBallBias: number;  // multiplier on through-ball utility
  longBallBias: number;     // multiplier on switch/long-ball utility
  crossBias: number;        // multiplier on cross utility
  dribbleBias: number;      // multiplier on dribble/carry utility
  shootBias: number;        // multiplier on shoot utility
  boxRunBias: number;       // multiplier on attacking box penetration
  aerialTargetBonus: number;// multiplier for receiving crosses/long balls
}

export interface MatchBallFrame {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ownerId: string | null;
}

export interface MatchPlayerFrame {
  id: string;
  team: TeamSide;
  num: number;
  x: number;
  y: number;
  z: number;
  anchorX: number;
  anchorY: number;
  facing: number;
  action: PlayerAction;
  stamina: number; // 0..100
  yellowCard: boolean;
  redCard: boolean;
  role: RoleId;
}

export interface TeamMatchStats {
  goals: number;
  shots: number;
  shotsOnTarget: number;
  shotsOffTarget: number;
  shotsBlocked: number;
  xG: number;
  passesAttempted: number;
  passesCompleted: number;
  passLengthSum: number;
  crossesAttempted: number;
  crossesCompleted: number;
  dribblesAttempted: number;
  dribblesWon: number;
  tacklesAttempted: number;
  tacklesWon: number;
  interceptions: number;
  turnoversInOwnHalf: number;
  turnoversInFinalThird: number;
  fouls: number;
  yellowCards: number;
  redCards: number;
  offsides: number;
  corners: number;
  throwIns: number;
  goalKicks: number;
  freeKicks: number;
  penalties: number;
  saves: number;
  possessionTicks: number;
  distanceMeters: number;
  avgStaminaEnd: number;
  setPieceGoals: number;
  lateGoals: number; // >= 75'
  // Spatial averages (in attack-right normalized meters)
  touchCount: number;
  touchXSum: number;
  touchYSum: number;
  shotDistSum: number;
  // Specific role-swap probes (index 9/10 striker or wide players)
  strikerTouchXSum: number;
  strikerTouchCount: number;
  wideTouchYDistSum: number;
  wideTouchCount: number;
  ballsInBehindAllowed: number;
}

export type ShotSituation = 'open_play' | 'one_on_one' | 'header' | 'rebound' | 'direct_fk' | 'penalty';

export type MatchEventType =
  | 'GOAL'
  | 'SHOT_SAVED'
  | 'SHOT_MISSED'
  | 'SHOT_BLOCKED'
  | 'FOUL'
  | 'YELLOW_CARD'
  | 'RED_CARD'
  | 'OFFSIDE'
  | 'CORNER'
  | 'PENALTY'
  | 'HALF_TIME'
  | 'FULL_TIME';

export interface MatchEvent {
  tick: number;
  minute: number;
  team: TeamSide;
  playerId?: string;
  type: MatchEventType;
  x: number;
  y: number;
  z: number;
  xG?: number;
  situation?: ShotSituation;
  isSetPiece?: boolean;
}

export interface XGBucketStat {
  label: string;
  min: number;
  max: number;
  shots: number;
  goals: number;
  xGSum: number;
}

export interface MatchStatsPair {
  home: TeamMatchStats;
  away: TeamMatchStats;
  totalTicks: number;
  homePossessionPct: number;
  awayPossessionPct: number;
}

export interface MatchFrame {
  tick: number;
  timeSec: number;
  minuteDisplay: number;
  half: 1 | 2;
  phase: MatchPhase;
  homeAttacksRight: boolean;
  ball: MatchBallFrame;
  players: MatchPlayerFrame[];
  stats: MatchStatsPair;
  offsideLineHomeX: number; // defender line X for home
  offsideLineAwayX: number; // defender line X for away
}

export interface MatchCommand {
  tick: number;
  team: TeamSide;
  type: 'UPDATE_TACTIC';
  tactic: TeamTactic;
}

export interface MatchRecipe {
  engineVersion: string;
  matchSeed: number;
  homeAdvantage: boolean;
  pitchCondition: PitchCondition;
  homeSquad: Squad;
  awaySquad: Squad;
  homeTactic: TeamTactic;
  awayTactic: TeamTactic;
  commands: MatchCommand[];
}

export interface MatchSummary {
  matchSeed: number;
  scoreHome: number;
  scoreAway: number;
  stats: MatchStatsPair;
  xGBuckets: XGBucketStat[];
  setPieceGoalsTotal: number;
  openPlayGoalsTotal: number;
  goalMinutes: number[];
  cornerGoals: number;
  fkGoals: number;
  penaltyGoals: number;
  throwInGoals: number;
  events: MatchEvent[];
}

export interface MatchRecord {
  id: string;
  savedAt: string;
  engineVersion: string;
  label: string;
  recipe: MatchRecipe;
  summary: MatchSummary;
}

export interface MatchConfig {
  seed: number;
  homeSquad: Squad;
  awaySquad: Squad;
  homeTactic: TeamTactic;
  awayTactic: TeamTactic;
  homeAdvantage: boolean;
  pitchCondition: PitchCondition;
}

// Calibration & Batch Worker Pool contracts
export type BatchMode = 'mirrored_neutral' | 'mirrored_home_adv' | 'custom_matchup' | 'ab_suite';

export interface BatchAggregate {
  matches: number;
  totalTicks: number;
  homeWins: number;
  draws: number;
  awayWins: number;
  totalGoals: number;
  homeGoals: number;
  awayGoals: number;
  totalShots: number;
  totalShotsOnTarget: number;
  totalShotsBlocked: number;
  totalXG: number;
  totalPassesAttempted: number;
  totalPassesCompleted: number;
  totalPassLength: number;
  totalFouls: number;
  totalYellows: number;
  totalReds: number;
  totalOffsides: number;
  totalCorners: number;
  totalPenalties: number;
  totalSaves: number;
  totalSetPieceGoals: number;
  cornerGoals: number;
  fkGoals: number;
  penaltyGoals: number;
  throwInGoals: number;
  lateGoals: number; // >= 75'
  homeAvgPossessionSum: number;
  homeDistanceSum: number;
  awayDistanceSum: number;
  homeStaminaEndSum: number;
  awayStaminaEndSum: number;
  homeOppThirdTurnoversSum: number;
  awayOppThirdTurnoversSum: number;
  homeOwnHalfTurnoversSum: number;
  awayOwnHalfTurnoversSum: number;
  homeBallsInBehindSum: number;
  awayBallsInBehindSum: number;
  homeXGSum: number;
  awayXGSum: number;
  homePassAccSum: number;
  awayPassAccSum: number;
  homePassCountSum: number;
  awayPassCountSum: number;
  homeAvgPassLenSum: number;
  awayAvgPassLenSum: number;
  homeFoulsSum: number;
  awayFoulsSum: number;
  homeStrikerTouchXSum: number;
  awayStrikerTouchXSum: number;
  homeWideTouchYDistSum: number;
  awayWideTouchYDistSum: number;
  xGBuckets: XGBucketStat[];
  goalMinutesHist: number[]; // 10 buckets: 0-9, 10-19, ..., 90+
  // Sample outlier recipes (e.g. highest scoring, closest)
  minGoalsInMatch: number;
  maxGoalsInMatch: number;
  minGoalsSeed: number;
  maxGoalsSeed: number;
  elapsedMs: number;
}

export interface BatchShardRequest {
  type: 'RUN_SHARD';
  jobId: string;
  shardId: number;
  seedStart: number;
  count: number;
  swapHomeAway: boolean;
  homeAdvantage: boolean;
  pitchCondition: PitchCondition;
  homeSquad: Squad;
  awaySquad: Squad;
  homeTactic: TeamTactic;
  awayTactic: TeamTactic;
  progressEvery: number;
}

export interface ABTestMetricDelta {
  label: string;
  unit: string;
  valueA: number;
  valueB: number;
  delta: number;
  expectedDirection: 'higher_A' | 'higher_B';
  passed: boolean;
}

export interface ABTestResult {
  id: string;
  title: string;
  description: string;
  matchesPerSide: number;
  sideALabel: string;
  sideBLabel: string;
  checks: ABTestMetricDelta[];
  passed: boolean;
  elapsedMs: number;
}
