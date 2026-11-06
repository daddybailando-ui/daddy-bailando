import { getLocale, getTranslations } from "next-intl/server";
import { Cover } from "@/components/ui/Cover";
import { Link } from "@/i18n/navigation";
import { getLatestSong } from "@/lib/data/home";
import { formatMoney } from "@/lib/money";

/**
 * A slim strip above the footer on every page: the newest song with a link to listen. It is plain
 * server-rendered markup; it shows nothing until there is a released song.
 */
export async function LatestSongStrip() {
  const [song, t, locale] = await Promise.all([getLatestSong(), getTranslations("latestStrip"), getLocale()]);
  if (!song) return null;

  return (
    <aside aria-label={t("label")} className="border-t border-line bg-surface" data-testid="latest-strip">
      <div className="container-page flex items-center gap-4 py-4">
        <div className="size-14 shrink-0">
          <Cover coverKey={song.coverKey} title={song.title} sizes="56px" className="rounded-input" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="eyebrow">{t("eyebrow")}</p>
          <p className="truncate font-heading text-lg font-semibold text-ink">{song.title}</p>
          <p className="type-small truncate text-soft">
            {song.style} · {formatMoney(song.priceCents, locale)}
          </p>
        </div>
        <Link
          href={`/songs/${song.slug}`}
          className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-input border border-line px-5 font-heading font-medium text-ink transition-colors duration-150 hover:border-accent hover:text-accent-hover active:bg-raised"
        >
          {t("listen")}
          <span className="sr-only">: {song.title}</span>
        </Link>
      </div>
    </aside>
  );
}
