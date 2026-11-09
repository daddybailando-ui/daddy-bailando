"use client";

import { Cover } from "@/components/ui/Cover";
import { coverUrl } from "@/lib/media";

/**
 * Round cover for Now Playing (decision 70). The spin is a CSS rotate, paused in place, so play
 * continues from the same angle. Reduced motion removes the animation in globals.css.
 */
export function SpinningDisc({
  coverKey,
  title,
  playing,
}: {
  coverKey: string | null;
  title: string;
  playing: boolean;
}) {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-sm">
      <div
        className="record-spin size-full overflow-hidden rounded-full border-8 border-raised"
        data-paused={playing ? "false" : "true"}
        data-testid="now-playing-disc"
      >
        <Cover
          coverKey={coverKey}
          title={title}
          sizes="(min-width: 1024px) 384px, 80vw"
          priority
          className="rounded-full border-0"
        />
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-line bg-bg"
      />
    </div>
  );
}

/** Soft glow taken from the cover. A song with no cover uses the site glow token. */
export function CoverGlow({ coverKey }: { coverKey: string | null }) {
  if (!coverKey) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_40%_at_50%_28%,var(--glow-strong),transparent_70%)]"
      />
    );
  }

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <img
        src={coverUrl(coverKey, 320, "webp")}
        alt=""
        className="absolute left-1/2 top-[28%] h-[70%] w-[130%] max-w-none -translate-x-1/2 -translate-y-1/2 object-cover opacity-40 blur-3xl"
      />
    </div>
  );
}
