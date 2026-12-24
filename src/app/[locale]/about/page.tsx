import type { Metadata } from "next";
import Image from "next/image";
import logo from "@/assets/logo.png";
import { pageMetadata } from "@/lib/page-metadata";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { PartnerCard } from "@/components/ui/Cards";
import { Button } from "@/components/ui/Button";
import { isLocale } from "@/i18n/routing";
import { getPageText } from "@/lib/data/pages";
import { partnerLogoUrl } from "@/lib/media";
import { getSiteSettings } from "@/lib/settings";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "about" });
  return pageMetadata({ locale, path: "/about", title: t("metaTitle"), description: t("metaDescription") });
}

/** About page with the Daddy Bailando sound, gallery hooks, press kit and partners (FR-ABOUT-01 to 08). */
export default async function AboutPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  const [t, settings, story] = await Promise.all([
    getTranslations("about"),
    getSiteSettings(),
    getPageText("about.story", locale),
  ]);

  return (
    <div className="container-page section flex flex-col gap-14">
      <header className="grid gap-8 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-center">
        <Image
          src={logo}
          alt={t("logoAlt")}
          width={224}
          height={224}
          sizes="(min-width: 1024px) 224px, 192px"
          priority
          className="disc-glow mx-auto size-48 rounded-pill border border-line lg:mx-0 lg:size-56"
        />
        <div className="flex flex-col gap-3">
          <h1 className="type-display">{t("title")}</h1>
          <p className="text-lg text-soft">{t("role")}</p>
        </div>
      </header>

      <section aria-labelledby="story-title" className="flex flex-col gap-4">
        <h2 id="story-title" className="type-h2">
          {t("storyTitle")}
        </h2>
        <div className="measure flex flex-col gap-4 text-lg leading-relaxed text-ink">
          {(story ?? t("storyDefault")).split(/\n{2,}/).map((block, index) => (
            <p key={index} className="whitespace-pre-line">
              {block.trim()}
            </p>
          ))}
        </div>
      </section>

      <section aria-labelledby="sound-title" className="flex flex-col gap-4">
        <h2 id="sound-title" className="type-h2">
          {t("soundTitle")}
        </h2>
        <p className="measure text-lg leading-relaxed text-soft">{t("soundText")}</p>
      </section>

      {/* FR-ABOUT-04 gallery: shown once Carl has real photos; an empty "photos will appear here" box is not shown to visitors. */}

      <section aria-labelledby="press-title" className="card-surface flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="press-title" className="type-h2">
            {t("pressTitle")}
          </h2>
          <p className="text-soft">{t("pressText")}</p>
        </div>
        <Button href="/api/press-kit">
          {t("pressDownload")}
        </Button>
      </section>

      {settings.partners.length > 0 ? (
        <section aria-labelledby="partners-title" className="flex flex-col gap-6">
          <h2 id="partners-title" className="type-h2">
            {t("partnersTitle")}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {settings.partners.map((partner) => (
              <PartnerCard
                key={partner.name}
                name={partner.name}
                type={partner.type}
                description={partner.description}
                url={partner.url}
                logoUrl={partnerLogoUrl(partner.logoKey)}
                visitLabel={t("partnersVisit")}
              />
            ))}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="closing-title" className="flex flex-col gap-4 border-t border-line pt-10">
        <h2 id="closing-title" className="type-h2">
          {t("closingTitle")}
        </h2>
        <p className="text-soft">{t("closingText")}</p>
        <div className="flex flex-wrap gap-3">
          <Button href="/songs">{t("closingSongs")}</Button>
          <Button href="/contact" variant="secondary">
            {t("closingContact")}
          </Button>
        </div>
      </section>
    </div>
  );
}
