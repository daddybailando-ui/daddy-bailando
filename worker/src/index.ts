import postgres from "postgres";
import { processAudio, processCover, processMasters, queueMastersIfReady, type Job } from "./jobs.js";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

// A long-lived process, so a direct or session-mode connection is fine here.
// The timeouts let the pool replace a connection that a weak network has silently dropped.
const sql = postgres(url, { max: 3, prepare: false, connect_timeout: 30, idle_timeout: 20, max_lifetime: 60 * 10, keep_alive: 30 });

const POLL_MS = 3000;
const HOURLY_MS = 60 * 60 * 1000;
let stopping = false;

async function claim(): Promise<Job | null> {
  const [job] = await sql<Job[]>`
    update audio_jobs set status = 'running', started_at = now(), updated_at = now()
    where id = (
      select id from audio_jobs where status = 'queued'
      order by created_at for update skip locked limit 1
    )
    returning id, song_id, kind, payload`;
  return job ?? null;
}

/** Retries a status write a few times, because a dropped connection must not lose a finished job. */
async function withRetry<T>(work: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await work();
    } catch (error) {
      if (attempt >= 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
    }
  }
}

async function handle(job: Job): Promise<void> {
  try {
    if (job.kind === "audio") await processAudio(sql, job);
    else if (job.kind === "cover") await processCover(sql, job);
    else if (job.kind === "masters") await processMasters(sql, job);
    else throw new Error(`Unknown job kind: ${job.kind}`);
    await withRetry(
      () => sql`update audio_jobs set status = 'done', error = null, finished_at = now(), updated_at = now() where id = ${job.id}`,
    );
    console.log(`[worker] ${job.kind} job ${job.id} done`);
  } catch (error) {
    const message = (error instanceof Error ? error.message : String(error)).slice(0, 500);
    console.error(`[worker] ${job.kind} job ${job.id} failed: ${message}`);
    try {
      await withRetry(
        () => sql`update audio_jobs set status = 'failed', error = ${message}, finished_at = now(), updated_at = now() where id = ${job.id}`,
      );
      // A cover that cannot be used (not square, too small) must not block the download files.
      if (job.kind === "cover") await queueMastersIfReady(sql, job.song_id).catch(() => undefined);
    } catch (writeError) {
      // The job stays "running" and housekeeping marks it failed after 30 minutes.
      console.error("[worker] could not record the failure", writeError);
    }
  }
}

/** Daily cleanup and scheduled publishing (PRD section 12). Safe to run repeatedly. */
async function housekeeping(): Promise<void> {
  try {
    await sql`update audio_jobs set status = 'failed', error = 'Timed out', finished_at = now()
      where status = 'running' and started_at < now() - interval '30 minutes'`;
    // Scheduled songs go live when their release time has passed (FR-ADM-05).
    await sql`update songs set status = 'published', updated_at = now()
      where status = 'scheduled' and release_at is not null and release_at <= now()`;
    await sql`delete from download_tokens where expires_at < now() - interval '30 days'`;
    // Unpaid checkouts left behind when the visitor closed the payment page (FR-SHOP).
    await sql`delete from order_items where order_id in (
      select id from orders where status = 'created' and created_at < now() - interval '3 days'
    )`;
    await sql`delete from orders where status = 'created' and created_at < now() - interval '3 days'`;
    await sql`delete from notify_signups where confirmed_at is null and created_at < now() - interval '7 days'`;
    await sql`delete from play_events where created_at < now() - interval '400 days'`;
  } catch (error) {
    console.error("[worker] housekeeping failed", error);
  }
}

async function main(): Promise<void> {
  console.log("[worker] started");
  await housekeeping();
  const timer = setInterval(() => void housekeeping(), HOURLY_MS);
  while (!stopping) {
    let job: Job | null = null;
    try {
      job = await claim();
    } catch (error) {
      // Network trouble: wait and try again instead of stopping the worker.
      console.error("[worker] could not reach the database, retrying", error instanceof Error ? error.message : error);
      await new Promise((resolve) => setTimeout(resolve, 10_000));
      continue;
    }
    if (job) await handle(job);
    else await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  clearInterval(timer);
  await sql.end();
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    stopping = true;
  });
}

await main();
