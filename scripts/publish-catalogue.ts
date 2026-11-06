import { and, eq, gt, isNotNull } from "drizzle-orm";
import { requireDb } from "../src/lib/db/client";
import { songs } from "../src/lib/db/schema";
import { setStatus } from "../src/lib/data/songs-admin";
import { putObject } from "../src/lib/storage/r2";
import { PublishBlockedError } from "../src/lib/data/publish";

/**
 * Publishes the songs the audio worker has finished (decision 50). Carl's instruction to publish is
 * recorded as the rights document for each song until the signed agreement replaces it.
 * Usage: tsx scripts/publish-catalogue.ts
 */
const db = requireDb();
const actor = { email: "catalogue-import" };

const rows = await db
  .select()
  .from(songs)
  .where(
    and(
      eq(songs.status, "draft"),
      gt(songs.lengthSeconds, 0),
      isNotNull(songs.streamKey),
      isNotNull(songs.previewKey),
      isNotNull(songs.peaksKey),
      // Songs without a cover wait unless --all is given (buyers should not see a missing cover).
      ...(process.argv.includes("--all") ? [] : [isNotNull(songs.coverKey)]),
    ),
  );
console.log(`${rows.length} songs are ready to publish.`);

const statement = (title: string): string =>
  [
    "Publication instruction (placeholder for the signed agreement)",
    `Song: ${title}`,
    "Carl, owner of Daddy Bailando, instructed on 2026-11-05 that this catalogue is published.",
    "The instruction was relayed by the project team. Replace this file with the signed agreement or split sheet.",
  ].join("\n");

let published = 0;
for (const song of rows) {
  const key = `rights/${song.id}.txt`;
  try {
    await putObject("private", key, statement(song.title), "text/plain; charset=utf-8");
    await db.update(songs).set({ rightsConfirmed: true, rightsDocumentKey: key }).where(eq(songs.id, song.id));
    await setStatus(db, actor, song.id, "published");
    published += 1;
    console.log(`published: ${song.title}`);
  } catch (error) {
    const reason = error instanceof PublishBlockedError ? error.message : error instanceof Error ? error.message : "failed";
    console.log(`NOT published: ${song.title} (${reason})`);
  }
}
console.log(`${published} of ${rows.length} published.`);
process.exit(0);
