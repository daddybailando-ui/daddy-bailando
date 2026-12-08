"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Short hover/focus label for icon-only controls. Hidden on touch (no hover).
 * The control keeps its aria-label; this text is visual only.
 */
export function Tooltip({
  label,
  children,
  side = "top",
  className,
}: {
  label: string;
  children: ReactNode;
  side?: "top" | "bottom";
  className?: string;
}) {
  return (
    <span className={cn("group/tip relative inline-flex max-w-full", className)}>
      {children}
      <span
        data-testid="tooltip"
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute left-1/2 z-[80] w-max max-w-56 -translate-x-1/2 rounded-input border border-line bg-raised px-2 py-1 text-center text-xs text-ink",
          "invisible whitespace-nowrap opacity-0 transition-opacity duration-150 ease-out",
          "motion-reduce:transition-none",
          side === "top" ? "bottom-full mb-2" : "top-full mt-2",
          "[@media(hover:hover)]:group-hover/tip:visible [@media(hover:hover)]:group-hover/tip:opacity-100",
          "group-focus-within/tip:visible group-focus-within/tip:opacity-100",
        )}
      >
        {label}
      </span>
    </span>
  );
}
