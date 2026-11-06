import { cn } from "@/lib/cn";

/** Skeleton block: pulses opacity only. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("rounded-card bg-raised animate-[skeleton_1.4s_ease-in-out_infinite]", className)}
    />
  );
}

export function SongCardSkeleton() {
  return (
    <div className="flex flex-col gap-3" role="presentation">
      <Skeleton className="aspect-square w-full" />
      <Skeleton className="h-5 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
    </div>
  );
}
