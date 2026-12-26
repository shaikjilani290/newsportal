import { workerConfig } from './config';
import { claimJob, completeJob, failJob, recoverStuckJobs, pool } from './db';
import { processEpaper, revalidate } from './handlers/epaper';
import { processInvoice } from './handlers/invoice';

const running = new Set<Promise<void>>();
let stopping = false;

async function handle(job: Awaited<ReturnType<typeof claimJob>>): Promise<void> {
  if (!job) return;
  try {
    let result: Record<string, unknown> = {};
    if (job.type === 'epaper.process') result = await processEpaper(job.payload ?? {});
    else if (job.type === 'invoice.generate') result = await processInvoice(job.payload ?? {});
    else if (job.type === 'revalidate') { await revalidate(Array.isArray((job.payload as { tags?: string[] } | null)?.tags) ? (job.payload as { tags: string[] }).tags : []); result = { ok: true, skipped: true, reason: 'pages are rendered dynamically' }; }
    else throw new Error('Unknown job type: ' + job.type);
    await completeJob(job.id, result);
  } catch (error) {
    const status = await failJob(job, error);
    console.error('[worker] ' + job.type + ' ' + job.id + ' ' + status + ': ' + (error instanceof Error ? error.message : String(error)));
  }
}

async function loop(): Promise<void> {
  while (!stopping) {
    if (running.size >= workerConfig.concurrency) { await new Promise((resolve) => setTimeout(resolve, 120)); continue; }
    let job;
    try { job = await claimJob(); } catch (error) { console.error('[worker] claim failed:', error); await new Promise((resolve) => setTimeout(resolve, 5000)); continue; }
    if (!job) { await new Promise((resolve) => setTimeout(resolve, workerConfig.pollIntervalMs)); continue; }
    const task = handle(job).finally(() => { running.delete(task); });
    running.add(task);
  }
}

async function shutdown(signal: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  console.log('[worker] ' + signal + ' received, draining ' + running.size + ' job(s)');
  await Promise.allSettled(Array.from(running));
  await pool.end().catch(() => undefined);
  process.exit(0);
}

async function main(): Promise<void> {
  console.log('[worker] started id=' + workerConfig.workerId + ' driver=' + workerConfig.storageDriver + ' concurrency=' + workerConfig.concurrency);
  await recoverStuckJobs().catch((error) => console.error('[worker] recovery failed:', error));
  setInterval(() => { recoverStuckJobs().catch(() => undefined); }, 5 * 60 * 1000).unref();
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('unhandledRejection', (error) => console.error('[worker] unhandled rejection:', error));
  await loop();
}

void main();