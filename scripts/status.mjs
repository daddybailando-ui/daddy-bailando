// One-off: requeues failed and stuck jobs, then prints counts. No secrets.
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL ?? "", { max: 1, prepare: false, connect_timeout: 30 });
if (process.argv.includes("--requeue")) {
  const rows = await sql`update audio_jobs set status = 'queued', error = null, started_at = null, finished_at = null, updated_at = now()
    where status in ('failed', 'running') returning id`;
  console.log("requeued", rows.length);
}
console.log(await sql`select status, count(*)::int as n from songs group by status`);
console.log(await sql`select kind, status, count(*)::int as n from audio_jobs group by kind, status order by kind, status`);
console.log(await sql`select left(error, 120) as error, count(*)::int as n from audio_jobs where status = 'failed' group by 1`);
await sql.end({ timeout: 5 });
