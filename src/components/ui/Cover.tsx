import Image from "next/image";
import logo from "@/assets/logo.png";
import { cn } from "@/lib/cn";
import { coverSrcSet, coverUrl } from "@/lib/media";

/**
 * Square cover (DS-06). Real covers only; a song with no cover gets a generated fallback:
 * surface background, the title in Outfit, a short orange line and the small round logo.
 * Never a stock photo.
 */
export function Cover({
  coverKey,
  title,
  // Two cards per row on a phone: each image is about 40 % of the screen, so most phones take the 320 px file.
  sizes = "(min-width: 1024px) 280px, 40vw",
  priority = false,
  className,
}: {
  coverKey: string | null;
  title: string;
  sizes?: string;
  priority?: boolean;
  className?: string;
}) {
  if (!coverKey) {
    return (
      <div
        role="img"
        aria-label={title}
        className={cn(
          "relative flex aspect-square w-full flex-col justify-end overflow-hidden rounded-card",
          "border border-line bg-gradient-to-br from-raised to-surface p-[8%]",
          className,
        )}
      >
        <Image
          src={logo}
          alt=""
          width={48}
          height={48}
          sizes="48px"
          className="absolute right-[8%] top-[8%] size-[16%] rounded-pill opacity-80"
        />
        <span
          aria-hidden="true"
          className="mb-[6%] block h-1 w-[18%] rounded-pill bg-accent"
        />
        <span
          aria-hidden="true"
          className="font-heading text-[clamp(1rem,1.2rem+1vw,1.75rem)] font-semibold leading-tight text-ink line-clamp-4"
        >
          {title}
        </span>
      </div>
    );
  }

  return (
    <picture>
      <source type="image/avif" srcSet={coverSrcSet(coverKey, "avif")} sizes={sizes} />
      <source type="image/webp" srcSet={coverSrcSet(coverKey, "webp")} sizes={sizes} />
      <img
        src={coverUrl(coverKey, 640, "webp")}
        alt={title}
        width={640}
        height={640}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        className={cn("aspect-square w-full rounded-card border border-line object-cover", className)}
      />
    </picture>
  );
}
