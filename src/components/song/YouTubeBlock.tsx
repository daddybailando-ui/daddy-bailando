"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Play } from "lucide-react";
import { Cover } from "@/components/ui/Cover";
import { playerActions } from "@/lib/player/store";

/**
 * Video block (FR-SONG-07): a cover-sized placeholder that loads the video only after a click,
 * from the privacy-enhanced address. Nothing is requested from YouTube before then.
 */
export function YouTubeBlock({ videoId, title, coverKey }: { videoId: string; title: string; coverKey: string | null }) {
  const t = useTranslations("song");
  const [loaded, setLoaded] = useState(false);

  return (
    <section aria-label={t("videoTitle")} className="flex flex-col gap-3">
      <h2 className="type-h3">{t("videoTitle")}</h2>
      <div className="relative aspect-square w-full max-w-[480px] overflow-hidden rounded-card border border-line bg-surface">
        {loaded ? (
          <iframe
            title={t("videoFrame", { title })}
            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute inset-0 size-full border-0"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              // Never two sounds at once: pause our own player before the video starts.
              playerActions.pause();
              setLoaded(true);
            }}
            aria-label={t("playVideo", { title })}
            className="group absolute inset-0 flex items-center justify-center bg-surface transition-colors duration-150 hover:bg-raised active:bg-surface"
          >
            <span aria-hidden="true" className="absolute inset-0 opacity-40">
              <Cover coverKey={coverKey} title={title} className="size-full rounded-none border-0" />
            </span>
            <span className="relative flex size-16 items-center justify-center rounded-pill bg-accent text-on-accent transition-colors duration-150 group-hover:bg-accent-hover group-active:bg-accent-press">
              <Play className="size-7 fill-current" strokeWidth={1.5} aria-hidden="true" />
            </span>
          </button>
        )}
      </div>
      <p className="type-small text-soft">{t("videoNote")}</p>
    </section>
  );
}
