import { SongGridSkeleton } from "@/components/library/SongGridSkeleton";
import { Skeleton } from "@/components/ui/Skeleton";

export default function SongsLoading() {
  return (
    <div className="container-page flex flex-col gap-6 py-8 lg:py-12" aria-busy="true">
      <Skeleton className="h-12 w-48" />
      <Skeleton className="h-12 w-full" />
      <SongGridSkeleton />
    </div>
  );
}
