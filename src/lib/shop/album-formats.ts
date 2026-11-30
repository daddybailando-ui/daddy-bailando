import type { SongFormat } from "@/lib/types";

const ALBUM_FORMAT_PRIORITY: ReadonlyArray<SongFormat> = ["wav", "m4a", "mp3"];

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
