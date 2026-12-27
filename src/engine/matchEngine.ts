import {
  CENTER_CIRCLE_RADIUS,
  GOAL_HALF_WIDTH,
  HALF_LENGTH,
  HALF_WIDTH,
  MatchCommand,
  MatchConfig,
  MatchEvent,
  MatchEventType,
  MatchFrame,
  MatchPhase,
  MatchStatsPair,
  MatchSummary,
  PENALTY_BOX_LENGTH,
  PENALTY_BOX_WIDTH,
  PENALTY_SPOT_DIST,
  PITCH_LENGTH,
  PITCH_WIDTH,
  PlayerAction,
  PlayerAttributes,
  RoleId,
  ShotSituation,
  SIM_DT,
  Squad,
  TeamMatchStats,
  TeamSide,
  TeamTactic,
  TICKS_PER_HALF,
  XGBucketStat,
} from './types.ts';
import { DUTY_MODIFIERS, getEffectiveSlots, MENTALITY_MODIFIERS, ROLES } from './roles.ts';
import { clamp, SeededRNG, sigmoid } from './rng.ts';
import {
  addShotToXGBuckets,
  computeRawXG,
  computeShotGeometry,
  createEmptyXGBuckets,
} from './xg.ts';
import {
  calculatePassingOdds,
  computeForceFieldDribble,
  computeForceFieldSupport,
  createMentalImageBuffer,
  GameplayAIScratch,
  maybeCaptureMentalImage,
  MentalImageBuffer,
  resetMentalImage,
  Vec2Out,
} from './gameplayAI.ts';
import {
  assessCarrierSituation,
  CarrierSituation,
  computeSubSecondDecisionDelay,
  createCarrierSituation,
} from './carrierBrain.ts';
import {
  classifyTeamPhase,
  computeClosingPoint,
  computeMarkerEvasionOffset,
  computeThroughBallAim,
  evaluateOpenFootballPassBonus,
  getBoxArrivalStage,
  OFVec2,
  shouldCounterPress,
} from './openFootballAI.ts';

/** Internal mutable player state (flat indices 0..10 = home, 11..21 = away). */
interface SimPlayer {
  index: number;
  teamIdx: 0 | 1; // 0 = home, 1 = away
  team: TeamSide;
  slotIndex: number;
  id: string;
  num: number;
  isGK: boolean;
  role: RoleId;
  attrs: PlayerAttributes;
  // Position & velocity in world meters (0..105 x 0..68 x z)
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  facing: number;
  anchorX: number;
  anchorY: number;
  targetX: number;
  targetY: number;
  action: PlayerAction;
  actionTimer: number;
  decisionTimer: number;
  stamina: number; // 0..100
  pickupCooldown: number;
  yellowCard: boolean;
  redCard: boolean;
  // Cached tactical role modifiers for hot loop speed
  roamRadius: number;
  verticalOffset: number;
  widthOffset: number;
  pressMult: number;
  passRisk: number;
  throughBallBias: number;
  longBallBias: number;
  crossBias: number;
  dribbleBias: number;
  shootBias: number;
  boxRunBias: number;
  aerialTargetBonus: number;
  // Spatial role-probe flags
  isStrikerProbe: boolean;
  isWideProbe: boolean;
  // Physical turn-to-face queue so players turn around to shoot or look before passing
  pendingKind: 'none' | 'shoot' | 'pass' | 'cross' | 'clear';
  pendingTargetIdx: number;
  pendingTargetX: number;
  pendingTargetY: number;
  pendingAimSign: 1 | -1;
  pendingIsThrough: boolean;
  pendingIsLong: boolean;
  pendingSit: ShotSituation;
}

interface BallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ownerIdx: number; // -1 if loose
  lastTouchTeam: -1 | 0 | 1;
  lastTouchPlayer: number;
  prevPasserIdx: number;
  passOriginX: number;
  passOriginY: number;
  passTargetIdx: number;
  isThroughBall: boolean;
  isCross: boolean;
  isSetPieceDelivery: boolean;
  setPieceOrigin: 'none' | 'corner' | 'fk' | 'penalty' | 'throw_in';
  isShot: boolean;
  shotTeam: -1 | 0 | 1;
  shotSituation: ShotSituation;
  shotRawXG: number;
  shotIsSetPiece: boolean;
  shotShooterIdx: number;
  shotShooterComp: number;
  shotKeeperComp: number;
  shotSetPieceOrigin: 'none' | 'corner' | 'fk' | 'penalty' | 'throw_in';
  shotBlockedRecorded: boolean;
  shotSavedRecorded: boolean;
  shotResolved: boolean;
  bodyIgnoreIdx: number;
  bodyIgnoreTicks: number;
  passGraceTicks: number;
  spinZ: number;        // rad/s side curl (+ curls left of flight path)
  spinTop: number;      // rad/s topspin (+ dips down, - backspin floats)
  pendingGoalTeam: -1 | 0 | 1;
  pendingGoalTimer: number;
}

function createEmptyTeamStats(): TeamMatchStats {
  return {
    goals: 0,
    shots: 0,
    shotsOnTarget: 0,
    shotsOffTarget: 0,
    shotsBlocked: 0,
    xG: 0,
    passesAttempted: 0,
    passesCompleted: 0,
    passLengthSum: 0,
    crossesAttempted: 0,
    crossesCompleted: 0,
    dribblesAttempted: 0,
    dribblesWon: 0,
    tacklesAttempted: 0,
    tacklesWon: 0,
    interceptions: 0,
    turnoversInOwnHalf: 0,
    turnoversInFinalThird: 0,
    fouls: 0,
    yellowCards: 0,
    redCards: 0,
    offsides: 0,
    corners: 0,
    throwIns: 0,
    goalKicks: 0,
    freeKicks: 0,
    penalties: 0,
    saves: 0,
    possessionTicks: 0,
    distanceMeters: 0,
    avgStaminaEnd: 100,
    setPieceGoals: 0,
    lateGoals: 0,
    touchCount: 0,
    touchXSum: 0,
    touchYSum: 0,
    shotDistSum: 0,
    strikerTouchXSum: 0,
    strikerTouchCount: 0,
    wideTouchYDistSum: 0,
    wideTouchCount: 0,
    ballsInBehindAllowed: 0,
  };
}

/**
 * Tuning constants for match tempo, passing, pressing, fouls, and stamina.
 * Kept centralized so headless calibration can adjust cleanly.
 */
export const ENGINE_TUNING = {
  // Ground drag per second by pitch condition
  dragDry: 0.72,
  dragLush: 0.56,
  dragWet: 0.42,
  gravity: 9.81,
  // Sub-second ball-carrier thinking interval (seconds, strictly < 1.0 s)
  decisionMin: 0.50,
  decisionMax: 0.86,
  // Real-life football speed scaling (m/s): pace 75 => ~7.5 m/s sprint, ~6.4 m/s carry (fast yet catchable by defenders!)
  baseRunSpeed: 5.2,
  paceSpeedSpan: 3.0,
  carrySpeedFactor: 0.87,
  // Stamina drain in percentage points per second (scaled for real-life speed)
  baseDrainPerSec: 0.0016,
  sprintDrainBonus: 0.0044,
  pressDrainMult: 0.00046,
  // Tactical foul / card rates balanced for visible tackles & clean ball-winning challenges
  baseTackleAttemptProb: 0.055,
  boxTackleAttemptProb: 0.048,
  baseFoulChanceOnTackle: 0.058,
  yellowCardChanceOnFoul: 0.14,
  secondYellowRed: true,
  // Set-piece timers (goal kicks wait longer so opponents clear the box & both teams regroup)
  restartDelayTicks: 10,
  goalKickDelayTicks: 30,
  goalResetTicks: 18,
  // Shot willingness baseline (supports cut-ins & genuine long-range strikes up to 28 m)
  shootThresholdXG: 0.095,
  maxShotDist: 28.0,
  // Pass / Duel scales (crisp, accurate passing)
  passScatterBaseRad: 0.024,
  // Home advantage subtle duel boost
  homeDuelBoost: 1.45,
};

/**
 * Pure headless deterministic football match engine.
 * Zero DOM/React dependencies. Fixed dt = 0.1s (10 Hz).
 */
export class MatchSimulation {
  private readonly rng: SeededRNG;
  private readonly config: MatchConfig;
  private readonly homeAdvantage: boolean;
  private readonly drag: number;
  private readonly recordEvents: boolean;

  private readonly players: SimPlayer[] = [];
  private readonly ball: BallState;
  private tactics: [TeamTactic, TeamTactic];
  private stats: [TeamMatchStats, TeamMatchStats];
  private readonly xGBuckets: XGBucketStat[];
  private readonly events: MatchEvent[] = [];
  private readonly goalMinutes: number[] = [];

  private tick = 0;
  private half: 1 | 2 = 1;
  private stoppageTicksHalf1 = 0;
  private stoppageTicksHalf2 = 0;
  private phase: MatchPhase = 'KICK_OFF';
  private phaseTimer = 6;
  private restartTeam: 0 | 1 = 0;
  private restartX = HALF_LENGTH;
  private restartY = HALF_WIDTH;
  private pendingKickOffTeam: 0 | 1 = 0;
  private offsideLineHomeX = 20;
  private offsideLineAwayX = 85;
  private cornerGoals = 0;
  private fkGoals = 0;
  private penaltyGoals = 0;
  private throwInGoals = 0;
  private lastGoalSetPieceWindow = 0; // ticks remaining after throw-in/corner/fk

  // Kick-tick offside snapshot for currently airborne/rolling forward pass
  private offsideFlagged: Uint8Array = new Uint8Array(22);
  private offsideActive = false;

  // Preallocated scratch buffers to avoid allocations inside 10 Hz hot path
  private readonly passScores = new Float64Array(11);
  private readonly actionWeights = new Float64Array(7);
  private readonly pressedByTeam0 = new Int8Array(2);
  private readonly pressedByTeam1 = new Int8Array(2);
  private readonly manMarkTarget = new Int8Array(22);
  private readonly oppAssigned = new Uint8Array(11);
  private readonly mentalImage: MentalImageBuffer = createMentalImageBuffer();
  private readonly aiScratch = new GameplayAIScratch();
  private readonly aiVecOut: Vec2Out = { x: 0, y: 0 };
  private readonly ofVecOut: OFVec2 = { x: 0, y: 0 };
  private readonly ofAimOut: OFVec2 = { x: 0, y: 0 };
  private readonly carrierSit: CarrierSituation = createCarrierSituation();
  private lastTurnoverTick = -999;
  private lastTurnoverWinnerTeam = -1;
  private lastTurnoverLoserTeam = -1;
  private lastTurnoverLoserIdx = -1;
  private commandsQueue: MatchCommand[] = [];
  private commandCursor = 0;

  // Cached per-half attack direction: true => home attacks +x (toward x=105)
  private homeAttacksRight = true;

  constructor(config: MatchConfig, options?: { recordEvents?: boolean; commands?: MatchCommand[] }) {
    this.config = config;
    this.rng = new SeededRNG(config.seed);
    this.homeAdvantage = config.homeAdvantage;
    this.recordEvents = options?.recordEvents ?? true;
    this.commandsQueue = options?.commands ? [...options.commands].sort((a, b) => a.tick - b.tick) : [];

    this.drag =
      config.pitchCondition === 'dry'
        ? ENGINE_TUNING.dragDry
        : config.pitchCondition === 'wet'
          ? ENGINE_TUNING.dragWet
          : ENGINE_TUNING.dragLush;

    this.tactics = [this.copyTactic(config.homeTactic), this.copyTactic(config.awayTactic)];
    this.stats = [createEmptyTeamStats(), createEmptyTeamStats()];
    this.xGBuckets = createEmptyXGBuckets();

    this.stoppageTicksHalf1 = this.rng.int(600, 1800);
    this.stoppageTicksHalf2 = this.rng.int(1200, 3000);
    this.manMarkTarget.fill(-1);

    this.ball = {
      x: HALF_LENGTH,
      y: HALF_WIDTH,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      ownerIdx: -1,
      lastTouchTeam: -1,
      lastTouchPlayer: -1,
      prevPasserIdx: -1,
      passOriginX: HALF_LENGTH,
      passOriginY: HALF_WIDTH,
      passTargetIdx: -1,
      isThroughBall: false,
      isCross: false,
      isSetPieceDelivery: false,
      setPieceOrigin: 'none',
      isShot: false,
      shotTeam: -1,
      shotSituation: 'open_play',
      shotRawXG: 0,
      shotIsSetPiece: false,
      shotShooterIdx: -1,
      shotShooterComp: 50,
      shotKeeperComp: 50,
      shotSetPieceOrigin: 'none',
      shotBlockedRecorded: false,
      shotSavedRecorded: false,
      shotResolved: false,
      bodyIgnoreIdx: -1,
      bodyIgnoreTicks: 0,
      passGraceTicks: 0,
      spinZ: 0,
      spinTop: 0,
      pendingGoalTeam: -1,
      pendingGoalTimer: 0,
    };

    this.initSquad(0, config.homeSquad, this.tactics[0]);
    this.initSquad(1, config.awaySquad, this.tactics[1]);
    this.setupKickOff(0);
  }

  private copyTactic(t: TeamTactic): TeamTactic {
    return { ...t, assignments: t.assignments.map((a) => ({ ...a })) };
  }

  private initSquad(teamIdx: 0 | 1, squad: Squad, tactic: TeamTactic): void {
    const slots = getEffectiveSlots(tactic);
    const team: TeamSide = teamIdx === 0 ? 'home' : 'away';
    // Identify primary striker probe (highest xFrac) & wide probes (outermost midfield/forward slots)
    let strikerSlot = 10;
    let maxX = -1;
    for (let i = 1; i < slots.length; i++) {
      if (slots[i].xFrac > maxX) {
        maxX = slots[i].xFrac;
        strikerSlot = i;
      }
    }
    for (let i = 0; i < 11; i++) {
      const assignment = tactic.assignments[i] ?? {
        slotIndex: i,
        playerId: squad.players[i]?.id ?? squad.players[0].id,
        role: slots[i].defaultRole,
        duty: slots[i].defaultDuty,
      };
      const profile = squad.players.find((p) => p.id === assignment.playerId) ?? squad.players[i];
      const role = ROLES[assignment.role];
      const duty = DUTY_MODIFIERS[assignment.duty];
      const slot = slots[i];
      const isWideProbe = i > 0 && slot.xFrac >= 0.44 && Math.abs(slot.yFrac - 0.5) >= 0.28;

      this.players.push({
        index: teamIdx * 11 + i,
        teamIdx,
        team,
        slotIndex: i,
        id: profile.id,
        num: profile.number,
        isGK: i === 0,
        role: assignment.role,
        attrs: profile.attrs,
        x: HALF_LENGTH,
        y: HALF_WIDTH,
        z: 0,
        vx: 0,
        vy: 0,
        facing: teamIdx === 0 ? 0 : Math.PI,
        anchorX: HALF_LENGTH,
        anchorY: HALF_WIDTH,
        targetX: HALF_LENGTH,
        targetY: HALF_WIDTH,
        action: 'idle',
        actionTimer: 0,
        decisionTimer: this.rng.range(0, 0.35),
        stamina: 100,
        pickupCooldown: 0,
        yellowCard: false,
        redCard: false,
        roamRadius: role.roamRadius,
        verticalOffset: role.verticalOffset + duty.vertical,
        widthOffset: role.widthOffset,
        pressMult: role.pressMultiplier * duty.press,
        passRisk: role.passRisk * duty.risk,
        throughBallBias: role.throughBallBias * duty.risk,
        longBallBias: role.longBallBias,
        crossBias: role.crossBias,
        dribbleBias: role.dribbleBias,
        shootBias: role.shootBias * duty.shoot,
        boxRunBias: role.boxRunBias * duty.boxRun,
        aerialTargetBonus: role.aerialTargetBonus,
        isStrikerProbe: i === strikerSlot,
        isWideProbe,
        pendingKind: 'none',
        pendingTargetIdx: -1,
        pendingTargetX: HALF_LENGTH,
        pendingTargetY: HALF_WIDTH,
        pendingAimSign: 1,
        pendingIsThrough: false,
        pendingIsLong: false,
        pendingSit: 'open_play',
      });
    }
  }

  public applyTactic(team: TeamSide, newTactic: TeamTactic): void {
    const teamIdx = team === 'home' ? 0 : 1;
    const copied = this.copyTactic(newTactic);
    this.tactics[teamIdx] = copied;
    const squad = teamIdx === 0 ? this.config.homeSquad : this.config.awaySquad;
    const slots = getEffectiveSlots(copied);
    let strikerSlot = 10;
    let maxX = -1;
    for (let i = 1; i < slots.length; i++) {
      if (slots[i].xFrac > maxX) {
        maxX = slots[i].xFrac;
        strikerSlot = i;
      }
    }

    for (let i = 0; i < 11; i++) {
      const p = this.players[teamIdx * 11 + i];
      const a = copied.assignments[i];
      if (!a) continue;
      const profile = squad.players.find((pl) => pl.id === a.playerId);
      if (profile) {
        p.id = profile.id;
        p.num = profile.number;
        p.attrs = profile.attrs;
      }
      const role = ROLES[a.role];
      const duty = DUTY_MODIFIERS[a.duty];
      p.role = a.role;
      p.roamRadius = role.roamRadius;
      p.verticalOffset = role.verticalOffset + duty.vertical;
      p.widthOffset = role.widthOffset;
      p.pressMult = role.pressMultiplier * duty.press;
      p.passRisk = role.passRisk * duty.risk;
      p.throughBallBias = role.throughBallBias * duty.risk;
      p.longBallBias = role.longBallBias;
      p.crossBias = role.crossBias;
      p.dribbleBias = role.dribbleBias;
      p.shootBias = role.shootBias * duty.shoot;
      p.boxRunBias = role.boxRunBias * duty.boxRun;
      p.aerialTargetBonus = role.aerialTargetBonus;
      p.isStrikerProbe = i === strikerSlot;
      p.isWideProbe = i > 0 && slots[i].xFrac >= 0.44 && Math.abs(slots[i].yFrac - 0.5) >= 0.28;
    }
  }

  private teamAttacksRight(teamIdx: 0 | 1): boolean {
    return teamIdx === 0 ? this.homeAttacksRight : !this.homeAttacksRight;
  }

  /** Converts world coordinates into attack-right normalized coords for `teamIdx`. */
  private toNormX(teamIdx: 0 | 1, x: number): number {
    return this.teamAttacksRight(teamIdx) ? x : PITCH_LENGTH - x;
  }
  private toNormY(teamIdx: 0 | 1, y: number): number {
    return this.teamAttacksRight(teamIdx) ? y : PITCH_WIDTH - y;
  }
  private fromNormX(teamIdx: 0 | 1, nx: number): number {
    return this.teamAttacksRight(teamIdx) ? nx : PITCH_LENGTH - nx;
  }
  private fromNormY(teamIdx: 0 | 1, ny: number): number {
    return this.teamAttacksRight(teamIdx) ? ny : PITCH_WIDTH - ny;
  }

  private currentMinute(): number {
    return Math.min(99, Math.floor(this.tick / 600) + 1);
  }

  private emitEvent(
    type: MatchEventType,
    teamIdx: 0 | 1,
    x: number,
    y: number,
    z: number,
    playerIdx?: number,
    xG?: number,
    situation?: ShotSituation,
    isSetPiece?: boolean
  ): void {
    if (!this.recordEvents) return;
    this.events.push({
      tick: this.tick,
      minute: this.currentMinute(),
      team: teamIdx === 0 ? 'home' : 'away',
      playerId: playerIdx !== undefined && playerIdx >= 0 ? this.players[playerIdx].id : undefined,
      type,
      x,
      y,
      z,
      xG,
      situation,
      isSetPiece,
    });
  }

  public isFinished(): boolean {
    return this.phase === 'FULL_TIME';
  }

  public getPhase(): MatchPhase {
    return this.phase;
  }

  public getTick(): number {
    return this.tick;
  }

