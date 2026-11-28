import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

const ITEMS = [
  { key: "overview", href: "/account" },
  { key: "playlists", href: "/account/playlists" },
  { key: "downloads", href: "/account/downloads" },
  { key: "orders", href: "/account/orders" },
] as const;

export type AccountSection = (typeof ITEMS)[number]["key"];

/** Tabs for the account pages. Server rendered; the current page is marked for screen readers. */
export async function AccountNav({ current }: { current: AccountSection }) {
  const t = await getTranslations("account");
  return (
    <nav aria-label={t("navLabel")}>
      <ul className="flex flex-wrap gap-2">
        {ITEMS.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              aria-current={item.key === current ? "page" : undefined}
              className={cn(
                "flex min-h-12 items-center rounded-pill border px-5 font-heading text-[0.9375rem] font-medium transition-colors duration-150",
                item.key === current
                  ? "border-accent bg-accent-tint text-ink"
                  : "border-line text-soft hover:border-soft hover:text-ink active:bg-surface",
              )}
            >
              {t(`nav.${item.key}`)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
