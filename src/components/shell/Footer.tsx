import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { partnerLogoUrl } from "@/lib/media";
import { NAV_LINKS } from "@/lib/nav";
import type { SiteSettings } from "@/lib/settings";
import { SOCIAL_ORDER } from "@/lib/social";
import { PartnerLogo } from "@/components/ui/Cards";
import { ExternalMark } from "@/components/ui/ExternalMark";
import { copyrightYearText } from "@/lib/copyright";
import { CookieSettingsButton } from "./CookieSettingsButton";
import { Logo } from "./Logo";
import { PlatformIcon } from "./PlatformIcon";

const linkClass =
  "inline-flex min-h-12 items-center text-soft transition-colors duration-150 hover:text-ink hover:underline";

/** Footer (FR-FOOT-01 to 05): four columns on desktop, stacked on mobile. */
export async function Footer({ settings }: { settings: SiteSettings }) {
  const t = await getTranslations();
  const platforms = SOCIAL_ORDER.filter((key) => Boolean(settings.social[key]));
  const year = copyrightYearText();

  const legalLinks = [
    { href: "/about#press-kit", label: t("footer.pressKit") },
    { href: "/contact#licensing-faq", label: t("footer.licensingFaq") },
    { href: "/for-singers-and-radio#radio", label: t("footer.broadcastClearance") },
    { href: "/privacy", label: t("footer.privacy") },
    { href: "/terms", label: t("footer.terms") },
    { href: "/imprint", label: t("footer.imprint") },
    { href: "/licensing-terms", label: t("footer.licensingTerms") },
  ];

  return (
    <footer className="border-t border-line bg-surface bg-[radial-gradient(60%_80%_at_0%_0%,var(--glow),transparent_70%)]">
      <div className="container-page grid gap-10 py-14 md:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-4">
          <Logo size="lg" />
          <p className="max-w-xs text-soft">{t("footer.brandText")}</p>
          {settings.contactEmail ? (
            <a href={`mailto:${settings.contactEmail}`} className="text-ink hover:underline">
              {settings.contactEmail}
            </a>
          ) : null}
        </div>

        <nav aria-label={t("footer.explore")}>
          <h2 className="eyebrow mb-3">{t("footer.explore")}</h2>
          <ul>
            {NAV_LINKS.map((link) => (
              <li key={link.key}>
                <Link href={link.href} className={linkClass}>
                  {t(`nav.${link.key}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className="eyebrow mb-3">{t("footer.stream")}</h2>
          <ul>
            {platforms.map((key) => (
              <li key={key}>
                <a
                  href={settings.social[key]}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${linkClass} gap-3`}
                >
                  <PlatformIcon platform={key} className="size-5" />
                  {t(`platforms.${key}`)}
                  <ExternalMark label={t("common.opensInNewTab")} />
                </a>
              </li>
            ))}
            {settings.supportUrl ? (
              <li>
                <a
                  href={settings.supportUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkClass}
                >
                  {t("footer.support")}
                  <ExternalMark label={t("common.opensInNewTab")} />
                </a>
              </li>
            ) : null}
          </ul>
        </div>

        <div>
          <h2 className="eyebrow mb-3">{t("footer.partners")}</h2>
          {settings.partners.length > 0 ? (
            <ul>
              {settings.partners.map((partner) => (
                <li key={partner.id}>
                  <a
                    href={partner.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${linkClass} gap-3`}
                  >
                    {partnerLogoUrl(partner.logoKey) ? (
                      <PartnerLogo
                        src={partnerLogoUrl(partner.logoKey) ?? ""}
                        className="size-6 shrink-0 rounded-input bg-bg"
                      />
                    ) : null}
                    {partner.name}
                    <ExternalMark label={t("common.opensInNewTab")} />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-soft">{t("footer.noPartners")}</p>
          )}
        </div>
      </div>

      <div className="border-t border-line">
        <div className="container-page flex flex-col gap-2 py-4 lg:flex-row lg:items-center lg:justify-between">
          <p className="type-small text-soft">{t("footer.copyright", { year })}</p>
          <nav aria-label={t("common.footerNavigation")}>
            <ul className="flex flex-wrap gap-x-5">
              {legalLinks.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className={`${linkClass} type-small`}>
                    {item.label}
                  </Link>
                </li>
              ))}
              <li>
                <CookieSettingsButton
                  label={t("footer.cookieSettings")}
                  className={`${linkClass} type-small`}
                />
              </li>
            </ul>
          </nav>
        </div>
      </div>
    </footer>
  );
}
