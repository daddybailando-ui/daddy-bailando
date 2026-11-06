"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { formatDuration } from "@/lib/money";
import type WaveSurfer from "wavesurfer.js";

type WaveformProps = {
  songId: string;
  duration: number;
  position: number;
  onSeek: (seconds: number) => void;
};

/**
 * Draws the precomputed peaks with wavesurfer.js (FR-PLAY-08, FR-PLAY-18).
 * The audio file is never fetched or decoded here.
 */
export function Waveform({ songId, duration, position, onSeek }: WaveformProps) {
  const t = useTranslations("player");
  const hostRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const onSeekRef = useRef(onSeek);
  const positionRef = useRef(position);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    onSeekRef.current = onSeek;
    positionRef.current = position;
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;

    void (async () => {
      const response = await fetch(`/api/peaks/${encodeURIComponent(songId)}`);
      if (!response.ok || cancelled) {
        if (!cancelled) setFailed(true);
        return;
      }
      const body = (await response.json()) as { peaks?: number[] };
      if (!body.peaks || body.peaks.length === 0 || cancelled) {
        if (!cancelled) setFailed(true);
        return;
      }
      const { default: WaveSurferLib } = await import("wavesurfer.js");
      if (cancelled) return;
      const styles = getComputedStyle(document.documentElement);
      const instance = WaveSurferLib.create({
        container: host,
        peaks: [body.peaks],
        duration: Math.max(duration, 0.1),
        height: 72,
        barWidth: 2,
        barGap: 2,
        barRadius: 2,
        cursorWidth: 0,
        interact: true,
        dragToSeek: true,
        normalize: false,
        waveColor: styles.getPropertyValue("--text-faint").trim(),
        progressColor: styles.getPropertyValue("--accent").trim(),
      });
      instance.on("interaction", (time) => {
        onSeekRef.current(time);
      });
      instance.setTime(Math.min(positionRef.current, Math.max(duration, 0.1)));
      wsRef.current = instance;
      host.dataset.ready = "true";
    })().catch(() => {
      if (!cancelled) setFailed(true);
    });

    return () => {
      cancelled = true;
      wsRef.current?.destroy();
      wsRef.current = null;
    };
  }, [songId, duration]);

  useEffect(() => {
    const instance = wsRef.current;
    if (!instance) return;
    const limit = Math.max(duration, 0.1);
    if (Math.abs(instance.getCurrentTime() - position) < 0.4) return;
    instance.setTime(Math.min(position, limit));
  }, [position, duration]);

  return (
    <div>
      <div className="overflow-hidden">
        <div
          ref={hostRef}
          className="waveform-draw h-[72px] origin-left"
          role="slider"
          tabIndex={0}
          aria-label={t("waveform")}
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(position)}
          aria-valuetext={`${formatDuration(position)} / ${formatDuration(duration)}`}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            event.stopPropagation();
            const delta = event.key === "ArrowLeft" ? -5 : 5;
            onSeek(Math.min(duration, Math.max(0, position + delta)));
          }}
        />
      </div>
      {failed ? <p className="type-small text-soft">{t("waveformUnavailable")}</p> : null}
    </div>
  );
}
