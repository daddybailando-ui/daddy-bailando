import { Skeleton } from "@/components/ui/Skeleton";

/** Shown while an account page loads: the same shape as the page, so nothing jumps when it arrives. */
export default function AccountLoading() {
  return (
    <div className="container-page flex flex-col gap-6 py-8 lg:py-12" aria-busy="true">
      <Skeleton className="h-12 w-56" />
      <Skeleton className="h-10 w-full max-w-md" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
