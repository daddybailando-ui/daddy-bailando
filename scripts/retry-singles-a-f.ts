import { readdir } from "node:fs/promises";
import { and, eq, inArray, sql } from "drizzle-orm";
import { foldSongTitle, titleFromAudioFileName } from "../src/lib/catalogue/audio-genre";
import { requireDb } from "../src/lib/db/client";
import { audioJobs, songs } from "../src/lib/db/schema";
import { retryFailedMasterJob } from "../src/lib/data/songs-admin";
import { selectAlbumDownloadFormats } from "../src/lib/shop/album-formats";

/**
 * Retries stuck or failed A–F single jobs after the first publish wait dropped the database
 * connection (FR-ADM-03). Re-queues failed audio/cover/masters and missing download files.
 */
const ROOT = "C:\\Users\\USER\\daddy-audio\\incoming\\singles-a-f";
const ACTOR = { email: "catalogue-import" };

const titles = new Set(
  (await readdir(ROOT))
    .filter((name) => /\.(m4a|mp3|wav)$/i.test(name) && !name.startsWith("._"))
    .map((name) => foldSongTitle(titleFromAudioFileName(name))),
);

const db = requireDb();
const rows = (await db.select().from(songs)).filter((song) => titles.has(foldSongTitle(song.title)));
const ids = rows.map((song) => song.id);
const jobs = ids.length
  ? await db
      .select({
        id: audioJobs.id,
        songId: audioJobs.songId,
        kind: audioJobs.kind,
        status: audioJobs.status,
        error: audioJobs.error,
        startedAt: audioJobs.startedAt,
      })
      .from(audioJobs)
      .where(inArray(audioJobs.songId, ids))
  : [];

const counts = new Map<string, number>();
for (const job of jobs) {
  const key = `${job.kind}:${job.status}`;
  counts.set(key, (counts.get(key) ?? 0) + 1);
}
console.log(`songs in zip: ${rows.length}`);
console.log(`status: ${rows.filter((s) => s.status === "published").length} published, ${rows.filter((s) => s.status === "draft").length} draft`);
console.log(`jobs: ${[...counts.entries()].map(([key, n]) => `${key}=${n}`).join(", ") || "none"}`);

const stuckRunning = jobs.filter((job) => {
  if (job.status !== "running" || !job.startedAt) return false;
  return Date.now() - job.startedAt.getTime() > 20 * 60 * 1000;
});
if (stuckRunning.length > 0) {
  await db
    .update(audioJobs)
    .set({ status: "queued", error: null, startedAt: null, finishedAt: null, updatedAt: new Date() })
    .where(inArray(audioJobs.id, stuckRunning.map((job) => job.id)));
  console.log(`re-queued ${stuckRunning.length} jobs stuck running`);
}

const failed = jobs.filter((job) => job.status === "failed");
for (const job of failed) {
  await db
    .update(audioJobs)
    .set({ status: "queued", error: null, startedAt: null, finishedAt: null, updatedAt: new Date() })
    .where(and(eq(audioJobs.id, job.id), eq(audioJobs.status, "failed")));
  console.log(`re-queued failed ${job.kind}: ${rows.find((s) => s.id === job.songId)?.title ?? job.songId} (${job.error ?? "no error"})`);
}

let mastersQueued = 0;
for (const song of rows) {
  if (selectAlbumDownloadFormats([song])) continue;
  const result = await retryFailedMasterJob(db, ACTOR, song.id);
  if (result.ok) {
    mastersQueued += 1;
    continue;
  }
  if (result.reason === "in_progress" || result.reason === "already_available") continue;
  const [open] = await db
    .select({ id: audioJobs.id })
    .from(audioJobs)
    .where(
      and(eq(audioJobs.songId, song.id), eq(audioJobs.kind, "masters"), inArray(audioJobs.status, ["queued", "running"])),
    )
    .limit(1);
  if (open) continue;
  if (!song.originalKey) {
    console.log(`no original audio, cannot queue masters: ${song.title}`);
    continue;
  }
  await db.insert(audioJobs).values({ songId: song.id, kind: "masters", status: "queued" });
  mastersQueued += 1;
  console.log(`queued masters: ${song.title}`);
}

const missingAudio = rows.filter((song) => !song.streamKey || !song.previewKey || !song.peaksKey || song.lengthSeconds <= 0);
for (const song of missingAudio) console.log(`audio still incomplete: ${song.title}`);

console.log(`masters queued/retried: ${mastersQueued}`);
process.exit(0);
