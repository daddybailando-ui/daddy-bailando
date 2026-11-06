"use client";

import { cn } from "@/lib/cn";

export type SegmentedOption<T extends string> = { value: T; label: string };

/** Segmented control (monthly / yearly, grid / list). Radio-group semantics. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: ReadonlyArray<SegmentedOption<T>>;
  label: string;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "inline-flex rounded-pill border border-line bg-surface p-1",
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "min-h-10 rounded-pill px-5 font-heading text-[0.9375rem] font-medium transition-colors duration-150",
              active
                ? "bg-raised text-ink"
                : "text-soft hover:text-ink active:bg-raised",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
