import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Small arrow for links that open another site in a new tab, with the same fact in words for
 * screen readers. `label` is the translated "opens in a new tab".
 */
export function ExternalMark({ label, className }: { label: string; className?: string }) {
  return (
    <>
      <ArrowUpRight className={cn("size-4 shrink-0 text-faint", className)} strokeWidth={1.5} aria-hidden="true" />
      <span className="sr-only"> ({label})</span>
    </>
  );
}