  /** Steps simulation by exactly one fixed 0.1s tick. */
  public step(): void {
    if (this.phase === 'FULL_TIME') return;

    // Replay queued commands deterministically at their exact tick
    while (this.commandCursor < this.commandsQueue.length && this.commandsQueue[this.commandCursor].tick <= this.tick) {
      const cmd = this.commandsQueue[this.commandCursor++];
      if (cmd.type === 'UPDATE_TACTIC') {
        this.applyTactic(cmd.team, cmd.tactic);
      }
    }

    this.tick += 1;

    // Half-time & full-time checks
    if (this.half === 1 && this.tick >= TICKS_PER_HALF + this.stoppageTicksHalf1) {
      this.half = 2;
      this.homeAttacksRight = false;
      this.pendingKickOffTeam = 1;
      this.tick = TICKS_PER_HALF; // normalize start of half 2 at 45:00
      this.emitEvent('HALF_TIME', 0, HALF_LENGTH, HALF_WIDTH, 0);
      this.setupKickOff(1);
      return;
    }

    if (this.half === 2 && this.tick >= TICKS_PER_HALF * 2 + this.stoppageTicksHalf2) {
      this.finishMatch();
      return;
    }

    if (this.lastGoalSetPieceWindow > 0) this.lastGoalSetPieceWindow -= 1;

    // Cooldowns
    for (let i = 0; i < 22; i++) {
      const p = this.players[i];
      if (p.pickupCooldown > 0) p.pickupCooldown -= SIM_DT;
      if (p.actionTimer > 0) {
        p.actionTimer -= SIM_DT;
        if (p.actionTimer <= 0 && this.ball.ownerIdx !== i) {
          p.action = 'idle';
        }
      }
    }

    // Track possession tick
    if (this.phase === 'OPEN_PLAY') {
      if (this.ball.ownerIdx >= 0) {
        this.stats[this.players[this.ball.ownerIdx].teamIdx].possessionTicks += 1;
      } else if (this.ball.lastTouchTeam !== -1) {
        this.stats[this.ball.lastTouchTeam].possessionTicks += 1;
      }
    }

    // Update offside lines every tick & refresh GameplayFootball MentalImage every 2 ticks (0.2s lag)
    this.computeOffsideLines();
    maybeCaptureMentalImage(
      this.mentalImage,
      this.players,
      this.ball.x,
      this.ball.y,
      this.ball.vx,
      this.ball.vy,
      this.tick,
      2
    );

    // Handle active restart / goal reset timers
    if (this.phase !== 'OPEN_PLAY') {
      this.stepSetPiecePhase();
      return;
    }

    // Advance ball kinematics (if not glued to owner)
    this.stepBallPhysics();

    if (this.phase !== 'OPEN_PLAY') return;

    // Update pressing & unique 1-to-1 man-marking assignments
    this.updatePressers();
    this.assignManMarking();

    // Update all players (GK AI, off-ball movement, stamina drain)
    for (let i = 0; i < 22; i++) {
      const p = this.players[i];
      if (p.redCard) {
        p.vx = 0;
        p.vy = 0;
        continue;
      }
      if (i === this.ball.ownerIdx) {
        this.stepBallCarrier(p);
      } else if (p.isGK) {
        this.stepGoalkeeperOffBall(p);
      } else {
        this.stepOutfieldOffBall(p);
      }
    }

    // Solid player-vs-player body collisions (prevents ghosting through opponents/teammates with no rubber-band bounce)
    this.resolvePlayerBodyCollisions();

    // If a goal shot is flying into / rippling in the net, skip pickups & tackles
    if (this.ball.pendingGoalTeam >= 0) {
      return;
    }

    // Check ball pickup / interception / GK save or claim if ball is free
    if (this.ball.passGraceTicks > 0) {
      this.ball.passGraceTicks -= 1;
    } else if (this.ball.ownerIdx < 0) {
      this.checkLooseBallControl();
    } else {
      // Check active tackle / duel against ball carrier
      this.checkDefenderTackles();
    }

    // Smoothly settle ball onto carrier's foot lead (zero abrupt teleporting)
    if (this.ball.ownerIdx >= 0) {
      const owner = this.players[this.ball.ownerIdx];
      const lead = 0.50;
      const targetBX = clamp(owner.x + Math.cos(owner.facing) * lead, 0.2, PITCH_LENGTH - 0.2);
      const targetBY = clamp(owner.y + Math.sin(owner.facing) * lead, 0.2, PITCH_WIDTH - 0.2);
      const dxB = targetBX - this.ball.x;
      const dyB = targetBY - this.ball.y;
      const dB = Math.hypot(dxB, dyB);
      if (dB > 0.38) {
        const pull = Math.min(dB, 0.38);
        this.ball.x += (dxB / dB) * pull;
        this.ball.y += (dyB / dB) * pull;
      } else {
        this.ball.x = targetBX;
        this.ball.y = targetBY;
      }
      this.ball.z = 0.11 + Math.max(0, (this.ball.z - 0.11) * 0.45);
      this.ball.vx = owner.vx;
      this.ball.vy = owner.vy;
      this.ball.vz = 0;
    }
  }

  /**
   * Solid shoulder/body collision resolution between players (radius ~0.41 m each).
   * Prevents overlapping/ghosting and transfers a small physical impulse without magnetic rebounding.
   */
  private resolvePlayerBodyCollisions(): void {
    const minDist = 0.82;
    const minDistSq = minDist * minDist;
    for (let i = 0; i < 22; i++) {
      const a = this.players[i];
      if (a.redCard) continue;
      for (let j = i + 1; j < 22; j++) {
        const b = this.players[j];
        if (b.redCard) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dSq = dx * dx + dy * dy;
        if (dSq >= minDistSq) continue;
        const d = dSq < 1e-6 ? 0.001 : Math.sqrt(dSq);
        const nx = dSq < 1e-6 ? Math.cos(i * 2.1 + j) : dx / d;
        const ny = dSq < 1e-6 ? Math.sin(i * 2.1 + j) : dy / d;
        const overlap = minDist - (dSq < 1e-6 ? 0 : d);

        // Stronger players hold slightly more ground in physical contact
        const strA = 0.65 + (a.attrs.strength / 100) * 0.7;
        const strB = 0.65 + (b.attrs.strength / 100) * 0.7;
        const invSum = 1 / (strA + strB);
        const shareA = strB * invSum;
        const shareB = strA * invSum;

        a.x = clamp(a.x - nx * overlap * shareA, 0.5, PITCH_LENGTH - 0.5);
        a.y = clamp(a.y - ny * overlap * shareA, 0.5, PITCH_WIDTH - 0.5);
        b.x = clamp(b.x + nx * overlap * shareB, 0.5, PITCH_LENGTH - 0.5);
        b.y = clamp(b.y + ny * overlap * shareB, 0.5, PITCH_WIDTH - 0.5);

        // Mild inelastic momentum transfer along contact normal (restitution 0.14 — no pinball bounce)
        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const velAlongNormal = rvx * nx + rvy * ny;
        if (velAlongNormal < 0) {
          const impulse = -1.14 * velAlongNormal;
          a.vx -= nx * impulse * shareA;
          a.vy -= ny * impulse * shareA;
          b.vx += nx * impulse * shareB;
          b.vy += ny * impulse * shareB;
        }
      }
    }
  }

  private finishMatch(): void {
    this.phase = 'FULL_TIME';
    for (let t = 0; t < 2; t++) {
      let sum = 0;
      let count = 0;
      for (let i = 0; i < 11; i++) {
        const p = this.players[t * 11 + i];
        if (!p.redCard) {
          sum += p.stamina;
          count += 1;
        }
      }
      this.stats[t].avgStaminaEnd = count > 0 ? sum / count : 0;
    }
    this.emitEvent('FULL_TIME', 0, HALF_LENGTH, HALF_WIDTH, 0);
  }

  private computeOffsideLines(): void {
    // 2nd-last defender X (in world coords)
    let homeMax1 = 0;
    let homeMax2 = 0;
    let awayMin1 = PITCH_LENGTH;
    let awayMin2 = PITCH_LENGTH;

    if (this.homeAttacksRight) {
      // Home defends x=0 -> find 2 smallest X for home, 2 largest X for away
      let h1 = PITCH_LENGTH, h2 = PITCH_LENGTH;
      let a1 = 0, a2 = 0;
      for (let i = 0; i < 11; i++) {
        const hp = this.players[i];
        if (!hp.redCard) {
          if (hp.x < h1) { h2 = h1; h1 = hp.x; }
          else if (hp.x < h2) { h2 = hp.x; }
        }
        const ap = this.players[11 + i];
        if (!ap.redCard) {
          if (ap.x > a1) { a2 = a1; a1 = ap.x; }
          else if (ap.x > a2) { a2 = ap.x; }
        }
      }
      this.offsideLineHomeX = h2;
      this.offsideLineAwayX = a2;
    } else {
      // Home defends x=105 -> find 2 largest X for home, 2 smallest X for away
      for (let i = 0; i < 11; i++) {
        const hp = this.players[i];
        if (!hp.redCard) {
          if (hp.x > homeMax1) { homeMax2 = homeMax1; homeMax1 = hp.x; }
          else if (hp.x > homeMax2) { homeMax2 = hp.x; }
        }
        const ap = this.players[11 + i];
        if (!ap.redCard) {
          if (ap.x < awayMin1) { awayMin2 = awayMin1; awayMin1 = ap.x; }
          else if (ap.x < awayMin2) { awayMin2 = ap.x; }
        }
      }
      this.offsideLineHomeX = homeMax2;
      this.offsideLineAwayX = awayMin2;
    }
  }

  private setupKickOff(teamIdx: 0 | 1): void {
    this.phase = 'KICK_OFF';
    this.phaseTimer = ENGINE_TUNING.restartDelayTicks;
    this.restartTeam = teamIdx;
    this.restartX = HALF_LENGTH;
    this.restartY = HALF_WIDTH;
    this.offsideActive = false;

    this.ball.x = HALF_LENGTH;
    this.ball.y = HALF_WIDTH;
    this.ball.z = 0.11;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.ownerIdx = -1;
    this.ball.isShot = false;
    this.ball.isCross = false;
    this.ball.isThroughBall = false;
    this.ball.setPieceOrigin = 'none';
    this.ball.lastTouchTeam = teamIdx;

    // Place both squads cleanly in their own halves
    for (let t = 0 as 0 | 1; t < 2; t = (t + 1) as 0 | 1) {
      const tactic = this.tactics[t];
      const slots = getEffectiveSlots(tactic);
      for (let i = 0; i < 11; i++) {
        const p = this.players[t * 11 + i];
        if (p.redCard) continue;
        const nx = Math.min(HALF_LENGTH - 2.2, slots[i].xFrac * (HALF_LENGTH * 0.94));
        const ny = slots[i].yFrac * PITCH_WIDTH;
        p.x = this.fromNormX(t, i === 0 ? 4 : nx);
        p.y = this.fromNormY(t, ny);
        p.z = 0;
        p.vx = 0;
        p.vy = 0;
        p.facing = this.teamAttacksRight(t) ? 0 : Math.PI;
        p.action = 'idle';
        p.pendingKind = 'none';
      }
    }

    // Put kick-off striker at center spot
    const taker = this.players[teamIdx * 11 + 10];
    taker.x = HALF_LENGTH;
    taker.y = HALF_WIDTH;
    taker.action = 'set_piece';
    // Push opposing team outside center circle
    const oppIdx: 0 | 1 = teamIdx === 0 ? 1 : 0;
    for (let i = 1; i < 11; i++) {
      const op = this.players[oppIdx * 11 + i];
      const dx = op.x - HALF_LENGTH;
      const dy = op.y - HALF_WIDTH;
      const d = Math.hypot(dx, dy);
      if (d < CENTER_CIRCLE_RADIUS + 1.5) {
        op.x = this.fromNormX(oppIdx, HALF_LENGTH - CENTER_CIRCLE_RADIUS - 2.5);
      }
    }

    resetMentalImage(
      this.mentalImage,
      this.players,
      this.ball.x,
      this.ball.y,
      this.ball.vx,
      this.ball.vy,
      this.tick
    );
  }

  private setupRestart(phase: MatchPhase, teamIdx: 0 | 1, x: number, y: number): void {
    this.phase = phase;
    this.phaseTimer =
      phase === 'GOAL_RESET'
        ? ENGINE_TUNING.goalResetTicks
        : phase === 'GOAL_KICK'
          ? ENGINE_TUNING.goalKickDelayTicks
          : ENGINE_TUNING.restartDelayTicks;
    this.restartTeam = teamIdx;
    this.restartX = clamp(x, 0.5, PITCH_LENGTH - 0.5);
    this.restartY = clamp(y, 0.5, PITCH_WIDTH - 0.5);
    this.offsideActive = false;

    this.ball.ownerIdx = -1;
    this.ball.x = this.restartX;
    this.ball.y = this.restartY;
    this.ball.z = 0.11;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.isShot = false;
    this.ball.isCross = false;
    this.ball.isThroughBall = false;
    this.ball.isSetPieceDelivery = false;
    this.ball.spinZ = 0;
    this.ball.spinTop = 0;
    this.ball.pendingGoalTeam = -1;
    this.ball.pendingGoalTimer = 0;

    for (let i = 0; i < 22; i++) {
      this.players[i].pendingKind = 'none';
    }

    if (phase === 'THROW_IN') this.stats[teamIdx].throwIns += 1;
    if (phase === 'GOAL_KICK') this.stats[teamIdx].goalKicks += 1;
    if (phase === 'CORNER') {
      this.stats[teamIdx].corners += 1;
      this.emitEvent('CORNER', teamIdx, this.restartX, this.restartY, 0, undefined, undefined, undefined, true);
    }
    if (phase === 'FREE_KICK_DIRECT' || phase === 'FREE_KICK_INDIRECT') {
      this.stats[teamIdx].freeKicks += 1;
    }
    if (phase === 'PENALTY') {
      this.stats[teamIdx].penalties += 1;
      this.emitEvent('PENALTY', teamIdx, this.restartX, this.restartY, 0, undefined, 0.77, 'penalty', true);
    }
  }

  private stepSetPiecePhase(): void {
    this.phaseTimer -= 1;

    // Gentle movement toward restart shape during wait (including full goal-kick reset)
    if (this.phase === 'GOAL_KICK') {
      this.positionForGoalKick(this.restartTeam);
      if (this.phaseTimer > 0) return;
      // Do not take the goal kick while any opponent is still inside the penalty box (up to safety cap)
      const oppTeam: 0 | 1 = this.restartTeam === 0 ? 1 : 0;
      let oppInBox = false;
      for (let i = 0; i < 11; i++) {
        const opp = this.players[oppTeam * 11 + i];
        if (opp.redCard) continue;
        const onx = this.toNormX(this.restartTeam, opp.x);
        const ony = this.toNormY(this.restartTeam, opp.y);
        if (onx < PENALTY_BOX_LENGTH + 1.2 && Math.abs(ony - HALF_WIDTH) < PENALTY_BOX_WIDTH * 0.5 + 1.0) {
          oppInBox = true;
          break;
        }
      }
      if (oppInBox && this.phaseTimer > -20) return;
    } else if (this.phase === 'CORNER' || this.phase === 'FREE_KICK_DIRECT' || this.phase === 'FREE_KICK_INDIRECT') {
      this.positionForSetPiece(this.phase, this.restartTeam);
    }

    if (this.phaseTimer > 0) return;

    const t = this.restartTeam;
    if (this.phase === 'GOAL_RESET') {
      this.setupKickOff(this.pendingKickOffTeam);
      return;
    }

    if (this.phase === 'KICK_OFF') {
      const taker = this.players[t * 11 + 10];
      const target = this.players[t * 11 + 6]; // CM / DM short lay-off
      this.phase = 'OPEN_PLAY';
      this.kickBallToward(taker, target.x, target.y, 12, 0.05, false, false, 'none');
      this.ball.passTargetIdx = target.index;
      return;
    }

    if (this.phase === 'GOAL_KICK') {
      const gk = this.players[t * 11];
      gk.x = this.restartX;
      gk.y = this.restartY;
      gk.vx = 0;
      gk.vy = 0;
      this.phase = 'OPEN_PLAY';
      this.executeGKDistribution(gk, true);
      return;
    }

    if (this.phase === 'THROW_IN') {
      const taker = this.findNearestOutfield(t, this.restartX, this.restartY);
      taker.x = this.restartX;
      taker.y = this.restartY;
      const nx = this.toNormX(t, this.restartX);
      this.phase = 'OPEN_PLAY';
      // In final 25m, chance to launch long throw into box
      if (nx > 80 && this.rng.chance(0.28)) {
        const boxX = this.fromNormX(t, 95);
        const boxY = HALF_WIDTH + this.rng.range(-7, 7);
        this.kickBallToward(taker, boxX, boxY, 16, 4.2, false, true, 'throw_in');
        this.ball.isSetPieceDelivery = true;
        this.lastGoalSetPieceWindow = 65; // 6.5s throw-in goal window
      } else {
        const target = this.findOpenTeammateNear(t, taker.index, 22);
        if (target) {
          this.kickBallToward(taker, target.x, target.y, 11.5, 1.4, false, false, 'throw_in');
          this.ball.passTargetIdx = target.index;
          this.stats[t].passesAttempted += 1;
        }
      }
      return;
    }

    if (this.phase === 'CORNER') {
      this.phase = 'OPEN_PLAY';
      const routine = this.tactics[t].cornerRoutine;
      const taker = this.findNearestOutfield(t, this.restartX, this.restartY);
      taker.x = this.restartX;
      taker.y = this.restartY;
      this.stats[t].passesAttempted += 1;
      this.stats[t].crossesAttempted += 1;

      if (routine === 'short') {
        const support = this.findOpenTeammateNear(t, taker.index, 18);
        if (support) {
          this.kickBallToward(taker, support.x, support.y, 11, 0.1, false, false, 'corner');
          this.ball.passTargetIdx = support.index;
          this.lastGoalSetPieceWindow = 90;
          return;
        }
      }

      // Lofted corner delivery into near / central / back post
      const zoneRoll = this.rng.next();
      const targetNormX = routine === 'in_swing' ? this.rng.range(96, 100.5) : this.rng.range(93, 98.5);
      const sideSign = this.toNormY(t, this.restartY) < HALF_WIDTH ? -1 : 1;
      const targetNormY =
        zoneRoll < 0.32
          ? HALF_WIDTH + sideSign * this.rng.range(3.5, 7) // near post
          : zoneRoll < 0.75
            ? HALF_WIDTH + this.rng.range(-4, 4)          // central 6-10m
            : HALF_WIDTH - sideSign * this.rng.range(3.5, 7.5); // far post

      this.kickBallToward(
        taker,
        this.fromNormX(t, targetNormX),
        this.fromNormY(t, targetNormY),
        this.rng.range(16.5, 20.5),
        this.rng.range(4.4, 6.2),
        false,
        true,
        'corner'
      );
      // Real corner curve matching routine: in-swing bends toward goal line, out-swing bends away
      const curlSign = routine === 'in_swing' ? sideSign : -sideSign;
      this.ball.spinZ = curlSign * (this.teamAttacksRight(t) ? 14 : -14);
      this.ball.spinTop = -2.2; // slight backspin float
      this.ball.isSetPieceDelivery = true;
      this.lastGoalSetPieceWindow = 90; // 9s corner sequence window
      return;
    }

    if (this.phase === 'FREE_KICK_DIRECT') {
      const taker = this.findBestFreeKickTaker(t);
      taker.x = this.restartX;
      taker.y = this.restartY;
      const nx = this.toNormX(t, this.restartX);
      const ny = this.toNormY(t, this.restartY);
      const { dist } = computeShotGeometry(nx, ny);
      this.phase = 'OPEN_PLAY';

      // Direct shot if inside 30m and reasonable angle
      if (dist <= 30 && Math.abs(ny - HALF_WIDTH) < 20 && this.rng.chance(0.68)) {
        this.lastGoalSetPieceWindow = 40;
        this.executeShot(taker, 'direct_fk', true);
      } else {
        // Cross / delivery into the box
        const boxX = this.fromNormX(t, this.rng.range(91, 98));
        const boxY = this.fromNormY(t, HALF_WIDTH + this.rng.range(-8, 8));
        this.kickBallToward(taker, boxX, boxY, this.rng.range(17, 22), this.rng.range(3.8, 5.8), false, true, 'fk');
        this.ball.isSetPieceDelivery = true;
        this.lastGoalSetPieceWindow = 75;
      }
      return;
    }

    if (this.phase === 'FREE_KICK_INDIRECT') {
      const taker = this.findNearestOutfield(t, this.restartX, this.restartY);
      taker.x = this.restartX;
      taker.y = this.restartY;
      const nx = this.toNormX(t, this.restartX);
      this.phase = 'OPEN_PLAY';
      if (nx > 68 && this.rng.chance(0.45)) {
        const boxX = this.fromNormX(t, this.rng.range(91, 97));
        const boxY = this.fromNormY(t, HALF_WIDTH + this.rng.range(-9, 9));
        this.kickBallToward(taker, boxX, boxY, 18, 4.2, false, true, 'fk');
        this.ball.isSetPieceDelivery = true;
        this.lastGoalSetPieceWindow = 65;
      } else {
        const mate = this.findOpenTeammateNear(t, taker.index, 24);
        if (mate) {
          this.kickBallToward(taker, mate.x, mate.y, 13, 0.2, false, false, 'none');
          this.ball.passTargetIdx = mate.index;
          this.stats[t].passesAttempted += 1;
        }
      }
      return;
    }

    if (this.phase === 'PENALTY') {
      const taker = this.findBestPenaltyTaker(t);
      const penX = this.fromNormX(t, PITCH_LENGTH - PENALTY_SPOT_DIST);
      taker.x = penX;
      taker.y = HALF_WIDTH;
      this.phase = 'OPEN_PLAY';
      this.lastGoalSetPieceWindow = 20;
      this.executeShot(taker, 'penalty', true);
    }
  }

  private positionForSetPiece(phase: MatchPhase, attackingTeam: 0 | 1): void {
    const defendingTeam: 0 | 1 = attackingTeam === 0 ? 1 : 0;
    const isCorner = phase === 'CORNER';
    const stepCap = 1.05;
    const moveSmooth = (pl: SimPlayer, tx: number, ty: number) => {
      const dx = tx - pl.x;
      const dy = ty - pl.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.35) {
        const step = Math.min(d, stepCap);
        pl.x += (dx / d) * step;
        pl.y += (dy / d) * step;
        pl.facing = Math.atan2(dy, dx);
        pl.vx = (dx / d) * (step / SIM_DT);
        pl.vy = (dy / d) * (step / SIM_DT);
        pl.action = 'run';
      } else {
        pl.vx = 0;
        pl.vy = 0;
      }
    };
    // Move 4-5 tallest/box-run attackers into penalty area
    const boxAttackers = [10, 9, 8, 2, 3];
    for (let k = 0; k < boxAttackers.length; k++) {
      const p = this.players[attackingTeam * 11 + boxAttackers[k]];
      if (p.redCard) continue;
      const tx = this.fromNormX(attackingTeam, isCorner ? 94 + (k % 3) * 2.1 : 88 + (k % 3) * 2.8);
      const ty = this.fromNormY(attackingTeam, HALF_WIDTH - 9 + k * 4.5);
      moveSmooth(p, tx, ty);
    }
    // Rest defense holds near halfway
    const restDef = [1, 4, 5];
    for (let k = 0; k < restDef.length; k++) {
      const p = this.players[attackingTeam * 11 + restDef[k]];
      if (p.redCard) continue;
      const tx = this.fromNormX(attackingTeam, 52 + k * 2);
      const ty = this.fromNormY(attackingTeam, 22 + k * 12);
      moveSmooth(p, tx, ty);
    }
    // Defending team packs box (GK stays near line)
    const gk = this.players[defendingTeam * 11];
    const gkTx = this.fromNormX(defendingTeam, 1.6);
    moveSmooth(gk, gkTx, HALF_WIDTH);

