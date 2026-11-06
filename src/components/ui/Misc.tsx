import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";

/** Price tag with tabular figures (DS-03 "Numbers"). */
export function PriceTag({
  cents,
  locale,
  className,
}: {
  cents: number;
  locale: string;
  className?: string;
}) {
  return (
    <span className={cn("type-numbers text-ink", className)}>{formatMoney(cents, locale)}</span>
  );
}

export type Crumb = { label: string; href?: string };

export function Breadcrumb({ items, label }: { items: ReadonlyArray<Crumb>; label: string }) {
  return (
    <nav aria-label={label}>
      <ol className="flex flex-wrap items-center gap-1 text-sm text-soft">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-1">
              {item.href && !last ? (
                <Link
                  href={item.href}
                  className="rounded-input py-2 hover:text-ink hover:underline"
                >
                  {item.label}
                </Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className={last ? "text-ink" : ""}>
                  {item.label}
                </span>
              )}
              {!last ? (
                <ChevronRight className="size-4 text-faint" strokeWidth={1.5} aria-hidden="true" />
              ) : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Three-bar equaliser; bars stop when `playing` is false (FR-PLAY-16). Transform only. */
export function EqIcon({ playing, className }: { playing: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex h-4 items-end gap-[3px] text-accent", className)}
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="h-full w-[3px] origin-bottom rounded-[1px] bg-current"
          style={{
            transform: playing ? undefined : "scaleY(0.4)",
            animation: playing ? `eq-bar 900ms ease-in-out ${i * 140}ms infinite` : "none",
          }}
        />
      ))}
    </span>
  );
}

/** Section heading with optional trailing link. */
export function SectionHeader({
  title,
  action,
  id,
  eyebrow,
}: {
  title: string;
  action?: ReactNode;
  id?: string;
  /** Small orange label above the heading. */
  eyebrow?: string;
}) {
  return (
    <div className="mb-8 flex items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h2 id={id} className="type-h2">
          {title}
        </h2>
      </div>
      {action}
    </div>
  );
}

/** Animated check mark that draws in 300 ms (success state after payment or form send). */
export function SuccessCheck({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 52 52"
      aria-hidden="true"
      className={cn("size-14", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="26" cy="26" r="23" className="text-line" />
      <path
        d="M15 27l8 8 14-16"
        className="text-success"
        strokeDasharray="40"
        strokeDashoffset="40"
        style={{ animation: "check-draw 300ms var(--ease-out) 100ms forwards" }}
      />
    </svg>
  );
}
