import { MatchConfig, MatchFrame, MatchSummary, TeamSide, TeamTactic } from '../engine/types.ts';
import { MatchSimulation } from '../engine/matchEngine.ts';

type LiveInMessage =
  | { type: 'INIT'; config: MatchConfig; autoStart?: boolean; speed?: number }
  | { type: 'PLAY' }
  | { type: 'PAUSE' }
  | { type: 'SET_SPEED'; speed: number }
  | { type: 'STEP_ONE' }
  | { type: 'INSTANT_FINISH' }
  | { type: 'UPDATE_TACTIC'; team: TeamSide; tactic: TeamTactic };

export type LiveOutMessage =
  | { type: 'FRAME'; frame: MatchFrame; isRunning: boolean; speed: number }
  | { type: 'FINISHED'; frame: MatchFrame; summary: MatchSummary };

let sim: MatchSimulation | null = null;
let running = false;
let speed = 1; // 1x = 10 ticks/sec (real-time), 2x = 20, 4x = 40, etc.
let timerId: ReturnType<typeof setInterval> | null = null;
let accumulator = 0;
let lastTickWall = 0;
const INTERVAL_MS = 25; // tight poll so 10Hz ticks arrive promptly; only emit when tick advances

function stopLoop(): void {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
  running = false;
}

function sendFrame(): void {
  if (!sim) return;
  const msg: LiveOutMessage = {
    type: 'FRAME',
    frame: sim.getFrame(),
    isRunning: running,
    speed,
  };
  self.postMessage(msg);
}

function sendFinished(): void {
  if (!sim) return;
  const msg: LiveOutMessage = {
    type: 'FINISHED',
    frame: sim.getFrame(),
    summary: sim.getSummary(),
  };
  self.postMessage(msg);
}

function startLoop(): void {
  if (!sim || sim.isFinished() || running) return;
  running = true;
  lastTickWall = performance.now();
  accumulator = 0;
  timerId = setInterval(() => {
    if (!sim || !running) {
      stopLoop();
      return;
    }
    const now = performance.now();
    const dtSec = Math.min(0.25, (now - lastTickWall) / 1000);
    lastTickWall = now;

    // 1x = 10 simulation ticks per real second
    accumulator += dtSec * 10 * speed;
    let steps = Math.floor(accumulator);
    accumulator -= steps;
    // Cap per-interval work to keep live updates silky even at 16x
    if (steps > 400) steps = 400;

    for (let i = 0; i < steps; i++) {
      sim.step();
      if (sim.isFinished()) {
        stopLoop();
        sendFinished();
        return;
      }
    }
    if (steps > 0) {
      sendFrame();
    }
  }, INTERVAL_MS);
}

self.onmessage = (event: MessageEvent<LiveInMessage>) => {
  const msg = event.data;
  switch (msg.type) {
    case 'INIT':
      stopLoop();
      sim = new MatchSimulation(msg.config, { recordEvents: true });
      speed = msg.speed ?? 2;
      sendFrame();
      if (msg.autoStart) startLoop();
      break;
    case 'PLAY':
      startLoop();
      sendFrame();
      break;
    case 'PAUSE':
      stopLoop();
      sendFrame();
      break;
    case 'SET_SPEED':
      speed = msg.speed;
      sendFrame();
      break;
    case 'STEP_ONE':
      if (!sim || sim.isFinished()) return;
      stopLoop();
      sim.step();
      if (sim.isFinished()) sendFinished();
      else sendFrame();
      break;
    case 'INSTANT_FINISH':
      if (!sim) return;
      stopLoop();
      sim.runToCompletion();
      sendFinished();
      break;
    case 'UPDATE_TACTIC':
      if (!sim) return;
      sim.applyTactic(msg.team, msg.tactic);
      sendFrame();
      break;
  }
};
