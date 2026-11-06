/**
 * Public media URLs for covers. Covers are square, at least 1400 px, and served at
 * 320, 640 and 960 px in AVIF and WebP (DS-06). The worker writes these variants next to
 * the original cover key as `<key>-<width>.<format>`.
 */
export const COVER_WIDTHS = [320, 640, 960] as const;
export type CoverWidth = (typeof COVER_WIDTHS)[number];

function mediaBase(): string {
  return (process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? "").replace(/\/$/, "");
}

/** The address (scheme and host) the media bucket is served from, or null when covers are not served from another host. */
export function mediaBaseOrigin(): string | null {
  const base = mediaBase();
  if (!base) return null;
  try {
    return new URL(base).origin;
  } catch {
    return null;
  }
}

export function coverUrl(key: string, width: CoverWidth, format: "avif" | "webp"): string {
  return `${mediaBase()}/${key}-${width}.${format}`;
}

/** The 1200 by 630 share card made from the cover by the audio worker (FR-SONG-12). */
export function coverShareUrl(key: string): string {
  return `${mediaBase()}/${key}-og.jpg`;
}

/** A partner logo stored in the public bucket (`partners/<name>.webp`), or null when none is set. */
export function partnerLogoUrl(key: string | null): string | null {
  return key ? `${mediaBase()}/${key}` : null;
}

export function coverSrcSet(key: string, format: "avif" | "webp"): string {
  return COVER_WIDTHS.map((width) => `${coverUrl(key, width, format)} ${width}w`).join(", ");
}
