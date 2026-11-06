/**
 * Counts how long a song has really been heard (FR-PLAY-07). A play counts when 30 seconds have
 * been heard, or when 80 percent of a preview shorter than 40 seconds has been heard.
 * Seeking forward does not add heard time: only small, steady position steps count.
 */
export const PLAY_THRESHOLD_SECONDS = 30;
export const SHORT_PREVIEW_SECONDS = 40;
export const SHORT_PREVIEW_SHARE = 0.8;
/** Largest position step (seconds) between two ticks that still counts as listening. */
const MAX_STEP_SECONDS = 2;

export function playThreshold(durationSeconds: number, preview: boolean): number {
  if (preview && durationSeconds > 0 && durationSeconds < SHORT_PREVIEW_SECONDS) {
    return durationSeconds * SHORT_PREVIEW_SHARE;
  }
  return PLAY_THRESHOLD_SECONDS;
}

export class PlayCounter {
  private heard = 0;
  private last: number | null = null;
  private counted = false;

  constructor(
    private readonly durationSeconds: number,
    private readonly preview: boolean,
  ) {}

  get heardSeconds(): number {
    return this.heard;
  }

  /** Call with the current position while playing. Returns true once, when the play counts. */
  tick(positionSeconds: number): boolean {
    if (this.last !== null) {
      const step = positionSeconds - this.last;
      if (step > 0 && step <= MAX_STEP_SECONDS) this.heard += step;
    }
    this.last = positionSeconds;
    if (!this.counted && this.heard >= playThreshold(this.durationSeconds, this.preview)) {
      this.counted = true;
      return true;
    }
    return false;
  }

  /** Call after a seek or a pause so the jump is not counted as heard time. */
  breakContinuity(): void {
    this.last = null;
  }
}
