/**
 * Genre text taken from an audio-file tag (FR-LIB-06, FR-SONG).
 * Only a trailing comma or extra space is removed. The words themselves are not changed,
 * so "Feel-Good Music" and "Feel Good Music" stay different.
 */
export function genreFromAudioTag(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/\u0000/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\s,]+$/u, "")
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}

/** Title from a file name. A leading "01. " track number is not part of the title. */
export function titleFromAudioFileName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, "");
  const numbered = /^(\d{1,2})\.\s+(.*)$/.exec(base);
  return (numbered?.[2] ?? base).trim();
}

/** Compare titles aside from capital letters, a curly apostrophe, and extra spaces. */
export function foldSongTitle(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
