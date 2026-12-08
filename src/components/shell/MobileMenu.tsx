"use client";

import type { RefObject } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { locales, type Locale } from "@/i18n/routing";
import { MenuPanel } from "@/components/ui/Overlay";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { trackEvent } from "@/lib/analytics";
import { cn } from "@/lib/cn";
import { NAV_LINKS, isActivePath } from "@/lib/nav";
import { SOCIAL_ORDER, type SocialKey } from "@/lib/social";
import { PlatformIcon } from "./PlatformIcon";

export const MOBILE_MENU_ID = "mobile-menu";

/** Mobile menu (FR-MENU-02 to 10). Opens as a panel from the right in 250 ms. */
export function MobileMenu({
  open,
  onOpenChange,
  social,
  contactEmail,
  returnFocusRef,
}: {
  returnFocusRef: RefObject<HTMLButtonElement | null>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  social: Partial<Record<SocialKey, string>>;
  contactEmail: string | null;
}) {
  const t = useTranslations();
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const router = useRouter();
  const platforms = SOCIAL_ORDER.filter((key) => Boolean(social[key])).slice(0, 5);

  function close() {
    onOpenChange(false);
  }

  function chooseLanguage(next: Locale) {
    if (next !== locale) {
      trackEvent("language_changed", { to: next });
      router.replace(pathname, { locale: next });
    }
    close();
  }

  return (
    <MenuPanel
      open={open}
      onOpenChange={onOpenChange}
      title={t("common.menu")}
      hideTitle
      closeLabel={t("common.closeMenu")}
      contentId={MOBILE_MENU_ID}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        returnFocusRef.current?.focus();
      }}
      className="bg-surface"
    >
      <div className="flex min-h-full flex-col px-5 pb-6 pt-20">
        <nav aria-label={t("common.mainNavigation")}>
          <ul className="flex flex-col">
            {NAV_LINKS.map((link, index) => {
              const active = isActivePath(pathname, link.href);
              return (
                <li
                  key={link.key}
                  className="[animation:rise-in_var(--dur-base)_var(--ease-out)_both]"
                  style={{ animationDelay: `${index * 30}ms` }}
                >
                  <Link
                    href={link.href}
                    onClick={close}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex min-h-14 items-center rounded-input pl-4 font-heading text-[22px] font-medium",
                      "transition-colors duration-150 hover:bg-raised active:bg-surface",
                      active ? "text-ink" : "text-soft",
                    )}
                  >
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-3 h-8 w-1 rounded-pill bg-accent"
                      />
                    ) : null}
                    {t(`nav.${link.key}`)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="mt-8 flex flex-col gap-6 border-t border-line pt-6">
          <div>
            <p className="type-small mb-2 text-soft">{t("common.language")}</p>
            <ul className="grid grid-cols-2 gap-2">
              {locales.map((code) => (
                <li key={code}>
                  <button
                    type="button"
                    lang={code}
                    onClick={() => chooseLanguage(code)}
                    aria-pressed={code === locale}
                    className={cn(
                      "min-h-12 w-full rounded-input border px-3 text-left text-base transition-colors duration-150",
                      code === locale
                        ? "border-accent bg-accent-tint text-ink"
                        : "border-line text-soft hover:border-soft hover:text-ink",
                    )}
                  >
                    {t(`languages.${code}`)}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {platforms.length > 0 ? (
            <div>
              <p className="type-small mb-2 text-soft">{t("menu.platforms")}</p>
              <ul className="flex flex-wrap gap-1">
                {platforms.map((key) => (
                  <li key={key}>
                    <Tooltip label={t(`platforms.${key}`)}>
                    <a
                      href={social[key]}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={t(`platforms.${key}`)}
                      className="flex size-12 items-center justify-center rounded-pill text-soft transition-colors duration-150 hover:bg-raised hover:text-ink active:bg-surface"
                    >
                      <PlatformIcon platform={key} className="size-6" />
                    </a>
                    </Tooltip>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {contactEmail ? (
            <div>
              <p className="type-small mb-1 text-soft">{t("menu.contactEmail")}</p>
              <a href={`mailto:${contactEmail}`} className="text-base text-ink hover:underline">
                {contactEmail}
              </a>
            </div>
          ) : null}
        </div>

        <div className="mt-auto flex flex-col gap-3 pt-8">
          <Button href="/account" variant="secondary" size="lg" className="w-full" onClick={close}>
            {t("nav.account")}
          </Button>
          <Button href="/subscribe" size="lg" className="w-full" onClick={close}>
            {t("nav.subscribe")}
          </Button>
        </div>
      </div>
    </MenuPanel>
  );
}
