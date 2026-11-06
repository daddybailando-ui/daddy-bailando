import { SongCardSkeleton } from "@/components/ui/Skeleton";

/** FR-LIB-12: skeleton cards while the list loads, never a blank page. */
export function SongGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <SongCardSkeleton key={index} />
      ))}
    </div>
  );
}
