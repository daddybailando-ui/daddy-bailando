import type { ReactNode } from "react";
import { ArrowUpRight, Check, Radio } from "lucide-react";
import { cn } from "@/lib/cn";
import { Badge } from "./Chip";

/** Plan card (FR-SUB-03). One solid orange button per section, passed in as `action`. */
export function PlanCard({
  name,
  priceLabel,
  periodLabel,
  features,
  recommended,
  recommendedLabel,
  action,
  note,
}: {
  name: string;
  priceLabel: string;
  periodLabel: string;
  features: ReadonlyArray<string>;
  recommended?: boolean;
  recommendedLabel?: string;
  action: ReactNode;
  note?: string;
}) {
  return (
    <section
      aria-label={name}
      className={cn(
        recommended ? "panel-glow border-accent" : "card-surface",
        "flex flex-col gap-6 p-6 lg:p-8",
      )}
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="type-h3">{name}</h3>
          {recommended && recommendedLabel ? <Badge tone="accent">{recommendedLabel}</Badge> : null}
        </div>
        <p className="flex items-baseline gap-2">
          <span className="type-h1 type-numbers">{priceLabel}</span>
          <span className="text-soft">{periodLabel}</span>
        </p>
        {note ? <p className="type-small text-soft">{note}</p> : null}
      </div>
      <ul className="flex flex-col gap-3">
        {features.map((feature) => (
          <li key={feature} className="flex items-start gap-3">
            <Check className="mt-0.5 size-5 shrink-0 text-success" strokeWidth={1.5} aria-hidden="true" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>
      <div className="mt-auto">{action}</div>
    </section>
  );
}

/** Partner logo from the public bucket: already a small WebP, so it is not run through the optimiser. */
export function PartnerLogo({ src, alt = "", className }: { src: string; alt?: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small WebP made at upload time, nothing to optimise
    <img src={src} alt={alt} loading="lazy" decoding="async" className={cn("object-contain", className)} />
  );
}

/** Partner card (name, type, one sentence, Visit station link). */
export function PartnerCard({
  name,
  type,
  description,
  url,
  visitLabel,
  logoUrl,
}: {
  name: string;
  type: string;
  description: string;
  url: string;
  visitLabel: string;
  /** Station logo; without one a radio icon is shown. */
  logoUrl?: string | null;
}) {
  return (
    <article className="card-interactive flex h-full flex-col gap-4 p-6">
      <div className="flex items-center gap-4">
        {logoUrl ? (
          <span className="flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-input border border-line bg-bg p-1.5">
            {/* Decorative: the station name is the heading beside it. */}
            <PartnerLogo src={logoUrl} className="max-h-full max-w-full" />
          </span>
        ) : (
          <span
            aria-hidden="true"
            className="flex size-12 shrink-0 items-center justify-center rounded-input bg-accent-tint text-accent-hover"
          >
            <Radio className="size-6" strokeWidth={1.5} />
          </span>
        )}
        <div className="min-w-0">
          <h3 className="type-h3">{name}</h3>
          <p className="type-small text-soft">{type}</p>
        </div>
      </div>
      <p className="text-soft">{description}</p>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-auto inline-flex min-h-12 items-center gap-1.5 self-start font-heading font-medium text-accent-hover hover:text-accent hover:underline"
      >
        {visitLabel}
        <ArrowUpRight className="size-5" strokeWidth={1.5} aria-hidden="true" />
      </a>
    </article>
  );
}
