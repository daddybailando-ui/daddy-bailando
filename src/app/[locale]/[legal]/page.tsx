import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CookieSettingsButton } from "@/components/shell/CookieSettingsButton";
import { buttonClasses } from "@/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { isLocale } from "@/i18n/routing";
import { LEGAL_SECTIONS, legalIsReviewed } from "@/lib/legal";
import { pageMetadata } from "@/lib/page-metadata";
import { getSiteSettings } from "@/lib/settings";
import { LEGAL_PAGES, isLegalPage } from "@/lib/site-paths";

type Props = { params: Promise<{ locale: string; legal: string }> };

export function generateStaticParams() {
  return LEGAL_PAGES.map((legal) => ({ legal }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, legal } = await params;
  if (!isLegalPage(legal)) return {};
  const t = await getTranslations({ locale, namespace: `legal.${legal}` });
  return pageMetadata({
    locale,
    path: `/${legal}`,
    title: t("metaTitle"),
    description: t("metaDescription"),
  });
}

/**
 * Legal pages (PRD section 15): privacy, terms of sale, imprint, cookie notice, licensing terms.
 * Drafts until the lawyer signs them off. No ads and no tracking widgets on these pages.
 */
export default async function LegalPageRoute({ params }: Props) {
  const { locale, legal } = await params;
  if (!isLocale(locale) || !isLegalPage(legal)) notFound();
  setRequestLocale(locale);

  const [settings, common] = await Promise.all([getSiteSettings(), getTranslations("legal")]);
  const t = await getTranslations(`legal.${legal}`);
  const values = {
    seller: settings.seller.name,
    address: settings.seller.address ?? common("placeholderAddress"),
    vatId: settings.seller.vatId ?? common("placeholderVat"),
    email: settings.contactEmail ?? common("placeholderEmail"),
  };

  return (
    <article className="container-page section flex max-w-3xl flex-col gap-8">
      <header className="flex flex-col gap-3">
        <h1 className="type-display">{t("title")}</h1>
        <p className="text-lg text-soft">{t("intro")}</p>
        {legalIsReviewed() ? null : (
          <p role="note" data-testid="legal-draft" className="rounded-card border border-line bg-surface p-4 text-soft">
            {common("draftNotice")}
          </p>
        )}
      </header>

      {LEGAL_SECTIONS[legal].map((id) => (
        <section key={id} aria-labelledby={`legal-${id}`} className="flex flex-col gap-2">
          <h2 id={`legal-${id}`} className="type-h2">
            {t(`sections.${id}.heading`)}
          </h2>
          {t(`sections.${id}.body`, values)
            .split(/\n{2,}/)
            .map((paragraph, index) => (
              <p key={index} className="whitespace-pre-line text-ink">
                {paragraph}
              </p>
            ))}
        </section>
      ))}

      {legal === "cookies" ? (
        <CookieSettingsButton label={t("openSettings")} className={buttonClasses("primary", "lg", "self-start")} />
      ) : null}

      <footer className="flex flex-col gap-2 border-t border-line pt-6 text-soft">
        <p>{common("bindingNote")}</p>
        <p>
          <Link href="/contact" className="text-ink underline">
            {common("contactLine")}
          </Link>
        </p>
      </footer>
    </article>
  );
}
