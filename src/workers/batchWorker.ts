import { BatchAggregate, BatchShardRequest } from '../engine/types.ts';
import { executeBatchShard } from '../engine/batch.ts';

type BatchInMessage = BatchShardRequest | { type: 'CANCEL'; jobId: string };

export type BatchOutMessage =
  | { type: 'PROGRESS'; jobId: string; shardId: number; completed: number; elapsedMs: number }
  | { type: 'DONE'; jobId: string; shardId: number; aggregate: BatchAggregate }
  | { type: 'CANCELLED'; jobId: string; shardId: number };

let cancelledJobId: string | null = null;

self.onmessage = (event: MessageEvent<BatchInMessage>) => {
  const msg = event.data;
  if (msg.type === 'CANCEL') {
    cancelledJobId = msg.jobId;
    return;
  }

  cancelledJobId = null;
  const agg = executeBatchShard(
    msg,
    (completed, elapsedMs) => {
      const progressMsg: BatchOutMessage = {
        type: 'PROGRESS',
        jobId: msg.jobId,
        shardId: msg.shardId,
        completed,
        elapsedMs,
      };
      self.postMessage(progressMsg);
    },
    () => cancelledJobId === msg.jobId
  );

  if (cancelledJobId === msg.jobId) {
    const cancelMsg: BatchOutMessage = { type: 'CANCELLED', jobId: msg.jobId, shardId: msg.shardId };
    self.postMessage(cancelMsg);
    return;
  }

  const doneMsg: BatchOutMessage = {
    type: 'DONE',
    jobId: msg.jobId,
    shardId: msg.shardId,
    aggregate: agg,
  };
  self.postMessage(doneMsg);
};
