export const JOB_QUEUE = Symbol('JOB_QUEUE');

export interface EnqueueOptions {
  tenantId: string | null;
  delayMs?: number;
  maxAttempts?: number;
  queue?: string;
}

export interface QueueStats {
  waiting: number;
  active: number;
  completed: number;
  failed: number;
}

export interface JobQueue {
  driver: 'mysql' | 'redis';
  enqueue(type: string, payload: Record<string, unknown>, options: EnqueueOptions): Promise<{ id: string }>;
  stats(): Promise<QueueStats>;
}
