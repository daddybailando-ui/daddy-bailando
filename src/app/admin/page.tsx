import { desc, sql } from "drizzle-orm";
import Link from "next/link";
import { DbNotice } from "@/components/admin/DbRequired";
import { requireAdmin } from "@/lib/admin/auth";
import { getDb } from "@/lib/db/client";
import { audioJobs, auditLog, songs } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

export default async function AdminOverview({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const session = await requireAdmin();
  const { denied } = await searchParams;
  const db = getDb();

  let counts: Array<{ status: string; count: number }> = [];
  let failedJobs = 0;
  let queuedJobs = 0;
  let recent: Array<{ id: string; actor: string; action: string; createdAt: Date }> = [];

  if (db) {
    counts = await db
      .select({ status: songs.status, count: sql<number>`count(*)::int` })
      .from(songs)
      .groupBy(songs.status);
    const jobCounts = await db
      .select({ status: audioJobs.status, count: sql<number>`count(*)::int` })
      .from(audioJobs)
      .groupBy(audioJobs.status);
    failedJobs = jobCounts.find((row) => row.status === "failed")?.count ?? 0;
    queuedJobs = jobCounts.find((row) => row.status === "queued")?.count ?? 0;
    recent = await db
      .select({ id: auditLog.id, actor: auditLog.actor, action: auditLog.action, createdAt: auditLog.createdAt })
      .from(auditLog)
      .orderBy(desc(auditLog.createdAt))
      .limit(8);
  }

  return (
    <div className="flex flex-col gap-8">
      <h1 className="type-h1">Overview</h1>
      <DbNotice />
      {denied ? (
        <p role="alert" className="rounded-card border border-error p-4 text-error">
          Your role ({session.role}) does not have access to that area.
        </p>
      ) : null}

      <section aria-labelledby="songs-heading" className="grid gap-4 sm:grid-cols-3">
        <h2 id="songs-heading" className="sr-only">
          Songs by status
        </h2>
        {["published", "scheduled", "draft"].map((status) => (
          <Link
            key={status}
            href={`/admin/songs?status=${status}`}
            className="card-surface p-5 transition-colors hover:border-soft"
          >
            <p className="type-small capitalize text-soft">{status}</p>
            <p className="type-h1 type-numbers">{counts.find((row) => row.status === status)?.count ?? 0}</p>
          </Link>
        ))}
      </section>

      <section aria-labelledby="jobs-heading" className="card-surface p-5">
        <h2 id="jobs-heading" className="type-h3 mb-2">
          Audio processing
        </h2>
        <p className="text-soft">
          {queuedJobs} queued, {failedJobs} failed.{" "}
          {failedJobs > 0 ? "Open a song to see the error." : "The worker handles uploads in the background."}
        </p>
      </section>

      <section aria-labelledby="recent-heading">
        <h2 id="recent-heading" className="type-h3 mb-3">
          Recent activity
        </h2>
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">
          {recent.length === 0 ? <li className="p-4 text-soft">Nothing yet.</li> : null}
          {recent.map((entry) => (
            <li key={entry.id} className="flex flex-wrap justify-between gap-2 p-4">
              <span>
                {entry.actor} <span className="text-soft">{entry.action}</span>
              </span>
              <time className="type-small text-soft" dateTime={entry.createdAt.toISOString()}>
                {entry.createdAt.toLocaleString("en-GB")}
              </time>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
