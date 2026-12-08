import type { SongFormat } from "@/lib/types";

const ALBUM_FORMAT_PRIORITY: ReadonlyArray<SongFormat> = ["wav", "m4a", "mp3"];
const DOWNLOAD_FORMATS = new Set<SongFormat>(ALBUM_FORMAT_PRIORITY);

/** Formats the listener can actually buy: listed on the song and present as a download file (FR-SHOP-15). */
export function buyableFormats(
  formats: ReadonlyArray<string>,
  masterKeys: Readonly<Record<string, string>>,
  originalKey?: string | null,
): SongFormat[] {
  return formats.filter(
    (format): format is SongFormat => Boolean(downloadKey({ formats, masterKeys, originalKey }, format)),
  );
}

/** Private storage key for a purchased file. An original M4A can be sold before tagged masters exist. */
export function downloadKey(
  song: {
    formats: ReadonlyArray<string>;
    masterKeys: Readonly<Record<string, string>>;
    originalKey?: string | null;
  },
  format: string,
): string | undefined {
  if (!DOWNLOAD_FORMATS.has(format as SongFormat) || !song.formats.includes(format)) return undefined;
  return song.masterKeys[format] || (format === "m4a" ? song.originalKey ?? undefined : undefined);
}

export function selectAlbumDownloadFormats<
  T extends {
    formats: ReadonlyArray<string>;
    masterKeys: Readonly<Record<string, string>>;
  },
>(tracks: ReadonlyArray<T>): Array<{ track: T; format: SongFormat }> | null {
  if (tracks.length === 0) return null;

  const selected: Array<{ track: T; format: SongFormat }> = [];
  for (const track of tracks) {
    const format = ALBUM_FORMAT_PRIORITY.find(
      (candidate) => track.formats.includes(candidate) && Boolean(track.masterKeys[candidate]),
    );
    if (!format) return null;
    selected.push({ track, format });
  }

  return selected;
}
