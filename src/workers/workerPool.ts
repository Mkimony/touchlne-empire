import {
  BatchAggregate,
  BatchShardRequest,
  PitchCondition,
  Squad,
  TeamTactic,
} from '../engine/types.ts';
import { createEmptyAggregate, mergeAggregates } from '../engine/batch.ts';
import type { BatchOutMessage } from './batchWorker.ts';

export interface PoolRunOptions {
  totalMatches: number;
  seedStart: number;
  swapHomeAway: boolean;
  homeAdvantage: boolean;
  pitchCondition: PitchCondition;
  homeSquad: Squad;
  awaySquad: Squad;
  homeTactic: TeamTactic;
  awayTactic: TeamTactic;
  onProgress?: (info: { completed: number; total: number; elapsedMs: number; workersUsed: number }) => void;
}

export class BatchWorkerPool {
  private readonly workers: Worker[] = [];
  private readonly maxWorkers: number;
  private activeJobId: string | null = null;
  private jobCounter = 0;

  constructor(maxWorkers?: number) {
    const cores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
    this.maxWorkers = maxWorkers ?? Math.max(2, Math.min(8, cores));
  }

  public getPoolSize(): number {
    return this.maxWorkers;
  }

  private ensureWorkers(count: number): void {
    while (this.workers.length < count) {
      const worker = new Worker(new URL('./batchWorker.ts', import.meta.url), { type: 'module' });
      this.workers.push(worker);
    }
  }

  public cancel(): void {
    if (!this.activeJobId) return;
    const jobId = this.activeJobId;
    this.activeJobId = null;
    for (const w of this.workers) {
      w.postMessage({ type: 'CANCEL', jobId });
    }
  }

  public runBatch(opts: PoolRunOptions): Promise<BatchAggregate | null> {
    this.cancel();
    const jobId = `job-${++this.jobCounter}-${Date.now()}`;
    this.activeJobId = jobId;

    const workerCount = Math.min(this.maxWorkers, Math.max(1, Math.min(opts.totalMatches, this.maxWorkers)));
    this.ensureWorkers(workerCount);

    const baseSize = Math.floor(opts.totalMatches / workerCount);
    let remainder = opts.totalMatches % workerCount;
    let cursorSeed = opts.seedStart;
    const wallStart = performance.now();

    const completedByShard = new Array<number>(workerCount).fill(0);
    const doneAggs: BatchAggregate[] = [];
    let settled = false;

    return new Promise((resolve) => {
      const finish = (result: BatchAggregate | null) => {
        if (settled) return;
        settled = true;
        if (this.activeJobId === jobId) this.activeJobId = null;
        for (let i = 0; i < workerCount; i++) {
          this.workers[i].onmessage = null;
        }
        resolve(result);
      };

      let finishedCount = 0;

      for (let shardId = 0; shardId < workerCount; shardId++) {
        const count = baseSize + (remainder > 0 ? 1 : 0);
        if (remainder > 0) remainder -= 1;
        const seedStart = cursorSeed;
        cursorSeed += count;

        const w = this.workers[shardId];
        w.onmessage = (event: MessageEvent<BatchOutMessage>) => {
          const msg = event.data;
          if (msg.jobId !== jobId) return;

          if (msg.type === 'PROGRESS') {
            completedByShard[msg.shardId] = msg.completed;
            const totalCompleted = completedByShard.reduce((a, b) => a + b, 0);
            opts.onProgress?.({
              completed: totalCompleted,
              total: opts.totalMatches,
              elapsedMs: performance.now() - wallStart,
              workersUsed: workerCount,
            });
          } else if (msg.type === 'CANCELLED') {
            finish(null);
          } else if (msg.type === 'DONE') {
            completedByShard[msg.shardId] = count;
            doneAggs.push(msg.aggregate);
            finishedCount += 1;

            const totalCompleted = completedByShard.reduce((a, b) => a + b, 0);
            opts.onProgress?.({
              completed: totalCompleted,
              total: opts.totalMatches,
              elapsedMs: performance.now() - wallStart,
              workersUsed: workerCount,
            });

            if (finishedCount === workerCount) {
              let merged = createEmptyAggregate();
              for (const agg of doneAggs) {
                merged = mergeAggregates(merged, agg);
              }
              merged.elapsedMs = performance.now() - wallStart;
              finish(merged);
            }
          }
        };

        const req: BatchShardRequest = {
          type: 'RUN_SHARD',
          jobId,
          shardId,
          seedStart,
          count,
          swapHomeAway: opts.swapHomeAway,
          homeAdvantage: opts.homeAdvantage,
          pitchCondition: opts.pitchCondition,
          homeSquad: opts.homeSquad,
          awaySquad: opts.awaySquad,
          homeTactic: opts.homeTactic,
          awayTactic: opts.awayTactic,
          progressEvery: Math.max(1, Math.min(10, Math.floor(count / 8) || 1)),
        };
        w.postMessage(req);
      }
    });
  }

  public dispose(): void {
    this.cancel();
    for (const w of this.workers) {
      w.terminate();
    }
    this.workers.length = 0;
  }
}