    for (let i = 1; i < 8; i++) {
      const d = this.players[defendingTeam * 11 + i];
      if (d.redCard) continue;
      const tx = this.fromNormX(defendingTeam, 6 + (i % 3) * 2.6);
      const ty = this.fromNormY(defendingTeam, HALF_WIDTH - 10 + i * 3.1);
      moveSmooth(d, tx, ty);
    }
  }

  /**
   * Resets both teams cleanly for a goal kick so the taking side settles into
   * build-up shape and every opposing player clears outside the penalty box
   * before the goalkeeper restarts play.
   */
  private positionForGoalKick(gkTeam: 0 | 1): void {
    const oppTeam: 0 | 1 = gkTeam === 0 ? 1 : 0;
    const gk = this.players[gkTeam * 11];
    const stepCap = 1.05; // Realistic smooth jog/sprint into restart position (no 15m teleporting)
    const moveTowardSmooth = (pl: SimPlayer, tx: number, ty: number) => {
      const dx = tx - pl.x;
      const dy = ty - pl.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.35) {
        const step = Math.min(d, stepCap);
        pl.x += (dx / d) * step;
        pl.y += (dy / d) * step;
        pl.facing = Math.atan2(dy, dx);
        pl.vx = (dx / d) * (step / SIM_DT);
        pl.vy = (dy / d) * (step / SIM_DT);
        pl.action = 'run';
      } else {
        pl.vx = 0;
        pl.vy = 0;
        pl.action = 'idle';
      }
    };

    moveTowardSmooth(gk, this.restartX, this.restartY);
    gk.action = Math.hypot(this.restartX - gk.x, this.restartY - gk.y) > 0.6 ? 'run' : 'set_piece';

    // Taking team build-up shape
    const ownSpots: Array<[number, number]> = [
      [0, 0],
      [15, 11],
      [13, 27],
      [13, 41],
      [15, 57],
      [30, 26],
      [31, 34],
      [30, 42],
      [54, 15],
      [62, 34],
      [54, 53],
    ];
    for (let i = 1; i < 11; i++) {
      const p = this.players[gkTeam * 11 + i];
      if (p.redCard) continue;
      moveTowardSmooth(p, this.fromNormX(gkTeam, ownSpots[i][0]), this.fromNormY(gkTeam, ownSpots[i][1]));
    }

    // Opposing team GK stays on his goal line; outfield players run cleanly OUTSIDE the penalty box
    const oppGK = this.players[oppTeam * 11];
    moveTowardSmooth(oppGK, this.fromNormX(oppTeam, 2.0), HALF_WIDTH);

    const oppSpotsInGKFrame: Array<[number, number]> = [
      [0, 0],
      [68, 12],
      [70, 26],
      [70, 42],
      [68, 56],
      [44, 18],
      [46, 34],
      [44, 50],
      [25, 16],
      [22.5, 34],
      [25, 52],
    ];
    for (let i = 1; i < 11; i++) {
      const opp = this.players[oppTeam * 11 + i];
      if (opp.redCard) continue;
      moveTowardSmooth(opp, this.fromNormX(gkTeam, oppSpotsInGKFrame[i][0]), this.fromNormY(gkTeam, oppSpotsInGKFrame[i][1]));
      const curNx = this.toNormX(gkTeam, opp.x);
      const curNy = this.toNormY(gkTeam, opp.y);
      if (curNx < PENALTY_BOX_LENGTH + 1.5 && Math.abs(curNy - HALF_WIDTH) < PENALTY_BOX_WIDTH * 0.5 + 1.0) {
        opp.x = this.fromNormX(gkTeam, Math.min(PENALTY_BOX_LENGTH + 1.8, curNx + 1.25));
      }
    }
  }

  private stepBallPhysics(): void {
    const b = this.ball;
    const SUBSTEPS = 8;
    const subDt = SIM_DT / SUBSTEPS;

    // Restitution & spin-bite tuned by pitch condition (wet skids fast & low, dry bounces higher & grips)
    const pitchCond = this.config.pitchCondition;
    const bounceRestitution = pitchCond === 'wet' ? 0.44 : pitchCond === 'dry' ? 0.56 : 0.5;
    const bounceFriction = pitchCond === 'wet' ? 0.96 : pitchCond === 'dry' ? 0.84 : 0.9;
    const airDragK = 0.0135;    // quadratic drag coeff (1/m)
    const magnusSideK = 0.0082; // side curl strength
    const magnusTopK = 0.0052;  // topspin dip / backspin lift strength
    const netDepth = 2.0;

    for (let s = 0; s < SUBSTEPS; s++) {
      const prevX = b.x;
      const prevY = b.y;
      const prevZ = b.z;
      const spdSq = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz;
      const spd = Math.sqrt(spdSq);

      // Aerodynamic quadratic drag + Magnus spin force while airborne
      if (b.z > 0.04 && spd > 0.8) {
        const dragA = airDragK * spd;
        b.vx -= b.vx * dragA * subDt;
        b.vy -= b.vy * dragA * subDt;
        b.vz -= b.vz * dragA * subDt;

        const hSpd = Math.hypot(b.vx, b.vy);
        if (hSpd > 1.2 && (Math.abs(b.spinZ) > 0.1 || Math.abs(b.spinTop) > 0.1)) {
          // Lateral Magnus curl perpendicular to horizontal flight vector
          const perpX = -b.vy / hSpd;
          const perpY = b.vx / hSpd;
          const latA = b.spinZ * hSpd * magnusSideK;
          b.vx += perpX * latA * subDt;
          b.vy += perpY * latA * subDt;
          // Topspin dips downward, backspin floats upward
          b.vz -= b.spinTop * hSpd * magnusTopK * subDt;
        }
        const spinDecay = Math.max(0, 1 - 0.65 * subDt);
        b.spinZ *= spinDecay;
        b.spinTop *= spinDecay;
      }

      // Gravity in air
      if (b.z > 0) {
        b.vz -= ENGINE_TUNING.gravity * subDt;
      }

      // Integrate position
      b.x += b.vx * subDt;
      b.y += b.vy * subDt;
      b.z += b.vz * subDt;

      // Ground bounce with velocity-dependent restitution & topspin/backspin bite
      if (b.z <= 0) {
        b.z = 0;
        if (b.vz < -1.35) {
          b.vz = -b.vz * bounceRestitution;
          b.vx *= bounceFriction;
          b.vy *= bounceFriction;
          // Tangential spin kick forward on topspin or check-up on backspin
          const hSpd = Math.hypot(b.vx, b.vy);
          if (hSpd > 1.0 && Math.abs(b.spinTop) > 0.2) {
            const kick = clamp(b.spinTop * 0.08, -0.7, 0.9);
            b.vx += (b.vx / hSpd) * kick;
            b.vy += (b.vy / hSpd) * kick;
            b.spinTop *= 0.4;
          }
          b.spinZ *= 0.6;
        } else {
          b.vz = 0;
          const gDamp = Math.max(0, 1 - this.drag * subDt);
          b.vx *= gDamp;
          b.vy *= gDamp;
          b.spinZ *= Math.max(0, 1 - 2.6 * subDt);
          b.spinTop *= Math.max(0, 1 - 2.6 * subDt);
          if (Math.hypot(b.vx, b.vy) < 0.22) {
            b.vx = 0;
            b.vy = 0;
            b.spinZ = 0;
            b.spinTop = 0;
          }
        }
      }

      // Pending goal flight & net damping (zero teleporting!)
      if (b.pendingGoalTeam >= 0) {
        const scoreRight = (b.pendingGoalTeam === 0) === this.homeAttacksRight;
        const goalLineX = scoreRight ? PITCH_LENGTH : 0;
        const insideNet = scoreRight ? b.x >= goalLineX : b.x <= goalLineX;

        if (insideNet) {
          // Soft net pocket damping along side/back/top mesh
          const maxBackX = scoreRight ? goalLineX + netDepth : goalLineX - netDepth;
          if ((scoreRight && b.x > maxBackX) || (!scoreRight && b.x < maxBackX)) {
            b.x = maxBackX;
            b.vx *= -0.18;
            b.vy *= 0.45;
            b.vz *= 0.5;
          }
          if (b.y < HALF_WIDTH - GOAL_HALF_WIDTH + 0.15) {
            b.y = HALF_WIDTH - GOAL_HALF_WIDTH + 0.15;
            b.vy = Math.abs(b.vy) * 0.25;
          } else if (b.y > HALF_WIDTH + GOAL_HALF_WIDTH - 0.15) {
            b.y = HALF_WIDTH + GOAL_HALF_WIDTH - 0.15;
            b.vy = -Math.abs(b.vy) * 0.25;
          }
          if (b.z > 2.38) {
            b.z = 2.38;
            b.vz = -Math.abs(b.vz) * 0.22;
          }
          b.vx *= 0.86;
          b.vy *= 0.86;
        }
        continue;
      }

      // Real 3D SWEPT segment-to-circle ball-vs-body & goalkeeper collision physics
      // Zero tunneling at any shot speed; picks the earliest player hit along the flight segment!
      if (b.ownerIdx < 0 && b.pendingGoalTeam < 0) {
        if (b.bodyIgnoreTicks > 0) b.bodyIgnoreTicks -= 1;
        const curSpd = Math.hypot(b.vx, b.vy, b.vz);
        if (b.isShot && curSpd < 4.5 && b.z < 0.25 && b.shotBlockedRecorded) {
          b.isShot = false;
        }
        const segX = b.x - prevX;
        const segY = b.y - prevY;
        const segLenSq = segX * segX + segY * segY;

        let bestIdx = -1;
        let bestT = 2.0;
        let bestDistSq = Infinity;
        let bestHitX = b.x;
        let bestHitY = b.y;
        let bestHitZ = b.z;
        let bestReach = 0.44;
        let bestIsGK = false;

        for (let pi = 0; pi < 22; pi++) {
          const pl = this.players[pi];
          if (pl.redCard) continue;
          if (pi === b.bodyIgnoreIdx && b.bodyIgnoreTicks > 0) continue;

          let reach = 0.44;
          let maxH = 1.85;
          if (pl.isGK) {
            const isIncomingShot = b.isShot && b.shotTeam !== pl.teamIdx;
            if (!isIncomingShot && curSpd < 11.0) continue;
            // Real diving lateral reach across the goalmouth (approx 3.15m per side on a live shot)
            reach = isIncomingShot ? 3.25 : 0.78;
            maxH = 2.42;
          } else {
            if (b.isShot) {
              // Live shots collide with ALL outfield players (real blocks, deflections & ricochets!)
              reach = 0.44;
            } else {
              // Non-shot passes/crosses: let the intended receiver & teammates control cleanly;
              // only bounce fast wild balls (>= 15.5 m/s) off OPPONENTS' bodies!
              if (curSpd < 15.5) continue;
              if (pi === b.passTargetIdx) continue;
              if (pl.teamIdx === b.lastTouchTeam) continue;
            }
          }

          // Closest point t in [0, 1] on swept segment (prev -> curr) to player center
          let t = 1.0;
          if (segLenSq > 1e-8) {
            t = clamp(((pl.x - prevX) * segX + (pl.y - prevY) * segY) / segLenSq, 0, 1);
          }
          const cx = prevX + segX * t;
          const cy = prevY + segY * t;
          const cz = prevZ + (b.z - prevZ) * t;
          if (cz >= maxH) continue;

          const ddx = cx - pl.x;
          const ddy = cy - pl.y;
          const dSq = ddx * ddx + ddy * ddy;
          if (dSq > reach * reach) continue;

          // Prioritize outfield blockers before GK if roughly tied; otherwise earliest t on ray
          if (t < bestT - 1e-4 || (Math.abs(t - bestT) <= 1e-4 && (!pl.isGK && bestIsGK || dSq < bestDistSq))) {
            bestIdx = pi;
            bestT = t;
            bestDistSq = dSq;
            bestHitX = cx;
            bestHitY = cy;
            bestHitZ = cz;
            bestReach = reach;
            bestIsGK = pl.isGK;
          }
        }

        if (bestIdx >= 0) {
          const pl = this.players[bestIdx];
          if (pl.isGK) {
            const isIncomingShot = b.isShot && b.shotTeam !== pl.teamIdx;
            if (isIncomingShot && !b.shotResolved) {
              // Real diving save probability: keeps match scorelines authentic under fast end-to-end play
              const cornerDist = Math.abs(bestHitY - pl.y);
              const gkDuel = (b.shotKeeperComp - b.shotShooterComp) * 0.008;
              const speedPenalty = clamp((curSpd - 26) * 0.014, 0, 0.12);
              const baseReachSave =
                cornerDist < 1.0 ? 0.95 :
                cornerDist < 1.9 ? 0.89 :
                cornerDist < 2.7 ? 0.82 : 0.66;
              const saveProb = clamp(baseReachSave + gkDuel - speedPenalty, 0.42, 0.97);

              if (this.rng.chance(saveProb)) {
                const attTeam: 0 | 1 = b.shotTeam === 1 ? 1 : 0;
                const defTeam: 0 | 1 = pl.teamIdx;
                this.stats[attTeam].shotsOnTarget += 1;
                this.stats[defTeam].saves += 1;
                addShotToXGBuckets(this.xGBuckets, b.shotRawXG, false);
                b.shotSavedRecorded = true;
                b.shotResolved = true;
                b.isShot = false;
                b.x = bestHitX;
                b.y = bestHitY;
                b.z = bestHitZ;
                pl.action = 'gk_dive';
                pl.actionTimer = 0.65;
                this.emitEvent('SHOT_SAVED', attTeam, b.x, b.y, b.z, b.shotShooterIdx, b.shotRawXG, b.shotSituation, b.shotIsSetPiece);

                // Catch when close to torso & moderate speed; otherwise physically parry off gloves!
                const catchProb = b.shotSituation === 'penalty' ? 0.25 : clamp(0.62 + (pl.attrs.handling - 50) * 0.006, 0.36, 0.84);
                if (cornerDist < 1.35 && curSpd < 31.0 && this.rng.chance(catchProb)) {
                  b.ownerIdx = pl.index;
                  b.vx = 0; b.vy = 0; b.vz = 0;
                  b.lastTouchTeam = defTeam;
                  b.lastTouchPlayer = pl.index;
                  b.spinZ = 0; b.spinTop = 0;
                  b.setPieceOrigin = 'none';
                  pl.decisionTimer = 0.72;
                  return;
                } else {
                  const parrySign = b.y >= HALF_WIDTH ? 1 : -1;
                  const outForCorner = this.rng.chance(0.28);
                  if (outForCorner) {
                    const outDirX = this.teamAttacksRight(defTeam) ? -0.35 : 0.35;
                    const outDirY = parrySign * 0.93;
                    const pSpd = this.rng.range(9.5, 14.5);
                    b.vx = outDirX * pSpd;
                    b.vy = outDirY * pSpd;
                    b.vz = this.rng.range(1.0, 2.4);
                  } else {
                    // Parry back into live play at realistic glove bounce angle
                    const outX = this.teamAttacksRight(defTeam) ? 1 : -1;
                    const pSpd = clamp(curSpd * 0.42, 8.0, 14.0);
                    b.vx = outX * pSpd * 0.68;
                    b.vy = parrySign * pSpd * 0.73;
                    b.vz = Math.max(1.0, Math.abs(b.vz) * 0.4);
                  }
                  b.lastTouchTeam = defTeam;
                  b.lastTouchPlayer = pl.index;
                  b.bodyIgnoreIdx = pl.index;
                  b.bodyIgnoreTicks = 16;
                  b.spinZ = parrySign * 6.0;
                  b.spinTop = -1.2;
                }
              } else {
                // Beaten by shot — keep flying cleanly past fingertips into net!
                b.bodyIgnoreIdx = pl.index;
                b.bodyIgnoreTicks = 24;
              }
            }
          } else {
            // Outfield solid body cylinder deflection!
            // Compute incoming normal using approach ray so fast balls NEVER tunnel or get positive dot!
            const hSpd = Math.max(0.1, Math.hypot(b.vx, b.vy));
            const dirX = b.vx / hSpd;
            const dirY = b.vy / hSpd;
            let nx = bestHitX - pl.x;
            let ny = bestHitY - pl.y;
            const nLen = Math.hypot(nx, ny);
            if (nLen < 1e-4) {
              nx = -dirX;
              ny = -dirY;
            } else {
              nx /= nLen;
              ny /= nLen;
            }
            // If segment midpoint was slightly past center, orient normal back toward incoming ray
            if (dirX * nx + dirY * ny > 0) {
              nx = -nx;
              ny = -ny;
            }
            // Place ball cleanly on the outer front face of the player cylinder
            b.x = pl.x + nx * (bestReach + 0.06);
            b.y = pl.y + ny * (bestReach + 0.06);
            b.z = bestHitZ;

            const dot = b.vx * nx + b.vy * ny;
            const headOn = clamp(Math.abs(dot) / hSpd, 0, 1);
            // Square block rebounds back toward play; glancing clip deflects sharply while continuing forward!
            const isGlancing = b.isShot && headOn < 0.62;
            const restitution = isGlancing ? 0.62 : (b.isShot ? 0.44 : 0.34);
            const damp = isGlancing ? 0.86 : 0.74;
            b.vx = (b.vx - (1 + restitution) * dot * nx) * damp + pl.vx * 0.24;
            b.vy = (b.vy - (1 + restitution) * dot * ny) * damp + pl.vy * 0.24;
            b.vz = Math.max(0.35, b.vz * 0.55 + this.rng.range(-0.25, 1.35));
            b.spinZ = this.rng.range(-8, 8);
            b.spinTop = this.rng.range(-1.5, 2.0);

            if (b.isShot && !b.shotBlockedRecorded && pl.teamIdx !== b.shotTeam) {
              const attTeam: 0 | 1 = b.shotTeam === 1 ? 1 : 0;
              this.stats[attTeam].shotsBlocked += 1;
              b.shotBlockedRecorded = true;
              this.emitEvent('SHOT_BLOCKED', attTeam, b.x, b.y, b.z, b.shotShooterIdx, b.shotRawXG, b.shotSituation, b.shotIsSetPiece);
            }
            b.lastTouchTeam = pl.teamIdx;
            b.lastTouchPlayer = pl.index;
            b.bodyIgnoreIdx = pl.index;
            b.bodyIgnoreTicks = 14;
            // Keep deflected ball alive briefly so it visibly ricochets instead of snapping to feet
            b.passGraceTicks = 2;
            pl.pickupCooldown = 0.28;
          }
        }
      }

      // Real circular goalpost & crossbar collisions on open-play balls
      if ((b.x < 1.2 || b.x > PITCH_LENGTH - 1.2) && b.z <= 2.65) {
        const gx = b.x < HALF_LENGTH ? 0 : PITCH_LENGTH;
        const postY1 = HALF_WIDTH - GOAL_HALF_WIDTH;
        const postY2 = HALF_WIDTH + GOAL_HALF_WIDTH;
        const postR = 0.2;
        if (Math.abs(b.x - gx) < postR) {
          for (const py of [postY1, postY2]) {
            const dy = b.y - py;
            const dx = b.x - gx;
            const d = Math.hypot(dx, dy);
            if (d < postR && d > 1e-4 && b.z < 2.48) {
              const nx = dx / d;
              const ny = dy / d;
              const dot = b.vx * nx + b.vy * ny;
              if (dot < 0) {
                b.vx = (b.vx - 2 * dot * nx) * 0.64;
                b.vy = (b.vy - 2 * dot * ny) * 0.64;
                b.x = gx + nx * (postR + 0.05);
                b.y = py + ny * (postR + 0.05);
                b.isShot = false;
              }
            }
          }
          if (b.y > postY1 && b.y < postY2 && Math.abs(b.z - 2.44) < postR) {
            b.vx *= -0.52;
            b.vz = Math.abs(b.vz) * 0.45 + 0.8;
            b.x = gx + (gx === 0 ? postR + 0.05 : -(postR + 0.05));
            b.isShot = false;
          }
        }
      }

      // Check touchline exit -> Throw-in
      if (b.y < 0 || b.y > PITCH_WIDTH) {
        const lastTeam: 0 | 1 = b.lastTouchTeam === 1 ? 1 : 0;
        const restartTeam: 0 | 1 = lastTeam === 0 ? 1 : 0;
        const ty = b.y < 0 ? 0.3 : PITCH_WIDTH - 0.3;
        this.setupRestart('THROW_IN', restartTeam, b.x, ty);
        return;
      }

      // Check endline exit (x < 0 or x > 105) -> REAL GOAL, Corner, or Goal Kick!
      if (b.x < 0 || b.x > PITCH_LENGTH) {
        const crossedLeft = b.x < 0;
        const defendingTeam: 0 | 1 = crossedLeft
          ? (this.homeAttacksRight ? 0 : 1)
          : (this.homeAttacksRight ? 1 : 0);
        const attackingTeam: 0 | 1 = defendingTeam === 0 ? 1 : 0;
        const lastTeam: 0 | 1 = b.lastTouchTeam === 1 ? 1 : 0;

        // Physically crossed goal line inside frame -> SCORE! (Works for clean shots AND deflected/own goals!)
        if (Math.abs(b.y - HALF_WIDTH) < GOAL_HALF_WIDTH && b.z < 2.44 && b.pendingGoalTeam < 0 && prevX >= 0 && prevX <= PITCH_LENGTH) {
          const scoreTeam = attackingTeam;
          const sc = this.stats[scoreTeam];
          sc.goals += 1;
          if (!b.shotSavedRecorded) sc.shotsOnTarget += 1;
          if (this.currentMinute() >= 75) sc.lateGoals += 1;
          const spOrigin = b.shotIsSetPiece
            ? (b.shotSituation === 'penalty' ? 'penalty' : 'fk')
            : this.lastGoalSetPieceWindow > 0
              ? b.shotSetPieceOrigin
              : 'none';
          const fromSetPiece = b.shotIsSetPiece || spOrigin !== 'none';
          if (fromSetPiece) {
            sc.setPieceGoals += 1;
            if (spOrigin === 'corner') this.cornerGoals += 1;
            else if (spOrigin === 'fk') this.fkGoals += 1;
            else if (spOrigin === 'penalty') this.penaltyGoals += 1;
            else if (spOrigin === 'throw_in') this.throwInGoals += 1;
          }
          if (!b.shotResolved) {
            addShotToXGBuckets(this.xGBuckets, b.shotRawXG, true);
          }
          this.goalMinutes.push(this.currentMinute());
          this.emitEvent('GOAL', scoreTeam, b.x, b.y, b.z, b.shotShooterIdx >= 0 ? b.shotShooterIdx : b.lastTouchPlayer, b.shotRawXG, b.shotSituation, fromSetPiece);
          b.pendingGoalTeam = scoreTeam;
          b.pendingGoalTimer = 0.95;
          b.shotResolved = true;
          b.isShot = false;
          continue;
        }

        // Unsaved shot that missed wide or over the bar
        if (b.isShot && !b.shotResolved && !b.shotBlockedRecorded && !b.shotSavedRecorded) {
          const attTeam: 0 | 1 = b.shotTeam === 1 ? 1 : 0;
          this.stats[attTeam].shotsOffTarget += 1;
          addShotToXGBuckets(this.xGBuckets, b.shotRawXG, false);
          this.emitEvent('SHOT_MISSED', attTeam, b.x, b.y, b.z, b.shotShooterIdx, b.shotRawXG, b.shotSituation, b.shotIsSetPiece);
          b.shotResolved = true;
          b.isShot = false;
        }

        if (lastTeam === defendingTeam) {
          const cx = crossedLeft ? 0.6 : PITCH_LENGTH - 0.6;
          const cy = b.y < HALF_WIDTH ? 0.6 : PITCH_WIDTH - 0.6;
          this.setupRestart('CORNER', attackingTeam, cx, cy);
        } else {
          const gx = crossedLeft ? 5.2 : PITCH_LENGTH - 5.2;
          this.setupRestart('GOAL_KICK', defendingTeam, gx, HALF_WIDTH + (b.y < HALF_WIDTH ? -4.5 : 4.5));
        }
        return;
      }
    }

    // Advance pending goal net timer before kick-off reset
    if (b.pendingGoalTeam >= 0) {
      b.pendingGoalTimer -= SIM_DT;
      if (b.pendingGoalTimer <= 0) {
        const oppIdx: 0 | 1 = b.pendingGoalTeam === 0 ? 1 : 0;
        this.pendingKickOffTeam = oppIdx;
        this.setupRestart('GOAL_RESET', oppIdx, HALF_LENGTH, HALF_WIDTH);
      }
    }
  }

  private updatePressers(): void {
    const bx = this.ball.x;
    const by = this.ball.y;

    for (let t = 0; t < 2; t++) {
      const targetArr = t === 0 ? this.pressedByTeam0 : this.pressedByTeam1;
      targetArr[0] = -1;
      targetArr[1] = -1;

      // Skip pressing if this team owns the ball
      if (this.ball.ownerIdx >= 0 && this.players[this.ball.ownerIdx].teamIdx === t) continue;

      let d1 = Infinity, d2 = Infinity;
      let i1 = -1, i2 = -1;
      for (let i = 1; i < 11; i++) {
        const p = this.players[t * 11 + i];
        if (p.redCard) continue;
        const d = Math.hypot(p.x - bx, p.y - by);
        if (d < d1) {
          d2 = d1; i2 = i1;
          d1 = d; i1 = p.index;
        } else if (d < d2) {
          d2 = d; i2 = p.index;
        }
      }
      targetArr[0] = i1;
      if (this.tactics[t].pressing > 38) {
        targetArr[1] = i2;
      }
    }
  }

  /**
   * Assigns every non-pressing outfield defender a UNIQUE opponent to mark (zero double-marking).
   * Defenders prioritize the attacker closest to their formation anchor so the 4-3-3 shape holds cleanly.
   */
  private assignManMarking(): void {
    this.manMarkTarget.fill(-1);
    for (let t = 0; t < 2; t++) {
      // Skip if this team owns the ball
      if (this.ball.ownerIdx >= 0 && this.players[this.ball.ownerIdx].teamIdx === t) continue;
      if (this.tactics[t].manMarking === false) continue;

      const oppIdx: 0 | 1 = t === 0 ? 1 : 0;
      const oppStart = oppIdx * 11;
      const pressers = t === 0 ? this.pressedByTeam0 : this.pressedByTeam1;
      this.oppAssigned.fill(0);

      // Reserve the opponent ball carrier for the designated presser(s) so nobody else double-marks them
      if (this.ball.ownerIdx >= 0 && this.players[this.ball.ownerIdx].teamIdx === oppIdx) {
        const carrierSlot = this.ball.ownerIdx - oppStart;
        if (carrierSlot >= 0 && carrierSlot < 11) this.oppAssigned[carrierSlot] = 1;
      }

      // Pass order: back line (1..4) first, then midfield, then forwards
      for (let i = 1; i < 11; i++) {
        const p = this.players[t * 11 + i];
        if (p.redCard) continue;
        if (p.index === pressers[0] || p.index === pressers[1]) continue;

        const ax = p.anchorX > 0 ? p.anchorX : p.x;
        const ay = p.anchorY > 0 ? p.anchorY : p.y;
        const maxRadius = 17.5;
        let bestOppIdx = -1;
        let bestDist = maxRadius;

        for (let oi = 1; oi < 11; oi++) {
          if (this.oppAssigned[oi] === 1) continue;
          const o = this.players[oppStart + oi];
          if (o.redCard) continue;
          const d = Math.hypot(o.x - ax, o.y - ay);
          if (d < bestDist) {
            bestDist = d;
            bestOppIdx = o.index;
          }
        }

        if (bestOppIdx >= 0) {
          this.manMarkTarget[p.index] = bestOppIdx;
          this.oppAssigned[bestOppIdx - oppStart] = 1;
        }
      }
    }
  }

  private stepGoalkeeperOffBall(gk: SimPlayer): void {
    const t = gk.teamIdx;
    const goalX = this.fromNormX(t, 0);
    const goalY = HALF_WIDTH;
    const ballNormX = this.toNormX(t, this.ball.x);
    const bx = this.ball.x;
    const by = this.ball.y;

    // GK stays strictly on/near his goal line and is NOT part of the back-4/5 defensive line.
    // Only rushes out if an attacker breaks cleanly inside the 6-yard area (ballNormX < 8.5).
    const oppHasBall = this.ball.ownerIdx >= 0 && this.players[this.ball.ownerIdx].teamIdx !== t;
    if (ballNormX < 8.5 && oppHasBall && this.isThroughOnGoal(this.players[this.ball.ownerIdx])) {
      gk.targetX = clamp(this.fromNormX(t, Math.min(ballNormX, 6.5)), 0.8, PITCH_LENGTH - 0.8);
      gk.targetY = clamp(by, HALF_WIDTH - GOAL_HALF_WIDTH - 0.5, HALF_WIDTH + GOAL_HALF_WIDTH + 0.5);
      gk.action = 'gk_rush';
      this.movePlayerToward(gk, gk.targetX, gk.targetY, true);
      return;
    }

    // Track ball laterally between the posts, holding firmly on/near the goal line (0.85–3.4m)
    const dx = bx - goalX;
    const dy = by - goalY;
    const distToBall = Math.max(1, Math.hypot(dx, dy));
    const depth = clamp(0.85 + (ballNormX / PITCH_LENGTH) * 2.5, 0.85, 3.4);

    const frac = clamp(depth / distToBall, 0, 0.8);
    const targetX = goalX + dx * frac;
    const targetY = clamp(goalY + dy * frac * 0.65, HALF_WIDTH - GOAL_HALF_WIDTH + 0.35, HALF_WIDTH + GOAL_HALF_WIDTH - 0.35);
    gk.anchorX = targetX;
    gk.anchorY = targetY;
    gk.targetX = targetX;
    gk.targetY = targetY;
    gk.action = 'gk_hold';
    this.movePlayerToward(gk, targetX, targetY, false);
    gk.facing = Math.atan2(by - gk.y, bx - gk.x);
  }

  private isThroughOnGoal(attacker: SimPlayer): boolean {
    const defTeam: 0 | 1 = attacker.teamIdx === 0 ? 1 : 0;
    const attNormX = this.toNormX(attacker.teamIdx, attacker.x);
    if (attNormX < 76) return false;
    const attNormY = this.toNormY(attacker.teamIdx, attacker.y);
    // Must be in the central goal corridor to count as a genuine 1v1 with the keeper (not on the corner flag)
    if (Math.abs(attNormY - HALF_WIDTH) > 16.5) return false;
    for (let i = 1; i < 11; i++) {
      const d = this.players[defTeam * 11 + i];
      if (d.redCard) continue;
      const dNormX = this.toNormX(attacker.teamIdx, d.x);
      if (dNormX <= attNormX - 1.5) continue;
      const dNormY = this.toNormY(attacker.teamIdx, d.y);
      // Ignore only defenders stranded far across the pitch on the opposite sideline who cannot affect the 1v1
      const inCorridor = Math.abs(dNormY - attNormY) < 14.5;
      const tProg = clamp((dNormX - attNormX) / Math.max(1.0, PITCH_LENGTH - attNormX), 0, 1);
      const coneY = attNormY + (HALF_WIDTH - attNormY) * tProg;
      const inGoalCone = Math.abs(dNormY - coneY) < 9.5;
      if (inCorridor || inGoalCone) return false;
    }
    return true;
  }

  private stepOutfieldOffBall(p: SimPlayer): void {
    const t = p.teamIdx;
    const tactic = this.tactics[t];
    const ment = MENTALITY_MODIFIERS[tactic.mentality];
    const slots = getEffectiveSlots(tactic);
    const slot = slots[p.slotIndex];

    const weHaveBall =
      (this.ball.ownerIdx >= 0 && this.players[this.ball.ownerIdx].teamIdx === t) ||
      (this.ball.ownerIdx < 0 && this.ball.lastTouchTeam === t);

    const ballNormX = this.toNormX(t, this.ball.x);
    const ballNormY = this.toNormY(t, this.ball.y);
    const ballFracX = clamp(ballNormX / PITCH_LENGTH, 0, 1);

    // 1. Dynamic formation anchor shifted by ball phase, defensive line, line behavior & width
    const boxProtect = !weHaveBall ? clamp((52 - ballNormX) / 36, 0, 1) : 0;
    const lineBehaviorShift =
      !weHaveBall && tactic.lineBehavior === 'offside_trap' && slot.group === 'DEF'
        ? (ballNormX > 42 ? 2.8 : 0.6)
        : !weHaveBall && tactic.lineBehavior === 'drop_deep' && slot.group === 'DEF'
          ? -4.2
          : 0;
    const rawLineShift = (tactic.defensiveLine - 50) * 0.2 + ment.lineShift * 0.6 + lineBehaviorShift;
    const lineShift = clamp(rawLineShift, -11, 9) * (1 - boxProtect * 0.62);
    const phaseShift = (ballFracX - 0.5) * (weHaveBall ? 34 : 38);
    // Out of possession: defenders stay compactly tucked behind ball protecting goal box
    const defBias = !weHaveBall ? (slot.group === 'DEF' ? -12.5 : slot.group === 'MID' ? -7.8 : -3.5) : 0;
    let baseAnchorNormX =
      slot.xFrac * PITCH_LENGTH +
      phaseShift +
      lineShift +
      defBias +
      p.verticalOffset * (weHaveBall ? 0.72 : 0.30);

    const widthScale = 0.72 + (tactic.width / 100) * 0.48;
    const sideSign = slot.yFrac < 0.5 ? -1 : slot.yFrac > 0.5 ? 1 : 0;
    const rawRelY = (slot.yFrac - 0.5) * PITCH_WIDTH * widthScale;
    let roleRelY = sideSign !== 0 ? rawRelY + sideSign * p.widthOffset * (weHaveBall ? 0.75 : 0.25) : rawRelY;

    // Real in-possession structural shapes (inverted FB, rest-defense back 3, high wingers)
    if (weHaveBall && tactic.inPossessionShape === 'inverted_fb' && slot.group === 'DEF' && sideSign !== 0) {
      baseAnchorNormX += 4.5;
      roleRelY *= 0.56;
    } else if (weHaveBall && tactic.inPossessionShape === 'rest_defense_3' && slot.group === 'DEF') {
      if (sideSign < 0) {
        baseAnchorNormX += 6.0; // Left FB pushes high as attacker
      } else if (sideSign > 0) {
        baseAnchorNormX -= 2.2; // Right FB tucks in as back-3 rest defense
        roleRelY *= 0.65;
      }
    } else if (weHaveBall && tactic.inPossessionShape === 'high_wingers' && slot.group !== 'DEF' && sideSign !== 0) {
      baseAnchorNormX += 3.8;
      roleRelY += sideSign * 3.8;
    }

    // Attack focus channel bias in possession
    let focusShiftY = 0;
    if (weHaveBall && tactic.attackFocus === 'left') focusShiftY = -4.5;
    else if (weHaveBall && tactic.attackFocus === 'right') focusShiftY = 4.5;
    else if (weHaveBall && tactic.attackFocus === 'middle') roleRelY *= 0.82;

    // Disciplined 4-3-3 lines in midfield that compact tightly when protecting own penalty box
    const trapCompact = !weHaveBall && tactic.pressingTrap === 'central' ? 0.08 : 0;
    const compactFactor = !weHaveBall ? clamp(0.84 - trapCompact - boxProtect * (slot.group === 'DEF' ? 0.38 : 0.28), 0.38, 0.94) : 1.0;
    const ballPullY = (ballNormY - HALF_WIDTH) * (weHaveBall ? 0.14 : 0.24 + boxProtect * 0.24) + focusShiftY;

    let targetNormX = clamp(baseAnchorNormX + (slot.group === 'DEF' ? boxProtect * 1.6 : 0), 6, PITCH_LENGTH - 5);
    let targetNormY = clamp(HALF_WIDTH + roleRelY * compactFactor + ballPullY, 3.5, PITCH_WIDTH - 3.5);

    // 2. Staged attacking runs into box (open-football BoxMovement):
    // Holds block until ball crosses halfway (0.48), arrives at pace in final third (0.65)
    // or immediately when a cross/pass is travelling into the box.
    const ballInFlightIntoBox =
      weHaveBall && this.ball.ownerIdx < 0 && (this.ball.isCross || this.ball.isThroughBall) && ballNormX > 62;
    const boxStage = weHaveBall ? getBoxArrivalStage(ballNormX, ballInFlightIntoBox) : 0;
    if (weHaveBall && boxStage > 0 && p.boxRunBias > 0.7) {
      const boxTargetX = Math.min(PITCH_LENGTH - 8.5, targetNormX + 13.5 * boxStage * p.boxRunBias * ment.boxCommit);
      targetNormX = targetNormX + (boxTargetX - targetNormX) * boxStage;
      if (Math.abs(targetNormY - HALF_WIDTH) > 10 && p.widthOffset <= 0) {
        targetNormY += (HALF_WIDTH - targetNormY) * 0.34 * boxStage;
      }
    }

    // Keep attackers comfortably onside unless making timed run
    if (weHaveBall && slot.group === 'FWD') {
      const oppOffsideLineWorld = t === 0 ? this.offsideLineAwayX : this.offsideLineHomeX;
      const oppOffsideNormX = this.toNormX(t, oppOffsideLineWorld);
      targetNormX = Math.min(targetNormX, Math.max(ballNormX, oppOffsideNormX) - 2.4);
    }

    const anchorWorldX = this.fromNormX(t, targetNormX);
    const anchorWorldY = this.fromNormY(t, targetNormY);
    p.anchorX = anchorWorldX;
    p.anchorY = anchorWorldY;

    let finalX = anchorWorldX;
    let finalY = anchorWorldY;
    let sprint = false;

    // 3. Coordinated team pressing + open-football CounterPress & ClosingPoint
    const pressers = t === 0 ? this.pressedByTeam0 : this.pressedByTeam1;
    const isPrimaryPresser = !weHaveBall && pressers[0] === p.index;
    const isSecondaryPresser = !weHaveBall && pressers[1] === p.index;
    const isDesignatedPresser = isPrimaryPresser || isSecondaryPresser;
    const effPress = clamp(tactic.pressing + ment.press, 8, 100);
    const pressFrac = effPress / 100;
    const ballWideDist = Math.abs(ballNormY - HALF_WIDTH);
    const trapMult =
      tactic.pressingTrap === 'wide'
        ? (ballWideDist > 15 ? 1.32 : 0.88)
        : tactic.pressingTrap === 'central'
          ? (ballWideDist <= 15 ? 1.28 : 0.85)
          : 1.0;
    const triggerRadius = (10 + pressFrac * 28) * p.pressMult * trapMult;
    const oppIdxForPress: 0 | 1 = t === 0 ? 1 : 0;
    const owner = this.ball.ownerIdx >= 0 ? this.players[this.ball.ownerIdx] : null;
    const counterPressNow =
      !weHaveBall &&
      owner !== null &&
      owner.teamIdx === oppIdxForPress &&
      shouldCounterPress(
        p,
        owner.x,
        owner.y,
        this.tick,
        this.lastTurnoverTick,
        this.lastTurnoverLoserTeam,
        this.lastTurnoverLoserIdx,
        pressFrac
      );

    // Loose-ball recovery guard: if the ball is unowned and slow/stationary, the nearest player
    // on either team (even the team that last touched it) MUST sprint straight to claim it!
    const ballSpeedNow = Math.hypot(this.ball.vx, this.ball.vy);
    const mustClaimLooseBall =
      this.ball.ownerIdx < 0 &&
      !this.ball.isShot &&
      this.ball.pendingGoalTeam < 0 &&
      (pressers[0] === p.index || this.ball.passTargetIdx === p.index) &&
      (ballSpeedNow < 5.0 || this.ball.passTargetIdx === p.index);

    if (mustClaimLooseBall) {
      finalX = this.ball.x;
      finalY = this.ball.y;
      sprint = Math.hypot(this.ball.x - p.x, this.ball.y - p.y) > 2.4;
    } else if (counterPressNow && owner) {
      // Immediate counter-press surge: cut off carrier's goal-side angle as a unit
      computeClosingPoint(
        owner.x,
        owner.y,
        owner.vx,
        owner.vy,
        this.fromNormX(t, 0),
        this.players,
        oppIdxForPress * 11,
        owner.index,
        0.75,
        this.ofVecOut
      );
      finalX = this.ofVecOut.x;
      finalY = this.ofVecOut.y;
      sprint = Math.hypot(owner.x - p.x, owner.y - p.y) > 2.2;
    } else if (isPrimaryPresser) {
      const distToBall = Math.hypot(this.ball.x - p.x, this.ball.y - p.y);
      if (distToBall < triggerRadius || (ballNormX < 38 && distToBall < 24)) {
        if (owner && owner.teamIdx === oppIdxForPress) {
          computeClosingPoint(
            owner.x,
            owner.y,
            owner.vx,
            owner.vy,
            this.fromNormX(t, 0),
            this.players,
            oppIdxForPress * 11,
            owner.index,
            ballNormX < 24 ? 0.5 : 0.9,
            this.ofVecOut
          );
          finalX = this.ofVecOut.x;
          finalY = this.ofVecOut.y;
        } else {
          finalX = this.ball.x;
          finalY = this.ball.y;
        }
        sprint = distToBall > 2.2 && (effPress > 36 || ballNormX < 26);
      }
    } else if (isSecondaryPresser) {
      const distToBall = Math.hypot(this.ball.x - p.x, this.ball.y - p.y);
      if (distToBall < triggerRadius * 0.92 || (ballNormX < 34 && distToBall < 20)) {
        // Stand slightly deeper on the goal-side + box-mate shield bearing to double-team cleanly
        if (owner && owner.teamIdx === oppIdxForPress) {
          computeClosingPoint(
            owner.x,
            owner.y,
            owner.vx,
            owner.vy,
            this.fromNormX(t, 0),
            this.players,
            oppIdxForPress * 11,
            owner.index,
            ballNormX < 24 ? 1.5 : 2.4,
            this.ofVecOut
          );
          finalX = this.ofVecOut.x;
          finalY = this.ofVecOut.y;
        } else {
          const ownGoalX = this.fromNormX(t, 0);
          const toGoalX = ownGoalX - this.ball.x;
          const toGoalY = HALF_WIDTH - this.ball.y;
          const gLen = Math.hypot(toGoalX, toGoalY) || 1;
          finalX = clamp(this.ball.x + (toGoalX / gLen) * 2.0, 2, PITCH_LENGTH - 2);
          finalY = clamp(this.ball.y + (toGoalY / gLen) * 2.0, 2, PITCH_WIDTH - 2);
        }
        sprint = distToBall > 3.2 && (effPress > 44 || ballNormX < 24);
      }
    } else if (!weHaveBall && (effPress > 28 || tactic.manMarking !== false)) {
      // Mild block compression toward ball zone (preserves crisp 4-3-3 lines)
      const squeeze = clamp((pressFrac - 0.25) * 0.22, 0, 0.18);
      finalX += (this.ball.x - finalX) * squeeze * (slot.group === 'DEF' ? 0.45 : 0.72);
      finalY += (this.ball.y - finalY) * squeeze;

      // High-block step up when opponent builds in their own half
      if (effPress > 52 && ballNormX > 48) {
        const stepUp = (effPress - 50) * 0.12;
        finalX = this.fromNormX(t, clamp(this.toNormX(t, finalX) + stepUp, 6, PITCH_LENGTH - 8));
      }

      // Close the central highway between CBs when defending our own final third / box
      if (slot.group === 'DEF' && ballNormX < 44) {
        const fny = this.toNormY(t, finalY);
        const compactY = HALF_WIDTH + (fny - HALF_WIDTH) * 0.68;
        finalY = this.fromNormY(t, compactY);
      }

      // Unique 1-to-1 man-marking assignment (guaranteed zero double-marking!)
      const markIdx = this.manMarkTarget[p.index];
      if (markIdx >= 0) {
        const o = this.players[markIdx];
        const ownGoalX = this.fromNormX(t, 0);
        const toGoalX = ownGoalX - o.x;
        const toGoalY = HALF_WIDTH - o.y;
        const gLen = Math.hypot(toGoalX, toGoalY) || 1;
        const dBallToOpp = Math.hypot(o.x - this.ball.x, o.y - this.ball.y);
        const tightManMark =
          tactic.manMarking !== false &&
          (slot.group === 'DEF' ? this.toNormX(t, o.x) < 48 : (ballNormX < 54 || dBallToOpp < 18));
        if (tightManMark) {
          // Stay visibly goal-side of assigned opponent while keeping the 4-3-3 defensive line rock solid
          const goalSideX = o.x + (toGoalX / gLen) * 1.45;
          const goalSideY = o.y + (toGoalY / gLen) * 1.45;
          const blend = slot.group === 'DEF' ? 0.58 : (ballNormX < 42 || dBallToOpp < 16 ? 0.64 : 0.46);
          finalX = finalX + (goalSideX - finalX) * blend;
          finalY = finalY + (goalSideY - finalY) * blend;
          // Never let a defender step past their assigned forward into empty space behind them
          if (slot.group === 'DEF') {
            const oNormX = this.toNormX(t, o.x);
            const fNormX = this.toNormX(t, finalX);
            if (fNormX > oNormX - 0.8) {
              finalX = this.fromNormX(t, Math.max(4, oNormX - 1.2));
            }
          }
          sprint = Math.hypot(finalX - p.x, finalY - p.y) > 4.5;
        } else {
          const shade = clamp(0.28 + pressFrac * 0.24, 0.28, 0.48);
          const shadeX = o.x + (this.ball.x - o.x) * 0.22;
          const shadeY = o.y + (this.ball.y - o.y) * 0.22;
          finalX = finalX + (shadeX - finalX) * shade;
          finalY = finalY + (shadeY - finalY) * shade;
          sprint = Math.hypot(finalX - p.x, finalY - p.y) > 7.5 && effPress > 60;
        }
      }
    }

    // 4. Chase loose ball if we're the intended pass target or very close
    let chasingLooseBall = false;
    if (this.ball.ownerIdx < 0) {
      const distToBall = Math.hypot(this.ball.x - p.x, this.ball.y - p.y);
      if (this.ball.passTargetIdx === p.index || (distToBall < 11 && isDesignatedPresser) || distToBall < 6.5) {
        finalX = this.ball.x + this.ball.vx * 0.25;
        finalY = this.ball.y + this.ball.vy * 0.25;
        sprint = true;
        chasingLooseBall = true;
      }
    }

    // 4b. GameplayFootball cover-shadow anti-magnet support positioning (in possession only)
    // Places anti-magnets 2m behind nearest 3 opponents along carrier -> opponent rays so teammates
    // drift into open passing lanes while staying tethered to their formation anchor.
    if (weHaveBall && !chasingLooseBall) {
      const oppIdx: 0 | 1 = t === 0 ? 1 : 0;
      const isMakingRun = ballNormX > 66 && p.boxRunBias > 0.7;
      const roleLaneWeight = slot.group === 'DEF' ? 2.2 : slot.group === 'MID' ? 1.6 : 1.05;
      const maxShift = slot.group === 'DEF' ? 2.6 : slot.group === 'MID' ? 3.8 : 3.2;
      computeForceFieldSupport(
        this.mentalImage.delayed,
        this.aiScratch,
        p.index,
        p.x,
        p.y,
        anchorWorldX,
        anchorWorldY,
        this.ball.ownerIdx,
        t * 11,
        oppIdx * 11,
        this.ball.passTargetIdx === p.index,
        isMakingRun,
        roleLaneWeight,
        maxShift,
        this.aiVecOut
      );
      // Scale support drift slightly by Off the Ball attribute so smarter movers find pockets faster
      const otbScale = 0.72 + (p.attrs.offTheBall / 100) * 0.45;
      finalX += this.aiVecOut.x * otbScale;
      finalY += this.aiVecOut.y * otbScale;

      // 4c. open-football MarkerEvasion: attackers check, show blind-side, and spin off markers
      if ((slot.group === 'FWD' || (slot.group === 'MID' && ballNormX > 52)) && this.ball.passTargetIdx !== p.index) {
        computeMarkerEvasionOffset(
          p,
          this.players,
          oppIdx * 11,
          this.ball.x,
          this.ball.y,
          this.tick * SIM_DT,
          this.ofVecOut
        );
        finalX += this.ofVecOut.x;
        finalY += this.ofVecOut.y;
      }
    }

    // 5. Mild tactical spacing so teammates stay readable without rubber-band rebounding
    let sepX = 0;
    let sepY = 0;
    const startIdx = t * 11 + 1;
    for (let j = 0; j < 10; j++) {
      const otherIdx = startIdx + j;
      if (otherIdx === p.index) continue;
      const o = this.players[otherIdx];
      if (o.redCard) continue;
      const dx = p.x - o.x;
      const dy = p.y - o.y;
      const dSq = dx * dx + dy * dy;
      if (dSq > 0.01 && dSq < 4.4) {
        const d = Math.sqrt(dSq);
        const push = (2.1 - d) * 0.28;
        sepX += (dx / d) * push;
        sepY += (dy / d) * push;
      }
    }

    p.targetX = clamp(finalX + sepX, 1, PITCH_LENGTH - 1);
    p.targetY = clamp(finalY + sepY, 1, PITCH_WIDTH - 1);
    this.movePlayerToward(p, p.targetX, p.targetY, sprint);
  }

  private movePlayerToward(p: SimPlayer, tx: number, ty: number, sprint: boolean): void {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const dist = Math.hypot(dx, dy);

    // Fatigue multiplier curves visibly below 60% stamina
    const stamFrac = p.stamina / 100;
    const fatigueSpeed = stamFrac >= 0.6 ? 1.0 : 0.72 + (stamFrac / 0.6) * 0.28;
    const maxSpeed = (ENGINE_TUNING.baseRunSpeed + (p.attrs.pace / 100) * ENGINE_TUNING.paceSpeedSpan) * fatigueSpeed;
    const isCarrying = p.index === this.ball.ownerIdx;
    const speedLimit = (sprint ? maxSpeed : maxSpeed * 0.87) * (isCarrying ? ENGINE_TUNING.carrySpeedFactor : 1);

    if (dist < 0.25) {
      p.vx *= 0.5;
      p.vy *= 0.5;
      if (p.actionTimer <= 0 && !p.isGK) p.action = isCarrying ? 'carry' : 'idle';
      // When holding tactical position, smoothly turn body toward the ball
      const bAngle = Math.atan2(this.ball.y - p.y, this.ball.x - p.x);
      let dAng = ((bAngle - p.facing + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (dAng < -Math.PI) dAng += Math.PI * 2;
      const maxHoldTurn = 4.5 * SIM_DT;
      p.facing += clamp(dAng, -maxHoldTurn, maxHoldTurn);
      return;
    }

    const desiredVx = (dx / dist) * Math.min(speedLimit, dist * 4.2);
    const desiredVy = (dy / dist) * Math.min(speedLimit, dist * 4.2);
    const accel = (5.2 + (p.attrs.acceleration / 100) * 4.6) * fatigueSpeed * SIM_DT;

    const dvx = desiredVx - p.vx;
    const dvy = desiredVy - p.vy;
    const dvMag = Math.hypot(dvx, dvy);
    if (dvMag > accel) {
      p.vx += (dvx / dvMag) * accel;
      p.vy += (dvy / dvMag) * accel;
    } else {
      p.vx = desiredVx;
      p.vy = desiredVy;
    }

    const stepX = p.vx * SIM_DT;
    const stepY = p.vy * SIM_DT;
    p.x = clamp(p.x + stepX, 0.5, PITCH_LENGTH - 0.5);
    p.y = clamp(p.y + stepY, 0.5, PITCH_WIDTH - 0.5);

    const moved = Math.hypot(stepX, stepY);
    this.stats[p.teamIdx].distanceMeters += moved;

    if (moved > 0.04) {
      const targetFacing = Math.atan2(p.vy, p.vx);
      let dAng = ((targetFacing - p.facing + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (dAng < -Math.PI) dAng += Math.PI * 2;
      const maxTurn = (sprint ? 9.2 : 7.6) * SIM_DT;
      p.facing += clamp(dAng, -maxTurn, maxTurn);
      if (p.actionTimer <= 0 && !p.isGK) {
        p.action = isCarrying ? 'carry' : sprint ? 'sprint' : 'run';
      }
    }

    // Stamina drain in percentage points per tick (balanced teams end ~70-78%, high press ~54-62%)
    const tactic = this.tactics[p.teamIdx];
    const stamResist = 0.72 + (100 - p.attrs.stamina) * 0.0056;
    const pressFactor = 0.50 + (tactic.pressing / 100) * 1.15;
    const tempoFactor = 0.78 + (tactic.tempo / 100) * 0.48;
    const speedMps = moved / SIM_DT;
    const drainPerSec =
      (ENGINE_TUNING.baseDrainPerSec +
        (sprint ? ENGINE_TUNING.sprintDrainBonus * p.pressMult : 0) +
        speedMps * ENGINE_TUNING.pressDrainMult) *
      stamResist *
      pressFactor *
      tempoFactor;
    p.stamina = Math.max(20, p.stamina - drainPerSec * SIM_DT);
  }

  private stepBallCarrier(p: SimPlayer): void {
    const t = p.teamIdx;
    const nx = this.toNormX(t, p.x);
    const ny = this.toNormY(t, p.y);

    // Goalkeeper holding the ball distributes quickly
    if (p.isGK) {
      p.decisionTimer -= SIM_DT;
      if (p.decisionTimer <= 0) {
        this.executeGKDistribution(p, false);
      }
      return;
    }

    // Complete any in-progress physical turn to face goal (shoot) or look at teammate (pass/cross)
    if (p.pendingKind !== 'none') {
      this.stepPendingTurn(p);
      return;
    }

    // Build full real-time spatial awareness snapshot (zone, space, defenders, goal, GK, nearest teammates)
    const oppIdx: 0 | 1 = t === 0 ? 1 : 0;
    const pressure = this.computePressure(p);
    const defendersInCone = this.countDefendersInShotCone(t, nx, ny);
    const sit = assessCarrierSituation(
      p,
      this.players,
      this.teamAttacksRight(t),
      defendersInCone,
      pressure,
      this.carrierSit
    );
    const isOneOnOne = this.isThroughOnGoal(p);

    // Sub-second urgent reaction when truly closed down, double-teamed, rushing keeper, or facing a clean shot
    const hasImmediateShot =
      (sit.zone === 'opp_box' &&
        sit.defendersInShotCone === 0 &&
        sit.goalDist < 12.6 &&
        sit.goalAngle > 0.42 &&
        Math.abs(ny - HALF_WIDTH) < 11.0) ||
      (isOneOnOne && (sit.goalDist < 19.5 || sit.gkRushingOut)) ||
      (sit.gkRushingOut && sit.gkDistFromGoal > 7.8 && sit.goalDist < 22.0 && sit.defendersInShotCone === 0) ||
      (sit.goalDist < 9.5 && sit.goalAngle > 0.40 && sit.defendersInShotCone === 0);
    if (isOneOnOne && p.decisionTimer > 0.22) {
      p.decisionTimer = 0.22;
    } else if (hasImmediateShot && p.decisionTimer > 0.28) {
      p.decisionTimer = 0.28;
    } else if ((sit.nearestDefDist < 2.6 || sit.isDoubleTeamed) && p.decisionTimer > 0.34) {
      p.decisionTimer = 0.34;
    } else if (sit.zone === 'own_box' && sit.nearestDefDist < 4.0 && p.decisionTimer > 0.26) {
      p.decisionTimer = 0.26;
    }

    // GameplayFootball force-field dribble blended with CarrierBrain widest-space escape ray
    // so carriers actively turn into open space beside or ahead instead of running into defenders.
    const offenseFactor = clamp(0.68 + (p.dribbleBias - 0.8) * 0.4, 0.58, 1.08);
    computeForceFieldDribble(
      this.mentalImage.delayed,
      this.aiScratch,
      p.x,
      p.y,
      oppIdx * 11,
      this.teamAttacksRight(t),
      offenseFactor,
      this.aiVecOut
    );

    const eDx = sit.escapeWorldX - p.x;
    const eDy = sit.escapeWorldY - p.y;
    const eLen = Math.max(0.5, Math.hypot(eDx, eDy));
    const escWeight = sit.frontSpace < 5.5 || sit.nearestDefDist < 5.8 ? 0.68 : 0.38;
    let vxDir = this.aiVecOut.x * (1 - escWeight) + (eDx / eLen) * escWeight;
    let vyDir = this.aiVecOut.y * (1 - escWeight) + (eDy / eLen) * escWeight;

    // Cut-in drive: wide attackers in the final third actively angle inside toward the top of the box to shoot!
    if (
      nx > 62 &&
      nx < 88 &&
      (sit.isWideLeft || sit.isWideRight) &&
      sit.nearestDefDist > 2.8 &&
      (p.dribbleBias > 0.9 || p.shootBias > 0.75)
    ) {
      const cutTargetX = this.fromNormX(t, Math.min(86, nx + 11));
      const cutTargetY = this.fromNormY(t, HALF_WIDTH + (sit.isWideLeft ? -8.5 : 8.5));
      const cdx = cutTargetX - p.x;
      const cdy = cutTargetY - p.y;
      const cLen = Math.max(0.5, Math.hypot(cdx, cdy));
      const cutW = sit.frontSpace > 4.5 ? 0.56 : 0.34;
      vxDir = vxDir * (1 - cutW) + (cdx / cLen) * cutW;
      vyDir = vyDir * (1 - cutW) + (cdy / cLen) * cutW;
    }

    const attackDir = this.teamAttacksRight(t) ? 1 : -1;
    if (isOneOnOne) {
      // Clean 1v1: drive straight at goal at full sprint — never drift wide or turn back!
      const gX = this.fromNormX(t, 102);
      const gY = this.fromNormY(t, HALF_WIDTH);
      vxDir = gX - p.x;
      vyDir = gY - p.y;
    } else if (nx >= 83) {
      // Remove excessive forward charge into goalkeeper; keep drifting/shielding smoothly
      const fwdDot = vxDir * attackDir;
      if (fwdDot > 0.15) {
        vxDir -= attackDir * (fwdDot - 0.15);
      }
    }
    const nLen = Math.hypot(vxDir, vyDir);
    if (nLen > 1e-4) {
      vxDir /= nLen;
      vyDir /= nLen;
    } else {
      vxDir = 0;
      vyDir = sit.leftSpace > sit.rightSpace ? -1 : 1;
    }

    const carryLen = nx < 83 || isOneOnOne ? 5.6 : 2.8;
    const carryX = clamp(p.x + vxDir * carryLen, 1.5, PITCH_LENGTH - 1.5);
    const carryY = clamp(p.y + vyDir * carryLen, 1.5, PITCH_WIDTH - 1.5);
    p.action = 'carry';
    const openSpaceSprint =
      isOneOnOne ||
      (nx > 58 && (sit.isWideLeft || sit.isWideRight) && nx < 90) ||
      (sit.frontSpace > 4.2 && sit.nearestDefDist > 3.0 && nx < 85);
    this.movePlayerToward(p, carryX, carryY, openSpaceSprint);

    p.decisionTimer -= SIM_DT;
    if (p.decisionTimer > 0) return;

    // Reset decision timer strictly under 1.0 second based on live situation & composure/decisions
    const ment = MENTALITY_MODIFIERS[this.tactics[t].mentality];
    const effTempo = clamp(this.tactics[t].tempo + ment.tempoShift, 0, 100);
    p.decisionTimer = computeSubSecondDecisionDelay(
      sit,
      p.attrs.decisions,
      p.attrs.composure,
      effTempo,
      isOneOnOne,
      this.rng.next()
    );

    this.chooseAndExecuteBallAction(p, sit);
  }

  /**
   * Core sub-second CarrierBrain Utility AI for ball-carrier decision making.
   * Reads full pitch situation snapshot (zone, left/right/front/back space,
   * nearest defenders, opponent goal, opponent keeper, and nearest teammates).
   */
  private chooseAndExecuteBallAction(p: SimPlayer, sit: CarrierSituation): void {
    const t = p.teamIdx;
    const nx = sit.normX;
    const ny = sit.normY;
    const oppIdx: 0 | 1 = t === 0 ? 1 : 0;
    const tactic = this.tactics[t];
    const ment = MENTALITY_MODIFIERS[tactic.mentality];
    const dirFrac = tactic.passingDirectness / 100; // 0 short, 1 direct

    const shotDist = sit.goalDist;
    const shotAngle = sit.goalAngle;
    const pressure = sit.pressure;
    const defendersInCone = sit.defendersInShotCone;
    const isOneOnOne = this.isThroughOnGoal(p);

    // 1. Short/Safe Pass candidate
    const shortTarget = this.findBestPassTarget(p, 4.5, 24, false, false);
    // 2. Through Ball candidate
    const throughTarget = this.findBestPassTarget(p, 10, 44, true, false);
    // 3. Long/Switch Ball candidate
    const longTarget = this.findBestPassTarget(p, 26, 62, false, true);
    // 4. Cross / Cutback candidate (keep wide attacks mixing cut-ins, cutbacks, and crosses)
    const canCross = nx > 85 && (sit.isWideLeft || sit.isWideRight);
    const crossTarget = canCross ? this.findCrossTarget(p) : null;

    // Nearest teammate quick-release check (for instant wall pass / pressure escape)
    let hasOpenCloseMate = false;
    let closeMateIdx = -1;
    for (let i = 0; i < sit.teammateCount; i++) {
      const tm = sit.teammates[i];
      if (tm.idx >= 0 && tm.dist <= 16 && tm.laneClear > 0.56 && tm.spaceAround > 4.2) {
        hasOpenCloseMate = true;
        closeMateIdx = tm.idx;
        break;
      }
    }

    // 0: shortPass, 1: throughBall, 2: longBall, 3: cross, 4: dribble, 5: shoot, 6: clear
    const w = this.actionWeights;
    w[0] = 0; w[1] = 0; w[2] = 0; w[3] = 0; w[4] = 0; w[5] = 0; w[6] = 0;

    // Build realistic per-cycle action weights calibrated for <1s thinking cadence:
    // Because the player thinks ~3-4x per second (instead of once every 2.5s),
    // carrying/holding the ball into space is naturally favored until a defender closes,
    // a teammate opens a high-value lane, or a clean shot appears.
    const isOverloaded = sit.defendersWithin14m >= 3 || sit.isDoubleTeamed;
    const visionFrac = p.attrs.vision / 100;
    const decisionFrac = p.attrs.decisions / 100;
    const composureFrac = p.attrs.composure / 100;
    const sideSpace = Math.max(sit.leftSpace, sit.rightSpace);
    const openSpaceAhead = sit.frontSpace > 6.5 && sit.nearestDefDist > 4.2 && nx < 83 && !isOneOnOne;
    const blockedAhead = sit.frontSpace < 3.8 || (sit.closingFromFront && sit.nearestDefDist < 4.0);
    const underClosePress =
      sit.nearestDefDist < 2.6 ||
      (sit.closingFromFront && sit.nearestDefDist < 3.5) ||
      sit.isDoubleTeamed;

    if (shortTarget.idx >= 0) {
      w[0] = shortTarget.score * (0.46 - dirFrac * 0.16) * (0.95 + p.attrs.passing * 0.004);
      // Release quickly when truly pressed, double-teamed, or blocked ahead with an open nearby mate
      if (underClosePress) {
        w[0] *= 1.48;
      } else if (blockedAhead && hasOpenCloseMate) {
        w[0] *= 1.25;
      } else if (openSpaceAhead) {
        w[0] *= 0.42;
      }
      if (isOverloaded && pressure > 0.55) w[0] *= 1.15;
    } else if (hasOpenCloseMate && closeMateIdx >= 0 && underClosePress) {
      shortTarget.idx = closeMateIdx;
      shortTarget.score = 0.9;
      w[0] = 1.65;
    }

    if (throughTarget.idx >= 0) {
      const thMate = this.players[throughTarget.idx];
      const thGain = this.toNormX(t, thMate.x) - nx;
      const thNx = this.toNormX(t, thMate.x);
      w[1] = throughTarget.score * (0.20 + dirFrac * 0.16) * p.throughBallBias * ment.risk * (0.82 + visionFrac * 0.50);
      if (thNx > 64 && thGain > 8 && thGain < 26) w[1] *= 1.42; // Split lines to free onside runners in behind without spamming
      if (openSpaceAhead && thNx < 72) w[1] *= 0.45;
      if (nx > 48 && nx < 84) w[1] *= 1.0 + visionFrac * 0.18;
      if (underClosePress) w[1] *= 1.12;
    }
    if (longTarget.idx >= 0) {
      w[2] = longTarget.score * (0.04 + dirFrac * 0.22) * p.longBallBias * (0.72 + p.attrs.passing * 0.005);
      const switchDistY = Math.abs(this.players[longTarget.idx].y - p.y);
      if (isOverloaded && switchDistY > 20) {
        w[2] *= 1.55 + visionFrac * 0.45;
      }
      if ((sit.isWideLeft || sit.isWideRight) && sideSpace < 6.0 && switchDistY > 26) {
        w[2] *= 1.25;
      }
    }
    if (crossTarget && crossTarget.idx >= 0 && crossTarget.boxAttackers >= 1) {
      const nearByline = sit.normX > 90;
      w[3] = nearByline
        ? (0.48 + crossTarget.boxAttackers * 0.18) * (0.80 + p.crossBias * 0.22) * (0.75 + p.attrs.crossing * 0.004)
        : (0.14 + crossTarget.boxAttackers * 0.08) * p.crossBias * (0.75 + p.attrs.crossing * 0.004);
    }

    // Dribble / Carry utility driven directly by real frontSpace + left/right escape room:
    // Because the player thinks every <1s (~0.5-0.85s), carry naturally wins while advancing
    // through open grass until a defender actually engages or a high-value lane/shot opens.
    const roomFactor = clamp((sit.frontSpace * 0.9 + sideSpace * 0.32) / 10, 0, 2.0);
    w[4] =
      (2.15 + roomFactor + (openSpaceAhead ? 1.4 : 0)) *
      (0.88 + p.dribbleBias * 0.18) *
      (0.88 + p.attrs.dribbling * 0.003) *
      (shotDist < 18.0 ? 0.28 : shotDist < 24.0 ? 0.56 : 1.0);
    if (underClosePress) {
      w[4] *= 0.68; // Holds body shielding long enough for authentic tackles & fouls
    } else if (blockedAhead && sideSpace < 4.2) {
      w[4] *= 0.58;
    }
    if (canCross && crossTarget && crossTarget.boxAttackers >= 1 && nx > 90) {
      w[4] *= 0.48; // Mix delivering the cross with cut-ins rather than dribbling out over the byline
    }

    // Discourage unpressured backward short passes when there is open grass ahead to carry into
    if (shortTarget.idx >= 0) {
      const shortGain = this.toNormX(t, this.players[shortTarget.idx].x) - nx;
      if (shortGain < -2 && openSpaceAhead) {
        w[0] *= 0.24;
      } else if (shortGain < -3 && !underClosePress) {
        w[0] *= 0.48;
      }
    }

    // Own-box safety valve: when double-teamed or trapped deep in own penalty box, clear danger immediately!
    if (sit.zone === 'own_box' && (sit.isDoubleTeamed || sit.nearestDefDist < 2.8)) {
      const s = this.stats[t];
      s.touchCount += 1;
      s.touchXSum += nx;
      s.touchYSum += ny;
      this.executeClearance(p);
      return;
    }

    // Determine ideal shot corner: aim AWAY from any defender beside the shooter, otherwise away from keeper
    const defIsBeside =
      sit.nearestDefDist < 5.5 &&
      Math.abs(sit.nearestDefNormX - nx) < 4.0 &&
      Math.abs(sit.nearestDefNormY - ny) > 0.35;
    const aimNormSign: 1 | -1 = defIsBeside
      ? (sit.nearestDefNormY > ny ? -1 : 1)
      : sit.gkOpenSideSign;
    const aimWorldSign: 1 | -1 = this.teamAttacksRight(t) ? aimNormSign : (aimNormSign === 1 ? -1 : 1);

    // HARD 1v1 RULE: Through on goal with keeper — NEVER pass back or lay it sideways!
    if (isOneOnOne) {
      const s = this.stats[t];
      s.touchCount += 1;
      s.touchXSum += nx;
      s.touchYSum += ny;
      if (p.isStrikerProbe) {
        s.strikerTouchXSum += nx;
        s.strikerTouchCount += 1;
      }
      if (p.isWideProbe) {
        s.wideTouchYDistSum += Math.abs(ny - HALF_WIDTH);
        s.wideTouchCount += 1;
      }
      if (shotDist < 16.5 && shotAngle > 0.25 && defendersInCone === 0) {
        this.queueOrExecuteShot(p, 'one_on_one', aimWorldSign);
      } else {
        const gX = this.fromNormX(t, 102);
        const gY = this.fromNormY(t, HALF_WIDTH);
        const ang = Math.atan2(gY - p.y, gX - p.x);
        const burst = 6.2 + (p.attrs.pace / 100) * 2.0;
        p.facing = ang;
        p.vx = Math.cos(ang) * burst;
        p.vy = Math.sin(ang) * burst;
        p.decisionTimer = 0.2;
      }
      return;
    }

    // STRICT BOX INSTINCT — NO TIKI-TAKA IN THE BOX!
    // 1. Open shot (0 defenders blocking cone) -> Turn & SHOOT immediately!
    // 2. Only 1 defender around/blocking -> DRIBBLE past that single defender toward goal and shoot (NO passing!).
    // 3. 2+ defenders around/blocking -> Pass to an unblocked teammate in shooting range.
    if (sit.zone === 'opp_box') {
      let defsAroundInBox = 0;
      const oppStart = oppIdx * 11;
      for (let oi = 1; oi < 11; oi++) {
        const o = this.players[oppStart + oi];
        if (o.redCard) continue;
        if (Math.hypot(o.x - p.x, o.y - p.y) < 4.6) defsAroundInBox += 1;
      }
      const s = this.stats[t];
      if (defendersInCone === 0 && shotAngle > 0.24 && Math.abs(ny - HALF_WIDTH) < 12.8) {
        // First instinct: TURN around & SHOOT!
        s.touchCount += 1; s.touchXSum += nx; s.touchYSum += ny;
        if (p.isStrikerProbe) { s.strikerTouchXSum += nx; s.strikerTouchCount += 1; }
        if (p.isWideProbe) { s.wideTouchYDistSum += Math.abs(ny - HALF_WIDTH); s.wideTouchCount += 1; }
        this.queueOrExecuteShot(p, 'open_play', aimWorldSign);
        return;
      }
      if (defsAroundInBox <= 1) {
        // Only ONE defender in the box: take him on and shoot — NO tiki-taka back-passing!
        s.touchCount += 1; s.touchXSum += nx; s.touchYSum += ny;
        if (p.isStrikerProbe) { s.strikerTouchXSum += nx; s.strikerTouchCount += 1; }
        if (p.isWideProbe) { s.wideTouchYDistSum += Math.abs(ny - HALF_WIDTH); s.wideTouchCount += 1; }
        if (shotAngle > 0.28 && this.rng.chance(0.45)) {
          this.queueOrExecuteShot(p, 'open_play', aimWorldSign);
        } else {
          // Explode past the single defender toward the open side of goal!
          const gX = this.fromNormX(t, 102);
          const gY = this.fromNormY(t, HALF_WIDTH + aimNormSign * 4.2);
          const ang = Math.atan2(gY - p.y, gX - p.x);
          const burst = 6.0 + (p.attrs.pace / 100) * 1.9;
          p.facing = ang;
          p.vx = Math.cos(ang) * burst;
          p.vy = Math.sin(ang) * burst;
          if (defsAroundInBox === 1) {
            s.dribblesAttempted += 1;
            if (sit.nearestDefDist > 2.2) s.dribblesWon += 1;
          }
          p.action = 'carry';
          p.decisionTimer = 0.28;
        }
        return;
      }
      // 2+ defenders crowding the carrier in the box -> square to an open box shooter (never backward out of the box!)
      w[2] = 0;
      w[3] = 0;
      if (shortTarget.idx >= 0) {
        const sm = this.players[shortTarget.idx];
        const smx = this.toNormX(t, sm.x);
        const smy = this.toNormY(t, sm.y);
        if (smx < nx - 4.0 && (Math.abs(smy - HALF_WIDTH) > 16.0 || smx < 84.0)) {
          w[0] = 0;
        } else if (smx >= 84.0 && Math.abs(smy - HALF_WIDTH) < 16.0) {
          // Clear unblocked teammate inside box while double-teamed -> turn & square pass immediately!
          const s = this.stats[t];
          s.touchCount += 1; s.touchXSum += nx; s.touchYSum += ny;
          if (p.isStrikerProbe) { s.strikerTouchXSum += nx; s.strikerTouchCount += 1; }
          if (p.isWideProbe) { s.wideTouchYDistSum += Math.abs(ny - HALF_WIDTH); s.wideTouchCount += 1; }
          this.queueOrExecutePass(p, sm, false, false);
          return;
        }
      }
    }

    // GK rushing far out -> turn & shoot!
    const gkOffLineShot = sit.gkRushingOut && sit.gkDistFromGoal > 7.8 && shotDist < 22.0 && shotAngle > 0.22 && defendersInCone === 0;
    const mustShoot = (shotDist < 10.2 && shotAngle > 0.36 && defendersInCone === 0) || gkOffLineShot;
    if (mustShoot) {
      const s = this.stats[t];
      s.touchCount += 1;
      s.touchXSum += nx;
      s.touchYSum += ny;
      if (p.isStrikerProbe) {
        s.strikerTouchXSum += nx;
        s.strikerTouchCount += 1;
      }
      if (p.isWideProbe) {
        s.wideTouchYDistSum += Math.abs(ny - HALF_WIDTH);
        s.wideTouchCount += 1;
      }
      this.queueOrExecuteShot(p, 'open_play', aimWorldSign);
      return;
    }

    // Outside the box (long-shot range): check if there is an OPEN teammate in front of goal with a clean passing lane!
    // If so, do NOT take a long shot — slip the ball to that teammate so they can shoot!
    if (shotDist >= 17.5 && shotDist <= 28.0 && shotAngle > 0.22) {
      let bestGoalMateIdx = -1;
      let bestGoalMateScore = -1;
      const myRawXG = computeRawXG(shotDist, shotAngle, defendersInCone, pressure, 'open_play');
      const ownStart = t * 11;
      for (let i = 1; i < 11; i++) {
        const tm = this.players[ownStart + i];
        if (tm.index === p.index || tm.redCard) continue;
        const tnx = this.toNormX(t, tm.x);
        const tny = this.toNormY(t, tm.y);
        // Must be clearly in front of goal inside shooting range (not wide on the wing or behind us)
        if (tnx < 88 || Math.abs(tny - HALF_WIDTH) > 12.5) continue;
        const distToMate = Math.hypot(tm.x - p.x, tm.y - p.y);
        if (distToMate < 5.0 || distToMate > 30.0) continue;
        // Skip blatantly offside teammates
        const oppLineWorld = t === 0 ? this.offsideLineAwayX : this.offsideLineHomeX;
        const oppLineNorm = this.toNormX(t, oppLineWorld);
        if (tnx > HALF_LENGTH && tnx > oppLineNorm + 0.5 && tnx > nx + 0.5) continue;
        // Must be genuinely open in space
        const tmSpace = this.computeMinOpponentDist(tm.x, tm.y, oppIdx);
        if (tmSpace < 3.2) continue;
        // Check clean, uninterceptable passing lane
        if (this.isPassLaneBlocked(p, tm, oppIdx, false)) continue;
        const tmGeom = computeShotGeometry(tnx, tny);
        if (tmGeom.dist >= shotDist - 2.5) continue;
        const tmDef = this.countDefendersInShotCone(t, tnx, tny);
        if (tmDef > 0) continue;
        const tmXG = computeRawXG(tmGeom.dist, tmGeom.angle, tmDef, 0.18, 'open_play');
        if (tmXG <= myRawXG * 1.45) continue;
        const score = tmXG + tmSpace * 0.04;
        if (score > bestGoalMateScore) {
          bestGoalMateScore = score;
          bestGoalMateIdx = tm.index;
        }
      }
      if (bestGoalMateIdx >= 0) {
        const s = this.stats[t];
        s.touchCount += 1;
        s.touchXSum += nx;
        s.touchYSum += ny;
        if (p.isStrikerProbe) {
          s.strikerTouchXSum += nx;
          s.strikerTouchCount += 1;
        }
        if (p.isWideProbe) {
          s.wideTouchYDistSum += Math.abs(ny - HALF_WIDTH);
          s.wideTouchCount += 1;
        }
        const tm = this.players[bestGoalMateIdx];
        const useThrough = this.toNormX(t, tm.x) - nx > 7.5 && Math.hypot(tm.vx, tm.vy) > 2.2;
        this.executePass(p, tm, useThrough, false);
        return;
      }
    }

    // Wing take-on rule: before crossing or passing into the box, beat the defender with pace first or cut back!
    const onWingFacingDef =
      nx > 68 &&
      (sit.isWideLeft || sit.isWideRight) &&
      sit.nearestDefDist < 5.8 &&
      (sit.closingFromFront || sit.frontSpace < 4.5);
    if (onWingFacingDef) {
      w[4] = Math.max(w[4] * 2.15, 3.2); // Drive past the defender at speed!
      w[3] *= 0.25; // Hold off early cross until man is beaten
      if (shortTarget.idx >= 0) {
        const smy = this.toNormY(t, this.players[shortTarget.idx].y);
        if (Math.abs(smy - HALF_WIDTH) < 18) w[0] *= 0.42; // Don't blind-fire into box before beating defender
      }
    }

    // Inside opponent box: NEVER pass backward to the wings/fullback! Only shoot, cut back centrally, or attack goal.
    if (sit.zone === 'opp_box') {
      if (shortTarget.idx >= 0) {
        const sm = this.players[shortTarget.idx];
        const smx = this.toNormX(t, sm.x);
        const smy = this.toNormY(t, sm.y);
        if (smx < nx - 4.0 && (Math.abs(smy - HALF_WIDTH) > 16.0 || smx < 84.0)) {
          w[0] = 0;
        }
      }
      w[2] = 0; // Never switch long backward from inside the box
      w[3] = 0; // Already inside the box
    }

    // Shoot utility: supports cut-in strikes & genuine long-range shots (18-28 m) when no better teammate is open in front of goal
    const clearInFront = shotDist < 11.2 && shotAngle > 0.36 && defendersInCone === 0;
    const clearLongRange =
      shotDist >= 17.5 && shotDist <= 28.0 && shotAngle > 0.22 && defendersInCone <= 1 && sit.nearestDefDist > 2.4;
    if (shotDist <= ENGINE_TUNING.maxShotDist) {
      const rawXG = computeRawXG(shotDist, shotAngle, defendersInCone, pressure, isOneOnOne ? 'one_on_one' : 'open_play');
      // Smart cutback check: if our shot lane is blocked, prefer squaring to an unblocked box teammate
      if (defendersInCone >= 1 && shortTarget.idx >= 0 && shotDist < 18.5) {
        const tm = this.players[shortTarget.idx];
        const tnx = this.toNormX(t, tm.x);
        const tny = this.toNormY(t, tm.y);
        if (tnx > 84 && Math.abs(tny - HALF_WIDTH) < 16) {
          const tmGeom = computeShotGeometry(tnx, tny);
          const tmDef = this.countDefendersInShotCone(t, tnx, tny);
          const tmXG = computeRawXG(tmGeom.dist, tmGeom.angle, tmDef, 0.25, 'open_play');
          if (tmXG > rawXG * 1.4 && tmDef === 0) {
            w[0] *= 1.85 + visionFrac * 0.35;
          }
        }
      }
      if (rawXG >= ENGINE_TUNING.shootThresholdXG || isOneOnOne || clearInFront || (clearLongRange && rawXG >= 0.030)) {
        const longRangeBias = shotDist > 18.5 ? 0.54 + p.attrs.longShots * 0.005 : 1.0;
        const finishSkill = 0.8 + (p.attrs.finishing + p.attrs.composure) * 0.003;
        const gkGapBonus = Math.abs(sit.gkLateralOffset) > 0.7 || sit.gkDistFromGoal > 5.0 ? 1.12 : 1.0;
        w[5] = (Math.pow(Math.max(rawXG, 0.045), 0.64) * 1.62) * p.shootBias * ment.shoot * longRangeBias * finishSkill * gkGapBonus;
        if (clearLongRange) {
          w[5] *= 1.48 + (p.attrs.longShots - 50) * 0.012; // Reward cutting in & firing from range instead of walking into the net
        }
        if (isOneOnOne) {
          w[5] *= 2.4;
          w[0] *= 0.22;
          w[2] *= 0.08;
        }
        if (clearInFront) {
          w[5] = Math.max(w[5], 2.75);
          w[0] *= 0.24;
          w[1] *= 0.14;
          w[2] *= 0.06;
        }
        if (rawXG < 0.09 && openSpaceAhead && !clearLongRange && shortTarget.idx >= 0) {
          w[5] *= 0.55;
        }
      }
    }

    // Clearance / Safety valve inside own box / own third under close danger
    if ((sit.zone === 'own_box' || sit.zone === 'own_third') && (sit.nearestDefDist < 3.4 || pressure > 0.72)) {
      const panicMult = 1.18 - composureFrac * 0.48;
      const boxUrgency = sit.zone === 'own_box' ? 0.65 : 0.0;
      w[6] = (0.38 + pressure * 0.88 + boxUrgency) * panicMult;
      if (!hasOpenCloseMate && sit.zone === 'own_box') w[6] *= 1.5;
    }

    // Softmax selection (sharper separation driven by Decisions + Composure)
    const temp = clamp(0.68 - (decisionFrac * 0.26 + composureFrac * 0.2), 0.2, 0.66);
    let maxW = -1e9;
    let validCount = 0;
    for (let a = 0; a < 7; a++) {
      if (w[a] > 0) {
        validCount++;
        if (w[a] > maxW) maxW = w[a];
      }
    }
    if (validCount === 0) {
      this.executeClearance(p);
      return;
    }

    let sumExp = 0;
    for (let a = 0; a < 7; a++) {
      if (w[a] > 0) {
        const e = Math.exp((w[a] - maxW) / temp);
        w[a] = e;
        sumExp += e;
      }
    }

    let r = this.rng.next() * sumExp;
    let chosen = 0;
    for (let a = 0; a < 7; a++) {
      if (w[a] <= 0) continue;
      r -= w[a];
      if (r <= 0) {
        chosen = a;
        break;
      }
    }

    // Record spatial touch for probes
    const s = this.stats[t];
    s.touchCount += 1;
    s.touchXSum += nx;
    s.touchYSum += ny;
    if (p.isStrikerProbe) {
      s.strikerTouchXSum += nx;
      s.strikerTouchCount += 1;
    }
    if (p.isWideProbe) {
      s.wideTouchYDistSum += Math.abs(ny - HALF_WIDTH);
      s.wideTouchCount += 1;
    }

    switch (chosen) {
      case 0:
        this.queueOrExecutePass(p, this.players[shortTarget.idx], false, false);
        break;
      case 1:
        this.queueOrExecutePass(p, this.players[throughTarget.idx], true, false);
        break;
      case 2:
        this.queueOrExecutePass(p, this.players[longTarget.idx], false, true);
        break;
      case 3:
        if (crossTarget && crossTarget.idx >= 0) this.queueOrExecuteCross(p, this.players[crossTarget.idx]);
        else this.queueOrExecutePass(p, this.players[shortTarget.idx >= 0 ? shortTarget.idx : (t * 11 + 6)], false, false);
        break;
      case 4:
        this.executeDribbleBurst(p, oppIdx);
        break;
      case 5:
        this.queueOrExecuteShot(p, isOneOnOne ? 'one_on_one' : 'open_play', aimWorldSign);
        break;
      default:
        this.executeClearance(p);
        break;
    }
  }

  private queueOrExecuteShot(p: SimPlayer, situation: ShotSituation, aimWorldSign: 1 | -1): void {
    const goalWorldX = this.fromNormX(p.teamIdx, PITCH_LENGTH);
    const goalAngle = Math.atan2(HALF_WIDTH - p.y, goalWorldX - p.x);
    let dAng = ((goalAngle - p.facing + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (dAng < -Math.PI) dAng += Math.PI * 2;
    if (Math.abs(dAng) < 0.62) {
      this.executeShot(p, situation, false, aimWorldSign);
      return;
    }
    p.pendingKind = 'shoot';
    p.pendingTargetX = goalWorldX;
    p.pendingTargetY = HALF_WIDTH;
    p.pendingAimSign = aimWorldSign;
    p.pendingSit = situation;
    p.pendingTargetIdx = -1;
    p.action = 'carry';
  }

  private queueOrExecutePass(p: SimPlayer, target: SimPlayer, isThrough: boolean, isLong: boolean): void {
    const tAng = Math.atan2(target.y - p.y, target.x - p.x);
    let dAng = ((tAng - p.facing + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (dAng < -Math.PI) dAng += Math.PI * 2;
    if (Math.abs(dAng) < 0.65) {
      this.executePass(p, target, isThrough, isLong);
      return;
    }
    p.pendingKind = 'pass';
    p.pendingTargetIdx = target.index;
    p.pendingTargetX = target.x;
    p.pendingTargetY = target.y;
    p.pendingIsThrough = isThrough;
    p.pendingIsLong = isLong;
    p.action = 'carry';
  }

  private queueOrExecuteCross(p: SimPlayer, target: SimPlayer): void {
    const tAng = Math.atan2(target.y - p.y, target.x - p.x);
    let dAng = ((tAng - p.facing + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (dAng < -Math.PI) dAng += Math.PI * 2;
    if (Math.abs(dAng) < 0.65) {
      this.executeCross(p, target);
      return;
    }
    p.pendingKind = 'cross';
    p.pendingTargetIdx = target.index;
    p.pendingTargetX = target.x;
    p.pendingTargetY = target.y;
    p.action = 'carry';
  }

  private stepPendingTurn(p: SimPlayer): void {
    if (p.pendingTargetIdx >= 0) {
      const tgt = this.players[p.pendingTargetIdx];
      p.pendingTargetX = tgt.x;
      p.pendingTargetY = tgt.y;
    }
    const targetAng = Math.atan2(p.pendingTargetY - p.y, p.pendingTargetX - p.x);
    let dAng = ((targetAng - p.facing + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (dAng < -Math.PI) dAng += Math.PI * 2;
    const maxTurn = 11.0 * SIM_DT;
    p.facing += clamp(dAng, -maxTurn, maxTurn);
    // Pivot tightly around the ball while turning body toward goal or pass target
    p.vx *= 0.55;
    p.vy *= 0.55;
    p.action = 'carry';
    if (Math.abs(dAng) <= 0.42) {
      const kind = p.pendingKind;
      const tIdx = p.pendingTargetIdx;
      const aimSign = p.pendingAimSign;
      const sit = p.pendingSit;
      const isThrough = p.pendingIsThrough;
      const isLong = p.pendingIsLong;
      p.pendingKind = 'none';
      if (kind === 'shoot') {
        this.executeShot(p, sit, false, aimSign);
      } else if (kind === 'pass' && tIdx >= 0) {
        this.executePass(p, this.players[tIdx], isThrough, isLong);
      } else if (kind === 'cross' && tIdx >= 0) {
        this.executeCross(p, this.players[tIdx]);
      } else {
        this.executeClearance(p);
      }
    }
  }

  private findBestPassTarget(
    passer: SimPlayer,
    minDist: number,
    maxDist: number,
    isThrough: boolean,
    isLong: boolean
  ): { idx: number; score: number } {
    const t = passer.teamIdx;
    const oppIdx: 0 | 1 = t === 0 ? 1 : 0;
    const pNormX = this.toNormX(t, passer.x);
    let bestIdx = -1;
    let bestScore = -1e9;
    const startIdx = t * 11;

    for (let i = 0; i < 11; i++) {
      const m = this.players[startIdx + i];
      if (m.index === passer.index || m.redCard) continue;
      if (m.isGK && pNormX > 42) continue;
      const dist = Math.hypot(m.x - passer.x, m.y - passer.y);
      if (dist < minDist || dist > maxDist) continue;

      const mNormX = this.toNormX(t, m.x);
      const gain = mNormX - pNormX;

      const pNormYForBox = this.toNormY(t, passer.y);
      const mNormYForBox = this.toNormY(t, m.y);
      const passerInOppBox = pNormX >= PITCH_LENGTH - PENALTY_BOX_LENGTH && Math.abs(pNormYForBox - HALF_WIDTH) <= PENALTY_BOX_WIDTH * 0.5;
      // Never pass backward out of the opponent's penalty box to the wing or fullback!
      if (passerInOppBox && gain < -4.0 && (Math.abs(mNormYForBox - HALF_WIDTH) > 16.0 || mNormX < 84.0)) continue;

      if (isThrough && (gain < 6 || mNormX < 52)) continue;
      if (isLong && gain < -4 && Math.abs(m.y - passer.y) < 18) continue;

      // Avoid passing blatantly offside
      const oppLineWorld = t === 0 ? this.offsideLineAwayX : this.offsideLineHomeX;
      const oppLineNorm = this.toNormX(t, oppLineWorld);
      if (mNormX > HALF_LENGTH && mNormX > oppLineNorm + 0.5 && mNormX > pNormX + 0.5) {
        if (!this.rng.chance(0.05)) continue;
      }

      // GameplayFootball expanding threat-cone passing odds + HARD interception check!
      const receiverSpace = this.computeMinOpponentDist(m.x, m.y, oppIdx);
      if (!isLong && receiverSpace < 2.2 && !m.isGK && pNormX > 24) continue; // Don't pass to tightly smothered mate

      if (!isLong && this.isPassLaneBlocked(passer, m, oppIdx, isThrough)) {
        continue; // Refuse to pass straight into an opponent's interception lane!
      }

      const gpfOdds = calculatePassingOdds(this.mentalImage.delayed, passer.index, m.index, oppIdx * 11);
      const baseOpen = this.computePassLaneOpenness(passer.x, passer.y, m.x, m.y, oppIdx);
      const laneOpen = gpfOdds * 0.72 + baseOpen * 0.28;
      const passerPressure = this.computePressure(passer);
      const teamPhase = classifyTeamPhase(
        true,
        pNormX,
        this.tick,
        this.lastTurnoverTick,
        this.lastTurnoverWinnerTeam,
        t
      );
      const passerGroup = getEffectiveSlots(this.tactics[t])[passer.slotIndex].group;
      const mNormY = this.toNormY(t, m.y);
      const pNormY = this.toNormY(t, passer.y);
      const ofBonus = evaluateOpenFootballPassBonus(
        passerGroup,
        pNormX,
        pNormY,
        mNormX,
        mNormY,
        passer.attrs.composure,
        passer.attrs.vision,
        passerPressure,
        receiverSpace,
        dist,
        teamPhase
      );
      const flankSwitch = isLong ? Math.abs(m.y - passer.y) * 0.03 : 0;

      // 1-ply lookahead: evaluate what the receiver can do next (vision scales reading quality)
      const lookaheadWeight = 0.45 + (passer.attrs.vision / 100) * 0.65;
      const recvRunway = this.computeForwardCorridorSpace(m);
      const runwayBonus = clamp((recvRunway - 4) / 20, 0, 0.52) * lookaheadWeight;

      let threatBonus = 0;
      if (mNormX > 78 && Math.abs(mNormY - HALF_WIDTH) < 17) {
        const tmDef = this.countDefendersInShotCone(t, mNormX, mNormY);
        threatBonus = (tmDef === 0 ? 0.62 : 0.22) * lookaheadWeight;
      }

      // Avoid "hospital passes" to tightly marked teammates deep inside our own defensive third
      let dangerPenalty = 0;
      if (mNormX < 30 && receiverSpace < 4.5 && !m.isGK) {
        dangerPenalty = -0.65;
      }

      // Give-and-go / wall-pass bonus when releasing quickly back to the previous passer
      let giveAndGoBonus = 0;
      if (!isLong && m.index === this.ball.prevPasserIdx && passerPressure > 0.35 && gain > -4) {
        giveAndGoBonus = 0.38;
      }

      // Tactical attack-focus & build-up style weighting
      const curTac = this.tactics[t];
      let tacticalBias = 0;
      if (curTac.attackFocus === 'left' && mNormY < 24) tacticalBias += 0.26;
      else if (curTac.attackFocus === 'right' && mNormY > 44) tacticalBias += 0.26;
      else if (curTac.attackFocus === 'middle' && Math.abs(mNormY - HALF_WIDTH) < 14) tacticalBias += 0.22;

      if (curTac.buildUpStyle === 'short_gk' && pNormX < 42 && dist < 20) tacticalBias += 0.28;
      else if (curTac.buildUpStyle === 'long_direct' && gain > 14) tacticalBias += 0.28;

      let score =
        laneOpen * 1.48 +
        clamp(receiverSpace / 9, 0, 0.95) +
        ofBonus +
        flankSwitch +
        runwayBonus +
        threatBonus +
        dangerPenalty +
        giveAndGoBonus +
        tacticalBias;
      if (isThrough) {
        // Corridor-checked open-football through-ball bonus
        const nearLine = 1 - clamp(Math.abs(mNormX - oppLineNorm) / 14, 0, 1);
        const cleanCorridor = computeThroughBallAim(
          passer,
          m,
          this.players,
          oppIdx * 11,
          this.teamAttacksRight(t),
          this.ofAimOut
        );
        if (!cleanCorridor) continue;
        score += 0.14 + nearLine * 0.42 + gain * 0.015;
      }
      if (isLong) {
        score *= 0.85 + m.aerialTargetBonus * 0.15;
      }
      // Small penalty for passing back to GK unless under pressure
      if (m.isGK) score -= passerPressure > 0.65 ? 0.15 : 0.5;

      if (score > bestScore) {
        bestScore = score;
        bestIdx = m.index;
      }
    }

    return { idx: bestIdx, score: bestScore };
  }

  private isPassLaneBlocked(passer: SimPlayer, receiver: SimPlayer, oppIdx: 0 | 1, isThrough: boolean): boolean {
    const dist = Math.hypot(receiver.x - passer.x, receiver.y - passer.y);
    const estBallSpd = isThrough ? clamp(16.2 + dist * 0.34, 17.0, 25.0) : clamp(15.0 + dist * 0.42, 15.8, 24.0);
    const segX = receiver.x - passer.x;
    const segY = receiver.y - passer.y;
    const segLenSq = Math.max(0.5, segX * segX + segY * segY);
    const oppStart = oppIdx * 11;
    for (let oi = 0; oi < 11; oi++) {
      const opp = this.players[oppStart + oi];
      if (opp.redCard || opp.isGK) continue;
      const proj = ((opp.x - passer.x) * segX + (opp.y - passer.y) * segY) / segLenSq;
      if (proj < 0.06 || proj > 0.94) continue;
      const px = passer.x + segX * proj;
      const py = passer.y + segY * proj;
      const oppPerp = Math.hypot(opp.x - px, opp.y - py);
      const ballT = (dist * proj) / estBallSpd;
      const oppT = oppPerp / 6.2;
      if (oppPerp < 1.85 || oppT < ballT * 0.88) {
        return true;
      }
    }
    return false;
  }

  private findCrossTarget(passer: SimPlayer): { idx: number; boxAttackers: number } {
    const t = passer.teamIdx;
    let bestIdx = -1;
    let bestVal = -1;
    let boxAttackers = 0;

    for (let i = 1; i < 11; i++) {
      const m = this.players[t * 11 + i];
      if (m.index === passer.index || m.redCard) continue;
      const mx = this.toNormX(t, m.x);
      const my = this.toNormY(t, m.y);
      if (mx > 84 && Math.abs(my - HALF_WIDTH) < 16) {
        boxAttackers += 1;
        const val = m.attrs.heading * m.aerialTargetBonus + (mx > 92 ? 20 : 0);
        if (val > bestVal) {
          bestVal = val;
          bestIdx = m.index;
        }
      }
    }
    return { idx: bestIdx, boxAttackers };
  }

  private executePass(passer: SimPlayer, target: SimPlayer, isThrough: boolean, isLong: boolean): void {
    const t = passer.teamIdx;
    const pressure = this.computePressure(passer);
    const stamFrac = passer.stamina / 100;

    // Lead target forward using open-football corridor-checked through-ball aim when playing in behind
    let leadX: number;
    let leadY: number;
    if (
      isThrough &&
      computeThroughBallAim(passer, target, this.players, (t === 0 ? 1 : 0) * 11, this.teamAttacksRight(t), this.ofAimOut)
    ) {
      leadX = this.ofAimOut.x;
      leadY = this.ofAimOut.y;
    } else if (isThrough) {
      leadX = this.fromNormX(t, this.toNormX(t, target.x) + this.rng.range(4, 9));
      leadY = target.y + target.vy * 0.25;
    } else {
      leadX = target.x + target.vx * 0.22;
      leadY = target.y + target.vy * 0.22;
    }
    const dist = Math.hypot(leadX - passer.x, leadY - passer.y);

    // Crisp accuracy: low scatter driven by Passing & Technique, gentle rise under pressure/fatigue
    const skill = (passer.attrs.passing + passer.attrs.technique * 0.6 + passer.attrs.composure * 0.4) / 2;
    const fatigueErr = stamFrac < 0.6 ? (0.6 - stamFrac) * 0.10 : 0;
    const scatter =
      ENGINE_TUNING.passScatterBaseRad *
      (1.24 - skill * 0.0082) *
      (1 + pressure * 0.65 + (isThrough ? 0.28 : 0) + (isLong ? 0.26 : 0)) +
      fatigueErr;

    const angle = Math.atan2(leadY - passer.y, leadX - passer.x) + this.rng.gaussian() * scatter;
    const speed = isLong
      ? clamp(18.2 + dist * 0.28, 18.8, 27.5)
      : isThrough
        ? clamp(16.2 + dist * 0.34, 17.0, 25.0)
        : clamp(15.0 + dist * 0.42, 15.8, 24.0);
    const vz = isLong ? clamp(dist * 0.11, 2.2, 5.4) : isThrough ? 0.32 : 0.06;

    this.stats[t].passesAttempted += 1;
    this.stats[t].passLengthSum += dist;

    // Orient passer's body directly toward the pass line before striking
    passer.facing = angle;

    // Snapshot kick-tick offside flags for teammates in opponent half ahead of ball & 2nd-last defender
    this.snapshotOffside(t, passer.index, passer.x);

    this.kickBallWithVector(passer, Math.cos(angle) * speed, Math.sin(angle) * speed, vz, isThrough, false, 'none');
    this.ball.passTargetIdx = target.index;
    passer.action = 'pass';
    passer.actionTimer = 0.35;
  }

  private executeCross(passer: SimPlayer, target: SimPlayer): void {
    const t = passer.teamIdx;
    this.stats[t].passesAttempted += 1;
    this.stats[t].crossesAttempted += 1;
    const dist = Math.hypot(target.x - passer.x, target.y - passer.y);
    this.stats[t].passLengthSum += dist;
    const tx = clamp(target.x + this.rng.gaussian() * 2.5, 1, PITCH_LENGTH - 1);
    const ty = clamp(target.y + this.rng.gaussian() * 2.5, 1, PITCH_WIDTH - 1);
    this.snapshotOffside(t, passer.index, passer.x);
    this.kickBallToward(passer, tx, ty, clamp(17 + dist * 0.16, 17, 24), this.rng.range(3.2, 4.9), false, true, 'none');
    // Real whipped cross curl + slight backspin float
    const crossSide = this.toNormY(t, passer.y) < HALF_WIDTH ? -1 : 1;
    this.ball.spinZ = crossSide * (this.teamAttacksRight(t) ? 10.5 : -10.5);
    this.ball.spinTop = -1.8;
    this.ball.passTargetIdx = target.index;
    passer.action = 'cross';
    passer.actionTimer = 0.4;
  }

  private executeDribbleBurst(p: SimPlayer, oppIdx: 0 | 1): void {
    const oppDist = computeForceFieldDribble(
      this.mentalImage.delayed,
      this.aiScratch,
      p.x,
      p.y,
      oppIdx * 11,
      this.teamAttacksRight(p.teamIdx),
      1.05,
      this.aiVecOut
    );
    const dir = Math.atan2(this.aiVecOut.y, this.aiVecOut.x) + this.rng.range(-0.18, 0.18);
    const burst = 6.0 + (p.attrs.pace / 100) * 2.0;
    p.facing = dir;
    p.vx = Math.cos(dir) * burst;
    p.vy = Math.sin(dir) * burst;
    if (oppDist < 6.5) {
      this.stats[p.teamIdx].dribblesAttempted += 1;
      if (oppDist > 2.8) this.stats[p.teamIdx].dribblesWon += 1;
    }
    p.decisionTimer = this.rng.range(0.55, 0.9);
  }

  private executeClearance(p: SimPlayer): void {
    const t = p.teamIdx;
    const tx = this.fromNormX(t, this.rng.range(52, 74));
    const ty = clamp(p.y + this.rng.range(-18, 18), 5, PITCH_WIDTH - 5);
    this.offsideActive = false;
    this.kickBallToward(p, tx, ty, 21, 5.2, false, false, 'none');
    p.action = 'clear';
    p.actionTimer = 0.45;
  }

  private executeGKDistribution(gk: SimPlayer, isGoalKick: boolean): void {
    const t = gk.teamIdx;
    const oppIdx: 0 | 1 = t === 0 ? 1 : 0;
    const nearestOpp = this.computeMinOpponentDist(gk.x, gk.y, oppIdx);
    const dirFrac = this.tactics[t].passingDirectness / 100;
    const buildStyle = this.tactics[t].buildUpStyle;
    const buildBias = buildStyle === 'short_gk' ? -0.34 : buildStyle === 'long_direct' ? 0.34 : 0;

    const goLong = isGoalKick
      ? this.rng.chance(clamp(0.28 + dirFrac * 0.52 + buildBias + (nearestOpp < 16 ? 0.18 : 0), 0.05, 0.96))
      : this.rng.chance(clamp(0.18 + dirFrac * 0.52 + buildBias + (nearestOpp < 10 ? 0.25 : 0), 0.04, 0.95));

    if (goLong) {
      const tx = this.fromNormX(t, this.rng.range(52, 76));
      const ty = HALF_WIDTH + this.rng.range(-20, 20);
      this.stats[t].passesAttempted += 1;
      this.stats[t].passLengthSum += Math.hypot(tx - gk.x, ty - gk.y);
      this.kickBallToward(gk, tx, ty, 22, 6.2, false, false, 'none');
    } else {
      const target = this.findOpenTeammateNear(t, gk.index, 28);
      if (target) {
        this.stats[t].passesAttempted += 1;
        this.stats[t].passLengthSum += Math.hypot(target.x - gk.x, target.y - gk.y);
        this.kickBallToward(gk, target.x, target.y, 14, 0.2, false, false, 'none');
        this.ball.passTargetIdx = target.index;
      }
    }
    gk.action = 'pass';
    gk.actionTimer = 0.4;
  }

  private executeShot(
    shooter: SimPlayer,
    situation: ShotSituation,
    isSetPiece: boolean,
    preferredSideSign?: 1 | -1
  ): void {
    const t = shooter.teamIdx;
    const oppIdx: 0 | 1 = t === 0 ? 1 : 0;
    const gk = this.players[oppIdx * 11];
    const nx = this.toNormX(t, shooter.x);
    const ny = this.toNormY(t, shooter.y);
    const { dist, angle } = computeShotGeometry(nx, ny);
    const pressure = situation === 'penalty' || situation === 'direct_fk' ? 0 : this.computePressure(shooter);
    const defendersInCone = situation === 'penalty' ? 0 : this.countDefendersInShotCone(t, nx, ny);

    // Orient shooter's body directly toward the goalmouth on strike
    shooter.facing = Math.atan2(HALF_WIDTH - shooter.y, this.fromNormX(t, PITCH_LENGTH) - shooter.x);

    // Stage 1: Geometric baseline rawXG (average 50 vs 50)
    const rawXG = computeRawXG(dist, angle, defendersInCone, pressure, situation);

    // Launch EVERY shot as a REAL flying physical projectile from the shooter's boot!
    // Defenders can physically block/deflect it into goal, corner, throw-in, or live rebound.
    // The goalkeeper physically saves/catches/parries it when it actually reaches his position!
    const s = this.stats[t];
    s.shots += 1;
    s.xG += rawXG;
    s.shotDistSum += dist;

    const shooterComp =
      situation === 'penalty'
        ? (shooter.attrs.penaltyTaking * 0.65 + shooter.attrs.composure * 0.35)
        : situation === 'direct_fk'
          ? (shooter.attrs.freeKick * 0.7 + shooter.attrs.technique * 0.3)
          : situation === 'header'
            ? (shooter.attrs.heading * 0.6 + shooter.attrs.strength * 0.2 + shooter.attrs.composure * 0.2)
            : dist > 20
              ? (shooter.attrs.longShots * 0.65 + shooter.attrs.technique * 0.2 + shooter.attrs.composure * 0.15)
              : (shooter.attrs.finishing * 0.65 + shooter.attrs.composure * 0.35);

    const keeperComp =
      situation === 'penalty'
        ? (gk.attrs.reflexes * 0.6 + gk.attrs.oneOnOnes * 0.4)
        : situation === 'one_on_one'
          ? (gk.attrs.oneOnOnes * 0.5 + gk.attrs.reflexes * 0.3 + gk.attrs.positioning * 0.2)
          : (gk.attrs.reflexes * 0.48 + gk.attrs.positioning * 0.32 + gk.attrs.handling * 0.2);

    const goalWorldX = this.fromNormX(t, PITCH_LENGTH);
    const cornerSign: 1 | -1 = preferredSideSign && this.rng.chance(0.78)
      ? preferredSideSign
      : (this.rng.chance(0.5) ? 1 : -1);

    const accuracy = clamp(0.40 + (shooterComp - 50) * 0.004 - pressure * 0.16 - Math.max(0, dist - 14) * 0.015, 0.16, 0.70);
    const onTargetAim = this.rng.chance(accuracy);
    const targetY = onTargetAim
      ? HALF_WIDTH + cornerSign * this.rng.range(1.0, 3.15)
      : this.rng.chance(0.5)
        ? HALF_WIDTH + cornerSign * this.rng.range(GOAL_HALF_WIDTH + 0.8, GOAL_HALF_WIDTH + 5.2)
        : HALF_WIDTH + cornerSign * this.rng.range(-2.2, 2.2);
    const targetZ = onTargetAim
      ? this.rng.range(0.35, 1.95)
      : this.rng.chance(0.55)
        ? this.rng.range(2.75, 4.9)
        : this.rng.range(0.3, 1.8);

    const shotSpeed =
      situation === 'header'
        ? this.rng.range(17, 21)
        : situation === 'penalty'
          ? this.rng.range(26, 31)
          : this.rng.range(24.5, 31.5);
    const dx = goalWorldX - shooter.x;
    const dy = targetY - shooter.y;
    const d = Math.max(0.5, Math.hypot(dx, dy));
    const flightT = d / shotSpeed;
    const vz = (targetZ - 0.25 + 0.5 * ENGINE_TUNING.gravity * flightT * flightT) / Math.max(0.15, flightT);

    const spOrigin = isSetPiece
      ? (situation === 'penalty' ? 'penalty' : 'fk')
      : this.lastGoalSetPieceWindow > 0
        ? this.ball.setPieceOrigin
        : 'none';

    this.kickBallWithVector(
      shooter,
      (dx / d) * shotSpeed,
      (dy / d) * shotSpeed,
      clamp(vz, 0.35, 9.8),
      false,
      false,
      spOrigin
    );
    this.ball.isShot = true;
    this.ball.shotTeam = t;
    this.ball.shotSituation = situation;
    this.ball.shotRawXG = rawXG;
    this.ball.shotIsSetPiece = isSetPiece;
    this.ball.shotShooterIdx = shooter.index;
    this.ball.shotShooterComp = shooterComp;
    this.ball.shotKeeperComp = keeperComp;
    this.ball.shotSetPieceOrigin = spOrigin;
    this.ball.shotBlockedRecorded = false;
    this.ball.shotSavedRecorded = false;
    this.ball.shotResolved = false;
    this.ball.bodyIgnoreIdx = shooter.index;
    this.ball.bodyIgnoreTicks = 14;
    this.ball.spinZ = cornerSign * this.rng.range(3.5, 11.5);
    this.ball.spinTop = this.rng.range(1.5, 5.2);

    shooter.action = 'shoot';
    shooter.actionTimer = 0.48;
    shooter.pickupCooldown = 0.65;
  }

  private kickBallToward(
    kicker: SimPlayer,
    tx: number,
    ty: number,
    speed: number,
    vz: number,
    isThrough: boolean,
    isCross: boolean,
    setPieceOrigin: BallState['setPieceOrigin']
  ): void {
    const dx = tx - kicker.x;
    const dy = ty - kicker.y;
    const d = Math.max(0.5, Math.hypot(dx, dy));
    this.kickBallWithVector(kicker, (dx / d) * speed, (dy / d) * speed, vz, isThrough, isCross, setPieceOrigin);
  }

  private kickBallWithVector(
    kicker: SimPlayer,
    vx: number,
    vy: number,
    vz: number,
    isThrough: boolean,
    isCross: boolean,
    setPieceOrigin: BallState['setPieceOrigin']
  ): void {
    this.ball.ownerIdx = -1;
    this.ball.x = kicker.x;
    this.ball.y = kicker.y;
    this.ball.z = 0.25;
    this.ball.vx = vx;
    this.ball.vy = vy;
    this.ball.vz = vz;
    this.ball.lastTouchTeam = kicker.teamIdx;
    this.ball.lastTouchPlayer = kicker.index;
    this.ball.passOriginX = kicker.x;
    this.ball.passOriginY = kicker.y;
    this.ball.isThroughBall = isThrough;
    this.ball.isCross = isCross;
    this.ball.setPieceOrigin = setPieceOrigin !== 'none' ? setPieceOrigin : this.ball.setPieceOrigin;
    this.ball.isShot = false;
    this.ball.spinZ = 0;
    this.ball.spinTop = 0;
    this.ball.passGraceTicks = 1; // 0.1s so freshly kicked ball clears passer's feet before interception checks
    kicker.pickupCooldown = 0.45;
  }

  private snapshotOffside(teamIdx: 0 | 1, passerIdx: number, ballX: number): void {
    this.offsideFlagged.fill(0);
    this.offsideActive = false;
    const oppLineWorld = teamIdx === 0 ? this.offsideLineAwayX : this.offsideLineHomeX;
    const oppLineNorm = this.toNormX(teamIdx, oppLineWorld);
    const ballNormX = this.toNormX(teamIdx, ballX);

    const startIdx = teamIdx * 11;
    for (let i = 1; i < 11; i++) {
      const idx = startIdx + i;
      if (idx === passerIdx) continue;
      const p = this.players[idx];
      if (p.redCard) continue;
      const pNormX = this.toNormX(teamIdx, p.x);
      if (pNormX > HALF_LENGTH && pNormX > ballNormX + 0.5 && pNormX > oppLineNorm + 0.5) {
        this.offsideFlagged[idx] = 1;
        this.offsideActive = true;
      }
    }
  }

  private checkLooseBallControl(): void {
    const b = this.ball;
    if (b.z > 2.35) return; // too high to reach
    // Live screaming shots bounce off bodies via real 40Hz collision physics — never snap straight into feet!
    const ballSpd = Math.hypot(b.vx, b.vy, b.vz);
    if (b.isShot && ballSpd > 10.5) return;

    let bestIdx = -1;
    let bestDist = 1.65;
    let bestScore = -1;

    for (let i = 0; i < 22; i++) {
      const p = this.players[i];
      if (p.redCard || p.pickupCooldown > 0) continue;
      const isFriendlyTarget = b.lastTouchTeam === p.teamIdx && (b.passTargetIdx === i || b.lastTouchPlayer !== i);
      // Realistic ground trap reach so passes roll cleanly to feet without visibly teleporting
      const reach = p.isGK && b.z > 1.2
        ? 2.10
        : b.z > 1.1
          ? 1.45
          : isFriendlyTarget
            ? 1.12
            : 1.02;
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      if (d <= reach) {
        const duelScore =
          (b.z > 1.1
            ? (p.isGK ? p.attrs.aerialReach * 1.18 + p.attrs.commandOfArea * 0.25 : p.attrs.heading + p.attrs.strength * 0.4)
            : p.attrs.anticipation + p.attrs.pace * 0.3) -
          d * 18 +
          this.rng.range(-8, 8);
        if (duelScore > bestScore || (bestIdx < 0 && d < bestDist)) {
          bestScore = duelScore;
          bestDist = d;
          bestIdx = i;
        }
      }
    }

    if (bestIdx < 0) return;

    const receiver = this.players[bestIdx];
    const t = receiver.teamIdx;
    const wasPassFromSameTeam = b.lastTouchTeam === t && b.lastTouchPlayer !== bestIdx;

    // Kick-tick offside whistle check!
    if (wasPassFromSameTeam && this.offsideActive && this.offsideFlagged[bestIdx] === 1 && !b.isSetPieceDelivery) {
      this.stats[t].offsides += 1;
      const oppIdx: 0 | 1 = t === 0 ? 1 : 0;
      this.emitEvent('OFFSIDE', t, receiver.x, receiver.y, 0, bestIdx);
      this.setupRestart('FREE_KICK_INDIRECT', oppIdx, receiver.x, receiver.y);
      return;
    }

    // Track completed pass / cross / aerial header chance / through ball behind line
    if (wasPassFromSameTeam) {
      this.stats[t].passesCompleted += 1;
      if (b.isCross) this.stats[t].crossesCompleted += 1;
      if (b.isThroughBall && this.isThroughOnGoal(receiver)) {
        const oppIdx: 0 | 1 = t === 0 ? 1 : 0;
        this.stats[oppIdx].ballsInBehindAllowed += 1;
      }

      // Immediate aerial header shot chance inside box on lofted cross/corner/FK
      const rnX = this.toNormX(t, receiver.x);
      if ((b.isCross || b.isSetPieceDelivery) && b.z > 0.7 && rnX > 87 && Math.abs(receiver.y - HALF_WIDTH) < 15) {
        if (!receiver.isGK && this.rng.chance(0.55)) {
          this.ball.lastTouchTeam = t;
          this.ball.lastTouchPlayer = bestIdx;
          this.executeShot(receiver, 'header', false);
          return;
        }
      }
    } else if (b.lastTouchTeam !== -1 && b.lastTouchTeam !== t) {
      // Interception / turnover tracking
      this.stats[t].interceptions += 1;
      const loserIdx = b.lastTouchTeam;
      const loserNormX = this.toNormX(loserIdx, receiver.x);
      if (loserNormX < HALF_LENGTH) this.stats[loserIdx].turnoversInOwnHalf += 1;
      if (this.toNormX(t, receiver.x) > 65) this.stats[t].turnoversInFinalThird += 1;
      this.lastTurnoverTick = this.tick;
      this.lastTurnoverWinnerTeam = t;
      this.lastTurnoverLoserTeam = loserIdx;
      this.lastTurnoverLoserIdx = b.lastTouchPlayer;
    }

    // Claim possession
    this.offsideActive = false;
    this.ball.prevPasserIdx = wasPassFromSameTeam ? b.lastTouchPlayer : -1;
    this.ball.ownerIdx = bestIdx;
    this.ball.lastTouchTeam = t;
    this.ball.lastTouchPlayer = bestIdx;
    this.ball.isThroughBall = false;
    this.ball.isCross = false;
    this.ball.isSetPieceDelivery = false;
    const rNormX = this.toNormX(t, receiver.x);
    const rNormY = this.toNormY(t, receiver.y);
    const rGeom = computeShotGeometry(rNormX, rNormY);
    const inPrimeShotZone = rNormX > 88 && rGeom.dist < 12.5 && rGeom.angle > 0.36;
    receiver.decisionTimer = receiver.isGK
      ? 0.72
      : inPrimeShotZone
        ? this.rng.range(0.18, 0.34)
        : this.rng.range(0.28, 0.58);
    if (receiver.isGK && b.z > 1.2) {
      receiver.action = 'gk_claim';
      receiver.actionTimer = 0.5;
    }
  }

  private checkDefenderTackles(): void {
    const ownerIdx = this.ball.ownerIdx;
    if (ownerIdx < 0) return;
    const carrier = this.players[ownerIdx];
    const t = carrier.teamIdx;
    const oppIdx: 0 | 1 = t === 0 ? 1 : 0;
    const startIdx = oppIdx * 11;

    for (let i = 0; i < 11; i++) {
      const d = this.players[startIdx + i];
      if (d.redCard || d.pickupCooldown > 0) continue;
      const dist = Math.hypot(d.x - carrier.x, d.y - carrier.y);
      const reach = d.isGK ? 2.25 : 2.05;
      if (dist > reach) continue;

      // Defenders lunge far less recklessly inside own penalty box
      const carrierNormX = this.toNormX(t, carrier.x);
      const carrierNormY = this.toNormY(t, carrier.y);
      const inBox = carrierNormX >= PITCH_LENGTH - PENALTY_BOX_LENGTH && Math.abs(carrierNormY - HALF_WIDTH) <= PENALTY_BOX_WIDTH / 2;
      const attemptProb = inBox ? ENGINE_TUNING.boxTackleAttemptProb : ENGINE_TUNING.baseTackleAttemptProb;
      if (!this.rng.chance(attemptProb)) continue;

      this.stats[oppIdx].tacklesAttempted += 1;
      const closingSpd = Math.hypot(d.vx, d.vy);
      const useSlide = !d.isGK && (dist > 1.68 || closingSpd > 5.8);
      d.action = d.isGK ? 'gk_rush' : useSlide ? 'slide_tackle' : 'tackle';
      d.actionTimer = useSlide ? 0.78 : 0.65;
      // Turn & lunge physically into the challenge
      const lungeAngle = Math.atan2(carrier.y - d.y, carrier.x - d.x);
      const lungeBoost = useSlide ? 4.4 : 3.4;
      d.facing = lungeAngle;
      d.vx = d.vx * 0.42 + Math.cos(lungeAngle) * lungeBoost;
      d.vy = d.vy * 0.42 + Math.sin(lungeAngle) * lungeBoost;

      const homeAttMod = this.homeAdvantage ? (t === 0 ? ENGINE_TUNING.homeDuelBoost : -ENGINE_TUNING.homeDuelBoost) : 0;
      const attScore =
        carrier.attrs.dribbling * 0.4 +
        carrier.attrs.agility * 0.25 +
        carrier.attrs.balance * 0.2 +
        carrier.attrs.strength * 0.15 +
        (carrier.stamina - 50) * 0.14 +
        homeAttMod;
      const defScore =
        (d.isGK
          ? d.attrs.oneOnOnes * 0.65 + d.attrs.reflexes * 0.35
          : d.attrs.tackling * 0.48 + d.attrs.anticipation * 0.25 + d.attrs.strength * 0.27) +
        (d.stamina - 50) * 0.14 -
        homeAttMod;

      const pressAgg = 0.72 + (this.tactics[oppIdx].pressing / 100) * 0.6 + (d.attrs.aggression / 100) * 0.22;
      const winProb = clamp(sigmoid((defScore - attScore) * 0.042), 0.18, 0.82);

      // Foul check scales with pressing intensity & aggression; inside box defenders stay disciplined
      const slideFoulMult = useSlide ? 1.18 : 0.92;
      const foulProb = ENGINE_TUNING.baseFoulChanceOnTackle * pressAgg * slideFoulMult * (d.isGK ? 0.25 : inBox ? 0.045 : 1.0);
      if (this.rng.chance(foulProb)) {
        carrier.action = 'trip';
        carrier.actionTimer = 0.58;
        this.stats[oppIdx].fouls += 1;
        this.emitEvent('FOUL', oppIdx, carrier.x, carrier.y, 0, d.index);
        if (this.rng.chance(ENGINE_TUNING.yellowCardChanceOnFoul)) {
          if (d.yellowCard && ENGINE_TUNING.secondYellowRed) {
            d.redCard = true;
            this.stats[oppIdx].redCards += 1;
            this.emitEvent('RED_CARD', oppIdx, d.x, d.y, 0, d.index);
          } else {
            d.yellowCard = true;
            this.stats[oppIdx].yellowCards += 1;
            this.emitEvent('YELLOW_CARD', oppIdx, d.x, d.y, 0, d.index);
          }
        }

        // Inside own penalty box -> Penalty Kick!
        if (inBox) {
          this.setupRestart('PENALTY', t, this.fromNormX(t, PITCH_LENGTH - PENALTY_SPOT_DIST), HALF_WIDTH);
        } else {
          this.setupRestart('FREE_KICK_DIRECT', t, carrier.x, carrier.y);
        }
        return;
      }

      if (this.rng.chance(winProb)) {
        this.stats[oppIdx].tacklesWon += 1;
        carrier.action = 'trip';
        carrier.actionTimer = 0.5;
        // Turnover tracking
        if (this.toNormX(t, carrier.x) < HALF_LENGTH) this.stats[t].turnoversInOwnHalf += 1;
        if (this.toNormX(oppIdx, d.x) > 65) this.stats[oppIdx].turnoversInFinalThird += 1;
        this.lastTurnoverTick = this.tick;
        this.lastTurnoverWinnerTeam = oppIdx;
        this.lastTurnoverLoserTeam = t;
        this.lastTurnoverLoserIdx = carrier.index;

        this.ball.ownerIdx = d.index;
        this.ball.prevPasserIdx = -1;
        this.ball.lastTouchTeam = oppIdx;
        this.ball.lastTouchPlayer = d.index;
        carrier.pendingKind = 'none';
        carrier.pickupCooldown = 0.85;
        d.decisionTimer = 0.35;
        return;
      } else {
        d.pickupCooldown = 1.15;
      }
    }
  }

  private computePressure(p: SimPlayer): number {
    const oppIdx: 0 | 1 = p.teamIdx === 0 ? 1 : 0;
    const minDist = this.computeMinOpponentDist(p.x, p.y, oppIdx);
    return clamp(1 - minDist / 7.5, 0, 1);
  }

  private computeMinOpponentDist(x: number, y: number, oppIdx: 0 | 1): number {
    let minD = 999;
    const startIdx = oppIdx * 11;
    for (let i = 0; i < 11; i++) {
      const o = this.players[startIdx + i];
      if (o.redCard) continue;
      const d = Math.hypot(o.x - x, o.y - y);
      if (d < minD) minD = d;
    }
    return minD;
  }

  private countNearbyOpponents(x: number, y: number, oppIdx: 0 | 1, radius: number): number {
    const rSq = radius * radius;
    let count = 0;
    const startIdx = oppIdx * 11;
    for (let i = 0; i < 11; i++) {
      const o = this.players[startIdx + i];
      if (o.redCard) continue;
      const dx = o.x - x;
      const dy = o.y - y;
      if (dx * dx + dy * dy <= rSq) count += 1;
    }
    return count;
  }

  private computePassLaneOpenness(ax: number, ay: number, bx: number, by: number, oppIdx: 0 | 1): number {
    const abx = bx - ax;
    const aby = by - ay;
    const abSq = abx * abx + aby * aby;
    if (abSq < 0.01) return 0;
    let minPerp = 99;
    const startIdx = oppIdx * 11;
    for (let i = 1; i < 11; i++) {
      const o = this.players[startIdx + i];
      if (o.redCard) continue;
      const t = ((o.x - ax) * abx + (o.y - ay) * aby) / abSq;
      if (t <= 0.08 || t >= 0.96) continue;
      const px = ax + abx * t;
      const py = ay + aby * t;
      const d = Math.hypot(o.x - px, o.y - py);
      if (d < minPerp) minPerp = d;
    }
    return clamp(minPerp / 5.5, 0.05, 1.0);
  }

  private countDefendersInShotCone(attackingTeam: 0 | 1, normX: number, normY: number): number {
    const oppIdx: 0 | 1 = attackingTeam === 0 ? 1 : 0;
    const gx = PITCH_LENGTH;
    const gy = HALF_WIDTH;
    const dx = gx - normX;
    const dy = gy - normY;
    const lenSq = dx * dx + dy * dy;
    let count = 0;
    const startIdx = oppIdx * 11;
    for (let i = 1; i < 11; i++) {
      const o = this.players[startIdx + i];
      if (o.redCard) continue;
      const ox = this.toNormX(attackingTeam, o.x);
      const oy = this.toNormY(attackingTeam, o.y);
      const t = ((ox - normX) * dx + (oy - normY) * dy) / Math.max(1, lenSq);
      if (t <= 0 || t >= 0.98) continue;
      const cx = normX + dx * t;
      const cy = normY + dy * t;
      const perp = Math.hypot(ox - cx, oy - cy);
      if (perp < 1.95 + t * 2.35) count += 1;
    }
    return count;
  }

  private computeForwardCorridorSpace(p: SimPlayer): number {
    const oppIdx: 0 | 1 = p.teamIdx === 0 ? 1 : 0;
    const dir = this.teamAttacksRight(p.teamIdx) ? 1 : -1;
    let minFwd = 22;
    const startIdx = oppIdx * 11;
    for (let i = 1; i < 11; i++) {
      const o = this.players[startIdx + i];
      if (o.redCard) continue;
      const fwd = (o.x - p.x) * dir;
      if (fwd > 0 && fwd < minFwd && Math.abs(o.y - p.y) < 6.5) {
        minFwd = fwd;
      }
    }
    return minFwd;
  }

  private findNearestOutfield(teamIdx: 0 | 1, x: number, y: number): SimPlayer {
    let best = this.players[teamIdx * 11 + 1];
    let bestD = Infinity;
    for (let i = 1; i < 11; i++) {
      const p = this.players[teamIdx * 11 + i];
      if (p.redCard) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  private findOpenTeammateNear(teamIdx: 0 | 1, excludeIdx: number, maxDist: number): SimPlayer | null {
    const src = this.players[excludeIdx];
    const oppIdx: 0 | 1 = teamIdx === 0 ? 1 : 0;
    let best: SimPlayer | null = null;
    let bestScore = -1e9;
    for (let i = 1; i < 11; i++) {
      const p = this.players[teamIdx * 11 + i];
      if (p.index === excludeIdx || p.redCard) continue;
      const d = Math.hypot(p.x - src.x, p.y - src.y);
      if (d > maxDist || d < 4) continue;
      const space = this.computeMinOpponentDist(p.x, p.y, oppIdx);
      const score = space - d * 0.15;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  private findBestFreeKickTaker(teamIdx: 0 | 1): SimPlayer {
    let best = this.players[teamIdx * 11 + 10];
    let bestVal = -1;
    for (let i = 1; i < 11; i++) {
      const p = this.players[teamIdx * 11 + i];
      if (!p.redCard && p.attrs.freeKick > bestVal) {
        bestVal = p.attrs.freeKick;
        best = p;
      }
    }
    return best;
  }

  private findBestPenaltyTaker(teamIdx: 0 | 1): SimPlayer {
    let best = this.players[teamIdx * 11 + 10];
    let bestVal = -1;
    for (let i = 1; i < 11; i++) {
      const p = this.players[teamIdx * 11 + i];
      if (!p.redCard && p.attrs.penaltyTaking > bestVal) {
        bestVal = p.attrs.penaltyTaking;
        best = p;
      }
    }
    return best;
  }

  public getStatsPair(): MatchStatsPair {
    const hPoss = this.stats[0].possessionTicks;
    const aPoss = this.stats[1].possessionTicks;
    const totPoss = Math.max(1, hPoss + aPoss);
    return {
      home: { ...this.stats[0] },
      away: { ...this.stats[1] },
      totalTicks: this.tick,
      homePossessionPct: (hPoss / totPoss) * 100,
      awayPossessionPct: (aPoss / totPoss) * 100,
    };
  }

  public getFrame(): MatchFrame {
    const ownerId = this.ball.ownerIdx >= 0 ? this.players[this.ball.ownerIdx].id : null;
    return {
      tick: this.tick,
      timeSec: this.tick * SIM_DT,
      minuteDisplay: this.currentMinute(),
      half: this.half,
      phase: this.phase,
      homeAttacksRight: this.homeAttacksRight,
      ball: {
        x: this.ball.x,
        y: this.ball.y,
        z: this.ball.z,
        vx: this.ball.vx,
        vy: this.ball.vy,
        vz: this.ball.vz,
        ownerId,
      },
      players: this.players.map((p) => ({
        id: p.id,
        team: p.team,
        num: p.num,
        x: p.x,
        y: p.y,
        z: p.z,
        anchorX: p.anchorX,
        anchorY: p.anchorY,
        facing: p.facing,
        action: p.action,
        stamina: p.stamina,
        yellowCard: p.yellowCard,
        redCard: p.redCard,
        role: p.role,
      })),
      stats: this.getStatsPair(),
      offsideLineHomeX: this.offsideLineHomeX,
      offsideLineAwayX: this.offsideLineAwayX,
    };
  }

  public runToCompletion(): MatchSummary {
    while (this.phase !== 'FULL_TIME') {
      this.step();
    }
    return this.getSummary();
  }

  public getSummary(): MatchSummary {
    const spTotal = this.stats[0].setPieceGoals + this.stats[1].setPieceGoals;
    const totalGoals = this.stats[0].goals + this.stats[1].goals;
    return {
      matchSeed: this.config.seed,
      scoreHome: this.stats[0].goals,
      scoreAway: this.stats[1].goals,
      stats: this.getStatsPair(),
      xGBuckets: this.xGBuckets.map((b) => ({ ...b })),
      setPieceGoalsTotal: spTotal,
      openPlayGoalsTotal: Math.max(0, totalGoals - spTotal),
      goalMinutes: [...this.goalMinutes],
      cornerGoals: this.cornerGoals,
      fkGoals: this.fkGoals,
      penaltyGoals: this.penaltyGoals,
      throwInGoals: this.throwInGoals,
      events: this.recordEvents ? [...this.events] : [],
    };
  }
}
