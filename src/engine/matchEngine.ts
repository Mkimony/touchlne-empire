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
import { DUTY_MODIFIERS, FORMATIONS, MENTALITY_MODIFIERS, ROLES } from './roles.ts';
import { clamp, SeededRNG, sigmoid } from './rng.ts';
import {
  addShotToXGBuckets,
  computeGoalProbability,
  computeOnTargetProbability,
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
  passGraceTicks: number;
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
  // Base decision interval (seconds) -> crisp real-life scanning & carrying without frantic pinball
  decisionMin: 1.8,
  decisionMax: 2.7,
  // Real-life football speed scaling (m/s): pace 75 => ~7.5 m/s sprint, ~5.4 m/s jog, ~4.5-6.3 m/s carry
  baseRunSpeed: 5.2,
  paceSpeedSpan: 3.0,
  carrySpeedFactor: 0.84,
  // Stamina drain in percentage points per second (scaled for real-life speed)
  baseDrainPerSec: 0.0016,
  sprintDrainBonus: 0.0044,
  pressDrainMult: 0.00046,
  // Tactical foul / card rates balanced for faster closing speed
  baseTackleAttemptProb: 0.085,
  boxTackleAttemptProb: 0.055,
  baseFoulChanceOnTackle: 0.092,
  yellowCardChanceOnFoul: 0.16,
  secondYellowRed: true,
  // Set-piece timers
  restartDelayTicks: 10,
  goalResetTicks: 18,
  // Shot willingness baseline (target ~22-28 shots/match combined)
  shootThresholdXG: 0.082,
  maxShotDist: 23.5,
  // Pass / Duel scales
  passScatterBaseRad: 0.038,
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
  private readonly mentalImage: MentalImageBuffer = createMentalImageBuffer();
  private readonly aiScratch = new GameplayAIScratch();
  private readonly aiVecOut: Vec2Out = { x: 0, y: 0 };
  private readonly ofVecOut: OFVec2 = { x: 0, y: 0 };
  private readonly ofAimOut: OFVec2 = { x: 0, y: 0 };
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
      passGraceTicks: 0,
    };

    this.initSquad(0, config.homeSquad, this.tactics[0]);
    this.initSquad(1, config.awaySquad, this.tactics[1]);
    this.setupKickOff(0);
  }

  private copyTactic(t: TeamTactic): TeamTactic {
    return { ...t, assignments: t.assignments.map((a) => ({ ...a })) };
  }

  private initSquad(teamIdx: 0 | 1, squad: Squad, tactic: TeamTactic): void {
    const slots = FORMATIONS[tactic.formation];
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
      });
    }
  }

  public applyTactic(team: TeamSide, newTactic: TeamTactic): void {
    const teamIdx = team === 'home' ? 0 : 1;
    const copied = this.copyTactic(newTactic);
    this.tactics[teamIdx] = copied;
    const squad = teamIdx === 0 ? this.config.homeSquad : this.config.awaySquad;
    const slots = FORMATIONS[copied.formation];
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

    // Update pressing assignments (closest 1-2 defenders per team when out of possession)
    this.updatePressers();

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

    // Check ball pickup / interception / GK save or claim if ball is free
    if (this.ball.passGraceTicks > 0) {
      this.ball.passGraceTicks -= 1;
    } else if (this.ball.ownerIdx < 0) {
      this.checkLooseBallControl();
    } else {
      // Check active tackle / duel against ball carrier
      this.checkDefenderTackles();
    }

    // Glue ball to carrier if still owned
    if (this.ball.ownerIdx >= 0) {
      const owner = this.players[this.ball.ownerIdx];
      const lead = 0.55;
      this.ball.x = clamp(owner.x + Math.cos(owner.facing) * lead, 0.2, PITCH_LENGTH - 0.2);
      this.ball.y = clamp(owner.y + Math.sin(owner.facing) * lead, 0.2, PITCH_WIDTH - 0.2);
      this.ball.z = 0.11;
      this.ball.vx = owner.vx;
      this.ball.vy = owner.vy;
      this.ball.vz = 0;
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
      const slots = FORMATIONS[tactic.formation];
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
    this.phaseTimer = phase === 'GOAL_RESET' ? ENGINE_TUNING.goalResetTicks : ENGINE_TUNING.restartDelayTicks;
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

    // Gentle movement toward restart shape during wait
    if (this.phase === 'CORNER' || this.phase === 'FREE_KICK_DIRECT' || this.phase === 'FREE_KICK_INDIRECT') {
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
    // Move 4-5 tallest/box-run attackers into penalty area
    const boxAttackers = [10, 9, 8, 2, 3];
    for (let k = 0; k < boxAttackers.length; k++) {
      const p = this.players[attackingTeam * 11 + boxAttackers[k]];
      if (p.redCard) continue;
      const tx = this.fromNormX(attackingTeam, isCorner ? 94 + (k % 3) * 2.1 : 88 + (k % 3) * 2.8);
      const ty = this.fromNormY(attackingTeam, HALF_WIDTH - 9 + k * 4.5);
      p.x += (tx - p.x) * 0.22;
      p.y += (ty - p.y) * 0.22;
    }
    // Rest defense holds near halfway
    const restDef = [1, 4, 5];
    for (let k = 0; k < restDef.length; k++) {
      const p = this.players[attackingTeam * 11 + restDef[k]];
      if (p.redCard) continue;
      const tx = this.fromNormX(attackingTeam, 52 + k * 2);
      const ty = this.fromNormY(attackingTeam, 22 + k * 12);
      p.x += (tx - p.x) * 0.16;
      p.y += (ty - p.y) * 0.16;
    }
    // Defending team packs box
    const gk = this.players[defendingTeam * 11];
    const gkTx = this.fromNormX(defendingTeam, 2.2);
    gk.x += (gkTx - gk.x) * 0.25;
    gk.y += (HALF_WIDTH - gk.y) * 0.25;

    for (let i = 1; i < 8; i++) {
      const d = this.players[defendingTeam * 11 + i];
      if (d.redCard) continue;
      const tx = this.fromNormX(defendingTeam, 6 + (i % 3) * 2.6);
      const ty = this.fromNormY(defendingTeam, HALF_WIDTH - 10 + i * 3.1);
      d.x += (tx - d.x) * 0.2;
      d.y += (ty - d.y) * 0.2;
    }
  }

  private stepBallPhysics(): void {
    const b = this.ball;
    const prevX = b.x;

    b.x += b.vx * SIM_DT;
    b.y += b.vy * SIM_DT;
    b.z += b.vz * SIM_DT;

    if (b.z > 0) {
      b.vz -= ENGINE_TUNING.gravity * SIM_DT;
      // Gentle air drag
      const airDamp = 1 - 0.16 * SIM_DT;
      b.vx *= airDamp;
      b.vy *= airDamp;
    } else {
      b.z = 0;
      if (b.vz < -1.8) {
        b.vz = -b.vz * 0.48; // grass bounce restitution
      } else {
        b.vz = 0;
      }
      const gDamp = Math.max(0, 1 - this.drag * SIM_DT);
      b.vx *= gDamp;
      b.vy *= gDamp;
      if (Math.hypot(b.vx, b.vy) < 0.2) {
        b.vx = 0;
        b.vy = 0;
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

    // Check endline exit (x < 0 or x > 105) -> Goal kick / Corner (shots already scored directly on trigger)
    if (b.x < 0 || b.x > PITCH_LENGTH) {
      // Only handle non-scored crossings
      const crossedLeft = b.x < 0;
      const defendingTeam: 0 | 1 = crossedLeft
        ? (this.homeAttacksRight ? 0 : 1)
        : (this.homeAttacksRight ? 1 : 0);
      const attackingTeam: 0 | 1 = defendingTeam === 0 ? 1 : 0;
      const lastTeam: 0 | 1 = b.lastTouchTeam === 1 ? 1 : 0;

      // Did ball pass inside goal frame unexpectedly while loose?
      if (Math.abs(b.y - HALF_WIDTH) < GOAL_HALF_WIDTH && b.z < 2.44 && b.isShot && prevX >= 0 && prevX <= PITCH_LENGTH) {
        // Already handled by shot resolution
      }

      if (lastTeam === defendingTeam) {
        // Corner kick
        const cx = crossedLeft ? 0.6 : PITCH_LENGTH - 0.6;
        const cy = b.y < HALF_WIDTH ? 0.6 : PITCH_WIDTH - 0.6;
        this.setupRestart('CORNER', attackingTeam, cx, cy);
      } else {
        // Goal kick
        const gx = crossedLeft ? 5.2 : PITCH_LENGTH - 5.2;
        this.setupRestart('GOAL_KICK', defendingTeam, gx, HALF_WIDTH + (b.y < HALF_WIDTH ? -4.5 : 4.5));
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

  private stepGoalkeeperOffBall(gk: SimPlayer): void {
    const t = gk.teamIdx;
    const goalX = this.fromNormX(t, 0);
    const goalY = HALF_WIDTH;
    const ballNormX = this.toNormX(t, this.ball.x);
    const bx = this.ball.x;
    const by = this.ball.y;

    // Sweeper rush / 1v1 smother when opponent breaks behind defensive line
    const oppHasBall = this.ball.ownerIdx >= 0 && this.players[this.ball.ownerIdx].teamIdx !== t;
    const sweepRange = gk.role === 'SK' ? 16 : 11.5;
    if (ballNormX < sweepRange && oppHasBall && this.isThroughOnGoal(this.players[this.ball.ownerIdx])) {
      gk.targetX = this.ball.x;
      gk.targetY = this.ball.y;
      gk.action = 'gk_rush';
      this.movePlayerToward(gk, gk.targetX, gk.targetY, true);
      return;
    }

    // Angle bisector positioning between ball and goal center
    const dx = bx - goalX;
    const dy = by - goalY;
    const distToBall = Math.max(1, Math.hypot(dx, dy));
    // Dynamic depth: 1.5m close angled shot, 5m-10m mid, up to 14m sweeper when ball high upfield
    const sweeperBonus = gk.role === 'SK' ? 3.2 : 0;
    const lineBonus = (this.tactics[t].defensiveLine - 50) * 0.05;
    const depth = clamp(1.8 + (ballNormX / PITCH_LENGTH) * 10.5 + sweeperBonus + lineBonus, 1.4, 15.5);

    const frac = clamp(depth / distToBall, 0, 0.85);
    const targetX = goalX + dx * frac;
    const targetY = clamp(goalY + dy * frac * 0.65, HALF_WIDTH - GOAL_HALF_WIDTH - 1.2, HALF_WIDTH + GOAL_HALF_WIDTH + 1.2);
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
    if (attNormX < 74) return false;
    for (let i = 1; i < 11; i++) {
      const d = this.players[defTeam * 11 + i];
      if (d.redCard) continue;
      if (this.toNormX(attacker.teamIdx, d.x) > attNormX - 1.5) return false;
    }
    return true;
  }

  private stepOutfieldOffBall(p: SimPlayer): void {
    const t = p.teamIdx;
    const tactic = this.tactics[t];
    const ment = MENTALITY_MODIFIERS[tactic.mentality];
    const slots = FORMATIONS[tactic.formation];
    const slot = slots[p.slotIndex];

    const weHaveBall =
      (this.ball.ownerIdx >= 0 && this.players[this.ball.ownerIdx].teamIdx === t) ||
      (this.ball.ownerIdx < 0 && this.ball.lastTouchTeam === t);

    const ballNormX = this.toNormX(t, this.ball.x);
    const ballNormY = this.toNormY(t, this.ball.y);
    const ballFracX = clamp(ballNormX / PITCH_LENGTH, 0, 1);

    // 1. Dynamic formation anchor shifted by ball phase, defensive line & width
    const lineShift = (tactic.defensiveLine - 50) * 0.24 + ment.lineShift * 0.72;
    const phaseShift = (ballFracX - 0.5) * (weHaveBall ? 34 : 38);
    // Out of possession: defenders stay compactly tucked behind ball protecting goal box
    const defBias = !weHaveBall ? (slot.group === 'DEF' ? -9 : slot.group === 'MID' ? -6 : -3) : 0;
    const baseAnchorNormX =
      slot.xFrac * PITCH_LENGTH +
      phaseShift +
      lineShift +
      defBias +
      p.verticalOffset * (weHaveBall ? 1.0 : 0.45);

    const widthScale = 0.70 + (tactic.width / 100) * 0.55;
    const sideSign = slot.yFrac < 0.5 ? -1 : slot.yFrac > 0.5 ? 1 : 0;
    const rawRelY = (slot.yFrac - 0.5) * PITCH_WIDTH * widthScale;
    const roleRelY = sideSign !== 0 ? rawRelY + sideSign * p.widthOffset * (weHaveBall ? 1.0 : 0.35) : rawRelY;
    // Out-of-possession compact central squeeze toward ball side (tightens further protecting own box)
    const boxProtect = !weHaveBall ? clamp((48 - ballNormX) / 32, 0, 1) : 0;
    const compactFactor = !weHaveBall ? (0.78 - boxProtect * (slot.group === 'DEF' ? 0.4 : 0.28)) : 1.0;
    const ballPullY = (ballNormY - HALF_WIDTH) * (weHaveBall ? 0.18 : 0.38 + boxProtect * 0.28);

    let targetNormX = clamp(baseAnchorNormX + (slot.group === 'DEF' ? boxProtect * 1.8 : 0), 6, PITCH_LENGTH - 5);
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
    const triggerRadius = (10 + pressFrac * 28) * p.pressMult;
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

    if (counterPressNow && owner) {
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
      if (distToBall < triggerRadius || (ballNormX < 38 && distToBall < 22)) {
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
            0.9,
            this.ofVecOut
          );
          finalX = this.ofVecOut.x;
          finalY = this.ofVecOut.y;
        } else {
          finalX = this.ball.x;
          finalY = this.ball.y;
        }
        sprint = distToBall > 2.8 && effPress > 36;
      }
    } else if (isSecondaryPresser) {
      const distToBall = Math.hypot(this.ball.x - p.x, this.ball.y - p.y);
      if (distToBall < triggerRadius * 0.92 || (ballNormX < 34 && distToBall < 18)) {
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
            2.6,
            this.ofVecOut
          );
          finalX = this.ofVecOut.x;
          finalY = this.ofVecOut.y;
        } else {
          const ownGoalX = this.fromNormX(t, 0);
          const toGoalX = ownGoalX - this.ball.x;
          const toGoalY = HALF_WIDTH - this.ball.y;
          const gLen = Math.hypot(toGoalX, toGoalY) || 1;
          finalX = clamp(this.ball.x + (toGoalX / gLen) * 2.2, 2, PITCH_LENGTH - 2);
          finalY = clamp(this.ball.y + (toGoalY / gLen) * 2.2, 2, PITCH_WIDTH - 2);
        }
        sprint = distToBall > 4.0 && effPress > 46;
      }
    } else if (!weHaveBall && effPress > 28) {
      // Teammate block compression toward the ball zone
      const squeeze = clamp((pressFrac - 0.25) * 0.42, 0, 0.32);
      finalX += (this.ball.x - finalX) * squeeze * (slot.group === 'DEF' ? 0.55 : 0.9);
      finalY += (this.ball.y - finalY) * squeeze;

      // High-block step up when opponent builds in their own half
      if (effPress > 52 && ballNormX > 48) {
        const stepUp = (effPress - 50) * 0.14;
        finalX = this.fromNormX(t, clamp(this.toNormX(t, finalX) + stepUp, 6, PITCH_LENGTH - 8));
      }

      // Cover nearby opponent passing options so the whole team presses lanes together
      const oppIdx: 0 | 1 = t === 0 ? 1 : 0;
      const oppStart = oppIdx * 11;
      let markIdx = -1;
      let bestMarkDist = 11.5;
      for (let oi = 1; oi < 11; oi++) {
        const o = this.players[oppStart + oi];
        if (o.redCard || this.ball.ownerIdx === o.index) continue;
        if (Math.abs(o.x - anchorWorldX) > bestMarkDist || Math.abs(o.y - anchorWorldY) > bestMarkDist) continue;
        const dToBall = Math.hypot(o.x - this.ball.x, o.y - this.ball.y);
        if (dToBall < 3.5 || dToBall > 26) continue;
        const dToAnchor = Math.hypot(o.x - anchorWorldX, o.y - anchorWorldY);
        if (dToAnchor < bestMarkDist) {
          bestMarkDist = dToAnchor;
          markIdx = o.index;
        }
      }
      if (markIdx >= 0) {
        const o = this.players[markIdx];
        const shade = clamp(0.28 + pressFrac * 0.34, 0.28, 0.62);
        const shadeX = o.x + (this.ball.x - o.x) * (0.28 + (1 - pressFrac) * 0.12);
        const shadeY = o.y + (this.ball.y - o.y) * (0.28 + (1 - pressFrac) * 0.12);
        finalX = finalX + (shadeX - finalX) * shade;
        finalY = finalY + (shadeY - finalY) * shade;
        sprint = Math.hypot(finalX - p.x, finalY - p.y) > 7.5 && effPress > 64;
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

    // 5. Light teammate separation so dots never stack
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
      if (dSq > 0.01 && dSq < 18) {
        const d = Math.sqrt(dSq);
        const push = (4.24 - d) * 0.65;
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
    const speedLimit = (sprint ? maxSpeed : maxSpeed * 0.72) * (isCarrying ? ENGINE_TUNING.carrySpeedFactor : 1);

    if (dist < 0.25) {
      p.vx *= 0.5;
      p.vy *= 0.5;
      if (p.actionTimer <= 0 && !p.isGK) p.action = 'idle';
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
        p.action = sprint ? 'sprint' : 'run';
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

    // React quickly when pressed or staring down an open shot in front of goal
    const pressure = this.computePressure(p);
    if (pressure > 0.65 && p.decisionTimer > 0.48) {
      p.decisionTimer = 0.48;
    }

    const oppIdx: 0 | 1 = t === 0 ? 1 : 0;
    const { dist: shotDist, angle: shotAngle } = computeShotGeometry(nx, ny);
    const defendersInCone = this.countDefendersInShotCone(t, nx, ny);
    const isOneOnOne = this.isThroughOnGoal(p);
    const hasImmediateShot =
      (isOneOnOne && shotDist < 13.5) ||
      (shotDist < 9.8 && shotAngle > 0.36 && defendersInCone === 0);
    if (hasImmediateShot && p.decisionTimer > 0.28) {
      p.decisionTimer = 0.28;
    }

    // GameplayFootball force-field dribble steering:
    // Repels nearest 5 predicted opponents + sidelines/endlines, attracts toward goal (pulled inward near backline).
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

    // Always keep carrying smoothly (zero freezing!): advance up to box edge (nx < 83),
    // and near/inside the box glide laterally to create shooting/cutback angles instead of
    // marching blindly into the 6-yard box on every possession.
    let vxDir = this.aiVecOut.x;
    let vyDir = this.aiVecOut.y;
    const attackDir = this.teamAttacksRight(t) ? 1 : -1;
    if (nx >= 83 && !isOneOnOne) {
      // Remove excessive forward charge into goalkeeper; keep drifting/shielding smoothly
      const fwdDot = vxDir * attackDir;
      if (fwdDot > 0.15) {
        vxDir -= attackDir * (fwdDot - 0.15);
      }
      const nLen = Math.hypot(vxDir, vyDir);
      if (nLen > 1e-4) {
        vxDir /= nLen;
        vyDir /= nLen;
      } else {
        vxDir = 0;
        vyDir = ny < HALF_WIDTH ? 1 : -1;
      }
    }
    const carryLen = nx < 83 || isOneOnOne ? 4.0 : 2.2;
    const carryX = clamp(p.x + vxDir * carryLen, 1.5, PITCH_LENGTH - 1.5);
    const carryY = clamp(p.y + vyDir * carryLen, 1.5, PITCH_WIDTH - 1.5);
    p.action = 'carry';
    const openSpaceSprint = pressure < 0.22 && nx < 80;
    this.movePlayerToward(p, carryX, carryY, openSpaceSprint);

    p.decisionTimer -= SIM_DT;
    if (p.decisionTimer > 0) return;

    // Reset decision timer modulated by Decisions & Composure
    const ment = MENTALITY_MODIFIERS[this.tactics[t].mentality];
    const tempoScale = 1.18 - clamp(this.tactics[t].tempo + ment.tempoShift, 0, 100) * 0.0046;
    const mindScale = 1.12 - (p.attrs.decisions + p.attrs.composure) * 0.002;
    p.decisionTimer = clamp(
      this.rng.range(ENGINE_TUNING.decisionMin, ENGINE_TUNING.decisionMax) * tempoScale * mindScale,
      0.85,
      3.0
    );

    this.chooseAndExecuteBallAction(p, nx, ny);
  }

  /**
   * Core Utility AI for ball-carrier decision making.
   * Evaluates 7 candidate actions and selects via temperature-weighted softmax.
   */
  private chooseAndExecuteBallAction(p: SimPlayer, nx: number, ny: number): void {
    const t = p.teamIdx;
    const oppIdx: 0 | 1 = t === 0 ? 1 : 0;
    const tactic = this.tactics[t];
    const ment = MENTALITY_MODIFIERS[tactic.mentality];
    const dirFrac = tactic.passingDirectness / 100; // 0 short, 1 direct

    const { dist: shotDist, angle: shotAngle } = computeShotGeometry(nx, ny);
    const pressure = this.computePressure(p);
    const defendersInCone = this.countDefendersInShotCone(t, nx, ny);
    const isOneOnOne = this.isThroughOnGoal(p);

    // 1. Short/Safe Pass candidate
    const shortTarget = this.findBestPassTarget(p, 5, 23, false, false);
    // 2. Through Ball candidate
    const throughTarget = this.findBestPassTarget(p, 10, 44, true, false);
    // 3. Long/Switch Ball candidate
    const longTarget = this.findBestPassTarget(p, 26, 62, false, true);
    // 4. Cross / Cutback candidate
    const canCross = nx > 78 && Math.abs(ny - HALF_WIDTH) > 14.5;
    const crossTarget = canCross ? this.findCrossTarget(p) : null;

    // 0: shortPass, 1: throughBall, 2: longBall, 3: cross, 4: dribble, 5: shoot, 6: clear
    const w = this.actionWeights;
    w[0] = 0; w[1] = 0; w[2] = 0; w[3] = 0; w[4] = 0; w[5] = 0; w[6] = 0;

    // Count local opponent overload around carrier (triggers smart switch-of-play escape valve!)
    const localOppCount = this.countNearbyOpponents(p.x, p.y, oppIdx, 15.5);
    const isOverloaded = localOppCount >= 3;
    const visionFrac = p.attrs.vision / 100;
    const decisionFrac = p.attrs.decisions / 100;
    const composureFrac = p.attrs.composure / 100;

    if (shortTarget.idx >= 0) {
      w[0] = shortTarget.score * (1.85 - dirFrac * 0.95) * (0.95 + p.attrs.passing * 0.004);
      // Slight urgency boost to escape tight double/triple teams with a quick layoff
      if (isOverloaded && pressure > 0.45) w[0] *= 1.18;
    }
    if (throughTarget.idx >= 0) {
      w[1] = throughTarget.score * (0.34 + dirFrac * 0.42) * p.throughBallBias * ment.risk * (0.72 + visionFrac * 0.55);
      // Reward progressive splitting passes when vision is high
      if (nx > 48 && nx < 84) w[1] *= 0.92 + visionFrac * 0.25;
    }
    if (longTarget.idx >= 0) {
      w[2] = longTarget.score * (0.12 + dirFrac * 0.95) * p.longBallBias * (0.7 + p.attrs.passing * 0.005);
      // Overload switch-of-play bonus: smarter players swing it away from crowded press zones
      const switchDistY = Math.abs(this.players[longTarget.idx].y - p.y);
      if (isOverloaded && switchDistY > 20) {
        w[2] *= 1.25 + visionFrac * 0.55;
      }
    }
    if (crossTarget && crossTarget.idx >= 0) {
      w[3] = (0.38 + crossTarget.boxAttackers * 0.16) * p.crossBias * (0.7 + p.attrs.crossing * 0.005);
    }

    // Dribble / Carry utility: strongly drive into open space instead of lazily passing backwards
    const corridorSpace = this.computeForwardCorridorSpace(p);
    const openSpaceAhead = corridorSpace > 7.5 && pressure < 0.5 && nx < 82 && !isOneOnOne;
    w[4] =
      (0.5 + clamp(corridorSpace / 15, 0, 1.2) + (openSpaceAhead ? 0.55 : 0)) *
      p.dribbleBias *
      (0.76 + p.attrs.dribbling * 0.005) *
      (shotDist < 15 ? 0.35 : 1.0);
    // Avoid dribbling head-first into a 3-man trap
    if (isOverloaded && corridorSpace < 7.0) {
      w[4] *= 0.52;
    }

    // Discourage unpressured backward short passes when there is open grass ahead to carry into
    if (shortTarget.idx >= 0) {
      const shortGain = this.toNormX(t, this.players[shortTarget.idx].x) - nx;
      if (shortGain < -2 && openSpaceAhead) {
        w[0] *= 0.34;
      } else if (shortGain < -3 && pressure < 0.48) {
        w[0] *= 0.6;
      }
    }

    // Shoot decisively on clean chances right in front of goal (no passing away tap-ins or clear 1v1s)
    const mustShoot =
      (isOneOnOne && shotDist < 13.5) ||
      (shotDist < 9.8 && shotAngle > 0.36 && defendersInCone === 0);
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
      this.executeShot(p, isOneOnOne ? 'one_on_one' : 'open_play', false);
      return;
    }

    // Shoot utility: decisively finish clean looks in front of goal; square the ball if blocked & teammate has better xG
    const clearInFront = shotDist < 11.4 && shotAngle > 0.36 && defendersInCone === 0;
    if (shotDist <= ENGINE_TUNING.maxShotDist) {
      const rawXG = computeRawXG(shotDist, shotAngle, defendersInCone, pressure, isOneOnOne ? 'one_on_one' : 'open_play');
      // Smart cutback check: if our shot lane is partially blocked, prefer squaring to an unblocked box teammate
      if (defendersInCone >= 1 && shortTarget.idx >= 0 && shotDist < 18.5) {
        const tm = this.players[shortTarget.idx];
        const tnx = this.toNormX(t, tm.x);
        const tny = this.toNormY(t, tm.y);
        if (tnx > 84 && Math.abs(tny - HALF_WIDTH) < 16) {
          const tmGeom = computeShotGeometry(tnx, tny);
          const tmDef = this.countDefendersInShotCone(t, tnx, tny);
          const tmXG = computeRawXG(tmGeom.dist, tmGeom.angle, tmDef, 0.25, 'open_play');
          if (tmXG > rawXG * 1.45 && tmDef === 0) {
            w[0] *= 1.38 + visionFrac * 0.32;
          }
        }
      }
      if (rawXG >= ENGINE_TUNING.shootThresholdXG || isOneOnOne || clearInFront) {
        const longRangeBias = shotDist > 18.5 ? 0.36 + p.attrs.longShots * 0.004 : 1.0;
        const finishSkill = 0.8 + (p.attrs.finishing + p.attrs.composure) * 0.003;
        w[5] = (Math.pow(Math.max(rawXG, 0.048), 0.56) * 2.05) * p.shootBias * ment.shoot * longRangeBias * finishSkill;
        if (isOneOnOne) {
          w[5] *= 2.4;
          w[0] *= 0.25;
          w[2] *= 0.08;
        }
        if (clearInFront) {
          w[5] = Math.max(w[5], 3.1);
          w[0] *= 0.25;
          w[1] *= 0.14;
          w[2] *= 0.06;
        }
      }
    }

    // Clearance / Recycle under heavy pressure inside defensive third (low composure panics faster!)
    if (nx < 32 && pressure > 0.58) {
      const panicMult = 1.25 - composureFrac * 0.55;
      w[6] = (0.48 + pressure * 1.1) * panicMult;
    }

    // Softmax selection (sharper separation driven by Decisions + Composure so smart players pick optimal plays)
    const temp = clamp(0.88 - (decisionFrac * 0.34 + composureFrac * 0.26), 0.26, 0.86);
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
        this.executePass(p, this.players[shortTarget.idx], false, false);
        break;
      case 1:
        this.executePass(p, this.players[throughTarget.idx], true, false);
        break;
      case 2:
        this.executePass(p, this.players[longTarget.idx], false, true);
        break;
      case 3:
        if (crossTarget && crossTarget.idx >= 0) this.executeCross(p, this.players[crossTarget.idx]);
        else this.executePass(p, this.players[shortTarget.idx >= 0 ? shortTarget.idx : (t * 11 + 6)], false, false);
        break;
      case 4:
        this.executeDribbleBurst(p, oppIdx);
        break;
      case 5:
        this.executeShot(p, isOneOnOne ? 'one_on_one' : 'open_play', false);
        break;
      default:
        this.executeClearance(p);
        break;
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

      if (isThrough && gain < 4) continue;
      if (isLong && gain < -4 && Math.abs(m.y - passer.y) < 18) continue;

      // Avoid passing blatantly offside
      const oppLineWorld = t === 0 ? this.offsideLineAwayX : this.offsideLineHomeX;
      const oppLineNorm = this.toNormX(t, oppLineWorld);
      if (mNormX > HALF_LENGTH && mNormX > oppLineNorm + 0.5 && mNormX > pNormX + 0.5) {
        if (!this.rng.chance(0.05)) continue;
      }

      // GameplayFootball expanding threat-cone passing odds using MentalImage reaction-delay snapshot
      const gpfOdds = calculatePassingOdds(this.mentalImage.delayed, passer.index, m.index, oppIdx * 11);
      const baseOpen = this.computePassLaneOpenness(passer.x, passer.y, m.x, m.y, oppIdx);
      const laneOpen = gpfOdds * 0.72 + baseOpen * 0.28;
      const receiverSpace = this.computeMinOpponentDist(m.x, m.y, oppIdx);
      const passerPressure = this.computePressure(passer);
      const teamPhase = classifyTeamPhase(
        true,
        pNormX,
        this.tick,
        this.lastTurnoverTick,
        this.lastTurnoverWinnerTeam,
        t
      );
      const passerGroup = FORMATIONS[this.tactics[t].formation][passer.slotIndex].group;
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

      let score =
        laneOpen * 1.48 +
        clamp(receiverSpace / 9, 0, 0.95) +
        ofBonus +
        flankSwitch +
        runwayBonus +
        threatBonus +
        dangerPenalty +
        giveAndGoBonus;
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
        score += 0.32 + nearLine * 0.8 + gain * 0.02;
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
      leadX = target.x + target.vx * 0.3;
      leadY = target.y + target.vy * 0.25;
    }
    const dist = Math.hypot(leadX - passer.x, leadY - passer.y);

    // Angular scatter increases with pressure, fatigue, and distance, drops with Passing & Technique
    const skill = (passer.attrs.passing + passer.attrs.technique * 0.6 + passer.attrs.composure * 0.4) / 2;
    const fatigueErr = stamFrac < 0.6 ? (0.6 - stamFrac) * 0.14 : 0;
    const scatter =
      ENGINE_TUNING.passScatterBaseRad *
      (1.38 - skill * 0.0085) *
      (1 + pressure * 0.9 + (isThrough ? 0.42 : 0) + (isLong ? 0.32 : 0)) +
      fatigueErr;

    const angle = Math.atan2(leadY - passer.y, leadX - passer.x) + this.rng.gaussian() * scatter;
    const speed = isLong
      ? clamp(17.5 + dist * 0.28, 18.0, 26.5)
      : isThrough
        ? clamp(15.0 + dist * 0.34, 16.0, 24.0)
        : clamp(13.2 + dist * 0.42, 14.0, 22.5);
    const vz = isLong ? clamp(dist * 0.11, 2.2, 5.4) : isThrough ? 0.35 : 0.08;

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
    const burst = 5.4 + (p.attrs.pace / 100) * 2.1;
    p.facing = dir;
    p.vx = Math.cos(dir) * burst;
    p.vy = Math.sin(dir) * burst;
    this.stats[p.teamIdx].dribblesAttempted += 1;
    if (oppDist > 2.8) this.stats[p.teamIdx].dribblesWon += 1;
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

    const goLong = isGoalKick
      ? this.rng.chance(0.28 + dirFrac * 0.55 + (nearestOpp < 18 ? 0.2 : 0))
      : this.rng.chance(0.18 + dirFrac * 0.55 + (nearestOpp < 10 ? 0.3 : 0));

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

  private executeShot(shooter: SimPlayer, situation: ShotSituation, isSetPiece: boolean): void {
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

    const s = this.stats[t];
    s.shots += 1;
    s.xG += rawXG;
    s.shotDistSum += dist;

    // Block check (wall for direct FK, defenders in cone for open play)
    const blockProb =
      situation === 'penalty'
        ? 0
        : situation === 'direct_fk'
          ? 0.26
          : clamp(defendersInCone * 0.16 + pressure * 0.12, 0, 0.48);

    if (this.rng.chance(blockProb)) {
      s.shotsBlocked += 1;
      addShotToXGBuckets(this.xGBuckets, rawXG, false);
      this.emitEvent('SHOT_BLOCKED', t, shooter.x, shooter.y, 0.4, shooter.index, rawXG, situation, isSetPiece);
      // Deflect loose ball in front of shooter
      const defX = this.fromNormX(t, nx + this.rng.range(-2, 3));
      const defY = clamp(shooter.y + this.rng.range(-5, 5), 2, PITCH_WIDTH - 2);
      this.kickBallToward(shooter, defX, defY, 7.5, 0.8, false, false, 'none');
      shooter.pickupCooldown = 0.5;
      shooter.action = 'shoot';
      shooter.actionTimer = 0.45;
      return;
    }

    // Stage 2: Duel outcome given shooter vs keeper composites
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

    const goalProb = computeGoalProbability(
      rawXG,
      shooterComp,
      keeperComp,
      shooter.stamina / 100,
      t === 0,
      this.homeAdvantage
    );
    const onTargetProb = computeOnTargetProbability(dist, shooterComp, pressure, situation, goalProb);

    const isGoal = this.rng.chance(goalProb);
    const isOnTarget = isGoal || this.rng.chance(onTargetProb);

    addShotToXGBuckets(this.xGBuckets, rawXG, isGoal);
    shooter.action = 'shoot';
    shooter.actionTimer = 0.5;
    shooter.pickupCooldown = 0.8;

    const goalWorldX = this.fromNormX(t, PITCH_LENGTH);
    const cornerSign = this.rng.chance(0.5) ? 1 : -1;

    if (isGoal) {
      s.shotsOnTarget += 1;
      s.goals += 1;
      if (this.currentMinute() >= 75) s.lateGoals += 1;

      const spOrigin = isSetPiece
        ? (situation === 'penalty' ? 'penalty' : 'fk')
        : this.lastGoalSetPieceWindow > 0
          ? this.ball.setPieceOrigin
          : 'none';

      const fromSetPiece = isSetPiece || spOrigin !== 'none';
      if (fromSetPiece) {
        s.setPieceGoals += 1;
        if (spOrigin === 'corner') this.cornerGoals += 1;
        else if (spOrigin === 'fk') this.fkGoals += 1;
        else if (spOrigin === 'penalty') this.penaltyGoals += 1;
        else if (spOrigin === 'throw_in') this.throwInGoals += 1;
      }

      this.goalMinutes.push(this.currentMinute());
      this.emitEvent('GOAL', t, shooter.x, shooter.y, 0.9, shooter.index, rawXG, situation, fromSetPiece);

      // Animate brief ball trajectory into net then reset kick-off
      this.ball.x = goalWorldX;
      this.ball.y = HALF_WIDTH + cornerSign * this.rng.range(0.6, 2.9);
      this.ball.z = this.rng.range(0.3, 1.9);
      this.ball.vx = 0;
      this.ball.vy = 0;
      this.ball.vz = 0;
      this.pendingKickOffTeam = oppIdx;
      this.setupRestart('GOAL_RESET', oppIdx, HALF_LENGTH, HALF_WIDTH);
      return;
    }

    if (isOnTarget) {
      s.shotsOnTarget += 1;
      this.stats[oppIdx].saves += 1;
      gk.action = 'gk_dive';
      gk.actionTimer = 0.6;
      this.emitEvent('SHOT_SAVED', t, shooter.x, shooter.y, 1.0, shooter.index, rawXG, situation, isSetPiece);

      // Catch vs directional parry rebound vector
      const catchProb = situation === 'penalty' ? 0.25 : clamp(0.40 + (gk.attrs.handling - 50) * 0.006, 0.20, 0.68);
      if (this.rng.chance(catchProb)) {
        this.ball.ownerIdx = gk.index;
        this.ball.lastTouchTeam = oppIdx;
        this.ball.lastTouchPlayer = gk.index;
        gk.decisionTimer = 0.8;
        this.ball.setPieceOrigin = 'none';
      } else {
        // Parry wide toward corner or live rebound
        const parryToCorner = this.rng.chance(0.68);
        if (parryToCorner) {
          const cx = this.fromNormX(t, PITCH_LENGTH - 0.6);
          const cy = cornerSign > 0 ? PITCH_WIDTH - 0.6 : 0.6;
          this.setupRestart('CORNER', t, cx, cy);
        } else {
          const rx = this.fromNormX(t, PITCH_LENGTH - this.rng.range(6, 13));
          const ry = HALF_WIDTH + cornerSign * this.rng.range(5, 13);
          this.ball.x = this.fromNormX(t, PITCH_LENGTH - 1.5);
          this.ball.y = HALF_WIDTH + cornerSign * 1.8;
          this.ball.ownerIdx = -1;
          this.ball.lastTouchTeam = oppIdx;
          this.kickBallWithVector(gk, (rx - this.ball.x) * 1.4, (ry - this.ball.y) * 1.4, 0.8, false, false, 'none');
        }
      }
      return;
    }

    // Off-target miss -> Goal Kick
    s.shotsOffTarget += 1;
    this.emitEvent('SHOT_MISSED', t, shooter.x, shooter.y, 2.2, shooter.index, rawXG, situation, isSetPiece);
    const gx = this.fromNormX(oppIdx, 5.2);
    this.setupRestart('GOAL_KICK', oppIdx, gx, HALF_WIDTH + cornerSign * 4.5);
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

    let bestIdx = -1;
    let bestDist = 1.65;
    let bestScore = -1;

    for (let i = 0; i < 22; i++) {
      const p = this.players[i];
      if (p.redCard || p.pickupCooldown > 0) continue;
      const isFriendlyTarget = b.lastTouchTeam === p.teamIdx && (b.passTargetIdx === i || b.lastTouchPlayer !== i);
      // Intended / friendly receivers trap wider than opponents can intercept fast passes
      const reach = p.isGK && b.z > 1.2
        ? 2.45
        : b.z > 1.1
          ? 1.75
          : isFriendlyTarget
            ? 1.75
            : 0.92;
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
      ? 1.25
      : inPrimeShotZone
        ? this.rng.range(0.42, 0.78)
        : this.rng.range(1.35, 2.35);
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
      const reach = d.isGK ? 2.1 : 1.72;
      if (dist > reach) continue;

      // Defenders lunge far less recklessly inside own penalty box
      const carrierNormX = this.toNormX(t, carrier.x);
      const carrierNormY = this.toNormY(t, carrier.y);
      const inBox = carrierNormX >= PITCH_LENGTH - PENALTY_BOX_LENGTH && Math.abs(carrierNormY - HALF_WIDTH) <= PENALTY_BOX_WIDTH / 2;
      const attemptProb = inBox ? ENGINE_TUNING.boxTackleAttemptProb : ENGINE_TUNING.baseTackleAttemptProb;
      if (!this.rng.chance(attemptProb)) continue;

      this.stats[oppIdx].tacklesAttempted += 1;
      d.action = d.isGK ? 'gk_rush' : 'tackle';
      d.actionTimer = 0.45;
      // Turn & lunge physically into the challenge
      const lungeAngle = Math.atan2(carrier.y - d.y, carrier.x - d.x);
      d.facing = lungeAngle;
      d.vx = d.vx * 0.45 + Math.cos(lungeAngle) * 3.8;
      d.vy = d.vy * 0.45 + Math.sin(lungeAngle) * 3.8;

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
      const foulProb = ENGINE_TUNING.baseFoulChanceOnTackle * pressAgg * (d.isGK ? 0.25 : inBox ? 0.045 : 1.0);
      if (this.rng.chance(foulProb)) {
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
        carrier.pickupCooldown = 0.85;
        d.decisionTimer = 0.35;
        return;
      } else {
        d.pickupCooldown = 0.78;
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
      if (perp < 1.3 + t * 1.9) count += 1;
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
