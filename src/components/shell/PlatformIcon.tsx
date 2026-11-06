import { AudioLines, Headphones, Music, Music2 } from "lucide-react";
import type { SocialKey } from "@/lib/social";

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

/** Platform icons: 24 px, 1.5 px stroke (DS-05). Brand glyphs are simplified outlines. */
export function PlatformIcon({ platform, className }: { platform: SocialKey; className?: string }) {
  switch (platform) {
    case "instagram":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...stroke}>
          <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.2" cy="6.8" r="0.6" fill="currentColor" />
        </svg>
      );
    case "youtube":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...stroke}>
          <rect x="2.5" y="5.5" width="19" height="13" rx="4" />
          <path d="m10 9.5 5 2.5-5 2.5z" />
        </svg>
      );
    case "spotify":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...stroke}>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M7 9.5c3.5-1 7-.7 10 1" />
          <path d="M7.8 12.7c2.8-.8 5.6-.5 8 .9" />
          <path d="M8.6 15.6c2.1-.5 4.1-.3 6 .7" />
        </svg>
      );
    case "appleMusic":
      return <Music className={className} strokeWidth={1.5} aria-hidden="true" />;
    case "soundcloud":
      return <AudioLines className={className} strokeWidth={1.5} aria-hidden="true" />;
    case "audiomack":
      return <Music2 className={className} strokeWidth={1.5} aria-hidden="true" />;
    default:
      return <Headphones className={className} strokeWidth={1.5} aria-hidden="true" />;
  }
}
