import type { ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Tooltip } from "./Tooltip";

/** Chip: static tag, toggle, or removable filter chip. */
export function Chip({
  children,
  selected = false,
  onClick,
  onRemove,
  removeLabel,
  className,
}: {
  children: ReactNode;
  selected?: boolean;
  onClick?: () => void;
  onRemove?: () => void;
  removeLabel?: string;
  className?: string;
}) {
  const base = cn(
    "inline-flex min-h-8 items-center gap-1.5 rounded-pill border px-3 text-sm transition-colors duration-150",
    selected
      ? "border-accent bg-accent font-medium text-on-accent"
      : "border-line bg-raised text-soft",
    className,
  );

  if (onRemove) {
    const removeButton = (
      <button
        type="button"
        onClick={onRemove}
        aria-label={removeLabel}
        className="-mr-1 flex size-6 items-center justify-center rounded-input text-soft hover:text-ink"
      >
        <X className="size-4" strokeWidth={1.5} aria-hidden="true" />
      </button>
    );
    return (
      <span className={base}>
        {children}
        {removeLabel ? <Tooltip label={removeLabel}>{removeButton}</Tooltip> : removeButton}
      </span>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={selected}
        className={cn(
          base,
          "min-h-10",
          selected ? "hover:bg-accent-hover active:bg-accent-press" : "hover:border-accent hover:text-ink active:bg-surface",
        )}
      >
        {children}
      </button>
    );
  }

  return <span className={base}>{children}</span>;
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "accent" | "success" | "warning" | "error";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-input px-2 py-0.5 text-sm font-medium",
        tone === "neutral" && "bg-raised text-soft",
        tone === "accent" && "bg-accent-tint text-accent-hover",
        tone === "success" && "bg-raised text-success",
        tone === "warning" && "bg-raised text-warning",
        tone === "error" && "bg-raised text-error",
        className,
      )}
    >
      {children}
    </span>
  );
}
