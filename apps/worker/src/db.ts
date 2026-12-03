import mysql from 'mysql2/promise';
import { workerConfig } from './config';

export const pool = mysql.createPool({
  host: workerConfig.db.host, port: workerConfig.db.port, user: workerConfig.db.user,
  password: workerConfig.db.password, database: workerConfig.db.database,
  waitForConnections: true, connectionLimit: workerConfig.db.poolSize, timezone: 'Z',
  charset: 'utf8mb4',
  // MySQL 8.4 defaults to caching_sha2_password. The worker talks to MySQL over
  // the loopback interface or a TLS tunnel on the VPS, so allow key retrieval there.
  allowPublicKeyRetrieval: workerConfig.db.host === '127.0.0.1' || workerConfig.db.host === 'localhost',
});

export interface JobRow {
  id: string; tenantId: string | null; queue: string; type: string;
  payload: Record<string, unknown> | null; status: string; attempts: number; maxAttempts: number;
  availableAt: Date; lockedAt: Date | null; lockedBy: string | null;
}

export async function claimJob(): Promise<JobRow | null> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query<mysql.RowDataPacket[]>(
      "SELECT id, tenant_id AS tenantId, queue, type, payload, status, attempts, max_attempts AS maxAttempts, available_at AS availableAt, locked_at AS lockedAt, locked_by AS lockedBy FROM jobs WHERE status = 'queued' AND available_at <= UTC_TIMESTAMP(6) ORDER BY created_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED",
    );
    if (!rows.length) { await connection.commit(); return null; }
    const raw = rows[0] as Record<string, unknown>;
    await connection.execute("UPDATE jobs SET status = 'running', attempts = attempts + 1, locked_at = UTC_TIMESTAMP(6), locked_by = ?, updated_at = UTC_TIMESTAMP(6) WHERE id = ?", [workerConfig.workerId, String(raw.id)]);
    await connection.commit();
    return {
      id: String(raw.id), tenantId: raw.tenantId ? String(raw.tenantId) : null, queue: String(raw.queue),
      type: String(raw.type), payload: raw.payload ? (typeof raw.payload === 'string' ? JSON.parse(raw.payload as string) : raw.payload) as Record<string, unknown> : null,
      status: 'running', attempts: Number(raw.attempts) + 1, maxAttempts: Number(raw.maxAttempts),
      availableAt: raw.availableAt as Date, lockedAt: new Date(), lockedBy: workerConfig.workerId,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

export async function completeJob(id: string, result: Record<string, unknown>): Promise<void> {
  await pool.execute("UPDATE jobs SET status = 'completed', result = ?, completed_at = UTC_TIMESTAMP(6), locked_at = NULL, locked_by = NULL, updated_at = UTC_TIMESTAMP(6) WHERE id = ?", [JSON.stringify(result), id]);
}

export async function failJob(job: JobRow, error: unknown): Promise<'failed' | 'queued'> {
  const message = (error instanceof Error ? error.message : String(error)).slice(0, 4000);
  const exhausted = job.attempts >= job.maxAttempts;
  const delaySeconds = exhausted ? 0 : Math.min(300, Math.pow(2, job.attempts) * 5);
  await pool.execute(
    "UPDATE jobs SET status = ?, last_error = ?, available_at = DATE_ADD(UTC_TIMESTAMP(6), INTERVAL ? SECOND), locked_at = NULL, locked_by = NULL, updated_at = UTC_TIMESTAMP(6) WHERE id = ?",
    [exhausted ? 'failed' : 'queued', message, delaySeconds, job.id],
  );
  return exhausted ? 'failed' : 'queued';
}

export async function recoverStuckJobs(): Promise<void> {
  await pool.execute("UPDATE jobs SET status = 'queued', locked_at = NULL, locked_by = NULL, updated_at = UTC_TIMESTAMP(6) WHERE status = 'running' AND locked_at < DATE_SUB(UTC_TIMESTAMP(6), INTERVAL ? MINUTE)", [workerConfig.stuckJobMinutes]);
}
