import { Cover } from "@/components/ui/Cover";
import { Link } from "@/i18n/navigation";

/** One album: its cover and its title. The song count stays off the card (decision 69). */
export function AlbumCard({
  slug,
  title,
  coverKey,
}: {
  slug: string;
  title: string;
  coverKey: string | null;
}) {
  return (
    <Link
      href={`/collections/${slug}`}
      data-testid="album-card"
      className="card-interactive flex h-full flex-col gap-3 p-3 active:bg-raised"
    >
      <Cover coverKey={coverKey} title={title} sizes="(min-width: 1024px) 240px, 40vw" className="rounded-input" />
      <span className="truncate font-heading text-lg font-semibold text-ink">{title}</span>
    </Link>
  );
}
