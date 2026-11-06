import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

/**
 * Version switcher (FR-SONG-17): original, edit, extended and so on. Plain links, so every version
 * has its own address and the page works without scripts.
 */
export function VersionSwitcher({
  versions,
  currentSlug,
}: {
  versions: ReadonlyArray<{ slug: string; versionLabel: string | null }>;
  currentSlug: string;
}) {
  const t = useTranslations("song");
  if (versions.length < 2) return null;

  return (
    <nav aria-label={t("versions")} className="flex flex-col gap-2">
      <p className="type-small text-soft">{t("versions")}</p>
      <ul className="flex flex-wrap gap-2">
        {versions.map((version) => {
          const current = version.slug === currentSlug;
          return (
            <li key={version.slug}>
              <Link
                href={`/songs/${version.slug}`}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-10 items-center rounded-input border px-3 text-sm transition-colors duration-150",
                  current
                    ? "border-accent bg-accent-tint text-ink"
                    : "border-line bg-raised text-soft hover:border-soft hover:text-ink active:bg-surface",
                )}
              >
                {version.versionLabel ?? t("original")}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
