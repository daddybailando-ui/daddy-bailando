import { and, isNull, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { songs } from "@/lib/db/schema";
import { createSong, queueProcessing, writeAudit, type Actor } from "@/lib/data/songs-admin";
import { catalogueCredits, isKarlHeinzMohr } from "@/lib/catalogue/credits";
import { songInputSchema, songFormats, type SongInput } from "@/lib/validation/song";
import { SINGLE_PRICE_CENTS } from "@/lib/shop/prices";
import { parseCsv } from "./csv";

export type ImportFile = { name: string; key: string };

export type ImportRowReport = {
  row: number;
  title: string;
  ok: boolean;
  errors: string[];
  songId?: string;
};

export type ImportReport = { created: number; failed: number; rows: ImportRowReport[] };

const AUDIO_EXT = /\.(wav|mp3|flac|m4a|aac|ogg)$/i;
const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

export const IMPORT_COLUMNS = [
  "file_name",
  "title",
  "style",
  "mood",
  "language",
  "release_date",
  "lyrics",
  "music_credit",
  "lyrics_credit",
  "isrc",
  "price",
  "formats",
  "version_label",
  "parent_title",
] as const;

function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, "").toLowerCase();
}

export function parsePriceToCents(value: string): number | null {
  if (!value) return null;
  const normalised = value.replace(/[€\s]/g, "").replace(",", ".");
  const amount = Number(normalised);
  if (!Number.isFinite(amount) || amount < 0) return null;
  return Math.round(amount * 100);
}

function parseFormats(value: string): string[] | null {
  if (!value) return null;
  const parts = value
    .toLowerCase()
    .split(/[|,;/\s]+/)
    .filter(Boolean);
  return parts.length > 0 ? parts : null;
}

function parseReleaseDate(value: string): string | null | "invalid" {
  if (!value) return null;
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value);
  return Number.isNaN(date.getTime()) ? "invalid" : date.toISOString();
}

type Prepared = {
  rowNumber: number;
  record: Record<string, string>;
  input?: SongInput;
  audio?: ImportFile;
  cover?: ImportFile;
  errors: string[];
};

function prepare(records: Array<Record<string, string>>, files: ImportFile[]): Prepared[] {
  const audioByName = new Map(files.filter((f) => AUDIO_EXT.test(f.name)).map((f) => [f.name.toLowerCase(), f]));
  const coverByBase = new Map(files.filter((f) => IMAGE_EXT.test(f.name)).map((f) => [baseName(f.name), f]));

  return records.map((record, index) => {
    const errors: string[] = [];
    const rowNumber = index + 2; // header is row 1
    const fileName = (record.file_name ?? "").toLowerCase();
    const audio = fileName ? audioByName.get(fileName) : undefined;
    if (!fileName) errors.push("file_name is required");
    else if (!audio) errors.push(`No uploaded audio file named "${record.file_name}"`);

    const cover = fileName ? coverByBase.get(baseName(fileName)) : undefined;

    const price = record.price ? parsePriceToCents(record.price) : null;
    if (record.price && price === null) errors.push(`Price "${record.price}" is not a number`);

    const formats = parseFormats(record.formats ?? "");
    if (formats?.some((f) => !(songFormats as readonly string[]).includes(f))) {
      errors.push(`Formats must be from: ${songFormats.join(", ")}`);
    }

    const releaseAt = parseReleaseDate(record.release_date ?? "");
    if (releaseAt === "invalid") errors.push(`release_date "${record.release_date}" is not a date`);

    const credits: Array<{ role: string; name: string }> = [];
    if (record.music_credit) credits.push({ role: "Music and production", name: record.music_credit });
    if (record.lyrics_credit) credits.push({ role: "Lyrics", name: record.lyrics_credit });

    const parsed = songInputSchema.safeParse({
      title: record.title ?? "",
      style: record.style ?? "",
      mood: record.mood || null,
      language: record.language || "en",
      lyrics: record.lyrics || null,
      isrc: record.isrc ?? "",
      priceCents: SINGLE_PRICE_CENTS,
      formats: formats ?? undefined,
      releaseAt: releaseAt === "invalid" ? null : releaseAt,
      versionLabel: record.version_label || null,
      credits,
      status: "draft",
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) errors.push(`${issue.path.join(".") || "row"}: ${issue.message}`);
    }
    return { rowNumber, record, input: parsed.success ? parsed.data : undefined, audio, cover, errors };
  });
}

/**
 * FR-ADM-06 and FR-ADM-17: rows become drafts, with a report of errors. Files and covers match by
 * file name. Versions of the same song are grouped under the original automatically.
 * With dryRun nothing is written, so the report can be checked first.
 */
export async function runImport(
  db: Db,
  actor: Actor,
  csvText: string,
  files: ImportFile[],
  options: { dryRun?: boolean } = {},
): Promise<ImportReport> {
  const prepared = prepare(parseCsv(csvText), files);
  const reports = new Map<number, ImportRowReport>();
  const createdByTitle = new Map<string, string>();

  // Originals first so versions can find their parent in the same batch.
  const ordered = [...prepared].sort(
    (a, b) => Number(Boolean(a.record.version_label)) - Number(Boolean(b.record.version_label)),
  );

  for (const item of ordered) {
    const title = item.record.title ?? "";
    const report: ImportRowReport = { row: item.rowNumber, title, ok: false, errors: [...item.errors] };
    reports.set(item.rowNumber, report);
    if (report.errors.length > 0 || !item.input) continue;

    const titleKey = title.toLowerCase();
    let parentSongId: string | null = null;
    if (item.input.versionLabel || item.record.parent_title) {
      const parentTitle = (item.record.parent_title || title).toLowerCase();
      parentSongId =
        createdByTitle.get(parentTitle) ??
        (
          await db
            .select({ id: songs.id })
            .from(songs)
            .where(and(sql`lower(${songs.title}) = ${parentTitle}`, isNull(songs.versionLabel)))
            .limit(1)
        )[0]?.id ??
        null;
      if (item.record.parent_title && !parentSongId) {
        report.errors.push(`Parent song "${item.record.parent_title}" was not found`);
        continue;
      }
    }

    if (options.dryRun) {
      report.ok = true;
      continue;
    }

    try {
      const song = await createSong(db, actor, { ...item.input, parentSongId });
      if (!item.input.versionLabel) createdByTitle.set(titleKey, song.id);
      if (item.audio) await queueProcessing(db, actor, song.id, "audio", item.audio.key);
      if (item.cover) await queueProcessing(db, actor, song.id, "cover", item.cover.key);
      report.ok = true;
      report.songId = song.id;
    } catch (error) {
      report.errors.push(error instanceof Error ? error.message : "Could not create the song");
    }
  }

  const rows = [...reports.values()].sort((a, b) => a.row - b.row);
  const created = rows.filter((r) => r.ok).length;
  if (!options.dryRun) {
    await writeAudit(db, actor, "song.bulk_import", null, { created, failed: rows.length - created });
  }
  return { created, failed: rows.length - created, rows };
}
