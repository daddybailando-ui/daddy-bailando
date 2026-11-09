/** Default preview length in seconds (PRD section 20). Playback also stops here. */
export const PREVIEW_SECONDS = 30;

/** Keeps a preview inside the 30 second file. A full song is only bounded at zero. */
export function clampPreviewPosition(preview: boolean, seconds: number, limit = PREVIEW_SECONDS): number {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  if (!preview) return safe;
  return Math.min(safe, limit);
}

/** True once a preview has reached the cut, even if the file itself is longer. */
export function previewReachedEnd(preview: boolean, seconds: number, limit = PREVIEW_SECONDS): boolean {
  return preview && Number.isFinite(seconds) && seconds >= limit;
}
