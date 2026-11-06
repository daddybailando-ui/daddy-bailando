import type { Metadata } from "next";
import { pageMetadata } from "@/lib/page-metadata";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { LicenceRequestForm } from "@/components/forms/LicenceRequestForm";
import { PartnerCard } from "@/components/ui/Cards";
import { Button } from "@/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { isLocale } from "@/i18n/routing";
import { listSongOptions } from "@/lib/data/song-options";
import { partnerLogoUrl } from "@/lib/media";
import { getSiteSettings } from "@/lib/settings";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ song?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "industry" });
  return pageMetadata({ locale, path: "/for-singers-and-radio", title: t("metaTitle"), description: t("metaDescription") });
}

const OFFERING_KEYS = ["backingTracks", "demos", "instrumentals", "customVersions", "performanceLicences"] as const;
const LICENCE_TYPES = ["broadcast", "live", "custom", "video"] as const;

/** For singers and radio (FR-IND-01 to 07, 13 to 18). */
export default async function IndustryPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  const songParam = (await searchParams).song;
  const initialSlugs = (Array.isArray(songParam) ? songParam : songParam ? [songParam] : []).filter(Boolean);
  const [t, settings, songs] = await Promise.all([
    getTranslations("industry"),
    getSiteSettings(),
    listSongOptions(),
  ]);
  const offerings = OFFERING_KEYS.filter((key) => settings.singerOfferings.includes(key));

  return (
    <div className="container-page section flex flex-col gap-14">
      <header className="flex max-w-3xl flex-col gap-4">
        <h1 className="type-display">{t("title")}</h1>
        <p className="text-lg text-soft">{t("intro")}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <a href="#singers" className="card-surface flex flex-col gap-2 p-5 transition-colors duration-150 hover:border-soft">
            <h2 className="type-h3">{t("entrySinger")}</h2>
            <p className="text-soft">{t("entrySingerText")}</p>
          </a>
          <a href="#radio" className="card-surface flex flex-col gap-2 p-5 transition-colors duration-150 hover:border-soft">
            <h2 className="type-h3">{t("entryRadio")}</h2>
            <p className="text-soft">{t("entryRadioText")}</p>
          </a>
        </div>
      </header>

      <section id="singers" aria-labelledby="singers-title" className="flex scroll-mt-28 flex-col gap-6">
        <h2 id="singers-title" className="type-h2">
          {t("singersTitle")}
        </h2>
        <ul className="grid gap-3 md:grid-cols-2">
          {offerings.map((key) => (
            <li key={key} className="rounded-card border border-line bg-surface px-5 py-4">
              {t(`offerings.${key}`)}
            </li>
          ))}
        </ul>
        <div>
          <h3 className="type-h3 mb-4">{t("howTitle")}</h3>
          <ol className="grid gap-4 md:grid-cols-3">
            {[1, 2, 3].map((step) => (
              <li key={step} className="card-surface flex flex-col gap-2 p-5">
                <span className="type-numbers text-accent">{step}</span>
                <p className="font-heading font-medium">{t(`how.step${step}Title` as "how.step1Title")}</p>
                <p className="text-soft">{t(`how.step${step}Text` as "how.step1Text")}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className="overflow-x-auto rounded-card border border-line">
          <table className="w-full min-w-[640px] text-left">
            <caption className="sr-only">{t("licenceTypesTitle")}</caption>
            <thead className="bg-surface text-soft">
              <tr>
                <th scope="col" className="p-3">
                  {t("licenceTypes.type")}
                </th>
                <th scope="col" className="p-3">
                  {t("licenceTypes.for")}
                </th>
                <th scope="col" className="p-3">
                  {t("licenceTypes.term")}
                </th>
                <th scope="col" className="p-3">
                  {t("licenceTypes.territory")}
                </th>
                <th scope="col" className="p-3">
                  {t("licenceTypes.price")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {LICENCE_TYPES.map((key) => (
                <tr key={key}>
                  <th scope="row" className="p-3 font-medium">
                    {t(`licenceTypes.${key}.name` as "licenceTypes.broadcast.name")}
                  </th>
                  <td className="p-3 text-soft">{t(`licenceTypes.${key}.for` as "licenceTypes.broadcast.for")}</td>
                  <td className="p-3 text-soft">{t(`licenceTypes.${key}.term` as "licenceTypes.broadcast.term")}</td>
                  <td className="p-3 text-soft">{t(`licenceTypes.${key}.territory` as "licenceTypes.broadcast.territory")}</td>
                  <td className="p-3 text-soft">{t("licenceTypes.priceOnRequest")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="licence-form-title" className="flex scroll-mt-28 flex-col gap-6">
        <div>
          <h2 id="licence-form-title" className="type-h2">
            {t("licence.title")}
          </h2>
          <p className="text-soft">{t("licence.intro")}</p>
        </div>
        <LicenceRequestForm songs={songs} initialSlugs={initialSlugs} />
      </section>

      <section id="radio" aria-labelledby="radio-title" className="flex scroll-mt-28 flex-col gap-6">
        <h2 id="radio-title" className="type-h2">
          {t("radioTitle")}
        </h2>
        <p className="measure text-soft">{t("radioText")}</p>
        <ul className="grid gap-3 md:grid-cols-2">
          {["isrc", "versions", "timing", "terms"].map((key) => (
            <li key={key} className="rounded-card border border-line bg-surface px-5 py-4">
              {t(`radioPoints.${key}` as "radioPoints.isrc")}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3">
          <Button href="/for-singers-and-radio/register">{t("radioRegister")}</Button>
          <Button href="/licensing-terms" variant="secondary">
            {t("radioTerms")}
          </Button>
        </div>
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

      <section id="ai" aria-labelledby="ai-title" className="card-surface flex flex-col gap-3 p-6">
        <h2 id="ai-title" className="type-h2">
          {t("aiTitle")}
        </h2>
        <p className="measure text-soft">{t("aiText")}</p>
        <Link href="/about#ai" className="self-start font-heading font-medium text-accent-hover hover:underline">
          {t("aiLink")}
        </Link>
      </section>

      <section aria-labelledby="terms-placeholder-title" className="rounded-card border border-dashed border-line p-6">
        <h2 id="terms-placeholder-title" className="type-h3">
          {t("termsPlaceholderTitle")}
        </h2>
        <p className="mt-2 text-soft">{t("termsPlaceholderText")}</p>
      </section>
    </div>
  );
}
