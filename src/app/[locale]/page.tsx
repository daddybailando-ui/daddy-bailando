import type { Metadata } from "next";
import { Check, Headphones, Info, Mic2, Radio } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FeaturedCard } from "@/components/home/FeaturedCard";
import { AlbumCard } from "@/components/ui/AlbumCard";
import { HeroSearch } from "@/components/home/HeroSearch";
import { PlayableSongCard } from "@/components/player/PlayableSong";
import { Button } from "@/components/ui/Button";
import { PartnerCard } from "@/components/ui/Cards";
import { SectionHeader } from "@/components/ui/Misc";
import { ExploreTile } from "@/components/ui/Tile";
import { Link } from "@/i18n/navigation";
import { getHomeSongs } from "@/lib/data/home";
import { pageMetadata } from "@/lib/page-metadata";
import { absoluteUrl, jsonLdString, organizationJsonLd } from "@/lib/seo";
import { partnerLogoUrl } from "@/lib/media";
import { getSiteSettings } from "@/lib/settings";
import type { SongSummary } from "@/lib/types";

const SINGER_POINTS = ["pointBacking", "pointFiles", "pointCustom"] as const;

function SongGrid({ songs, locale, priorityCount = 0 }: { songs: SongSummary[]; locale: string; priorityCount?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
      {songs.map((song, index) => (
        <PlayableSongCard
          key={song.id}
          song={song}
          songs={songs}
          locale={locale}
          source="home"
          motionIndex={index}
          priority={index < priorityCount}
        />
      ))}
    </div>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return pageMetadata({ locale, path: "/", description: t("defaultDescription") });
}

/**
 * Home (FR-HOME-01 to FR-HOME-14). Server rendered; only the search, the featured card and the
 * song cards are client components.
 */
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("home");
  const [{ featured, latest, popular, albums }, settings] = await Promise.all([getHomeSongs(), getSiteSettings()]);

  const organization = organizationJsonLd({
    url: absoluteUrl(settings.siteUrl, "/"),
    logo: absoluteUrl(settings.siteUrl, "/icon.png"),
    sameAs: Object.values(settings.social).filter((value): value is string => Boolean(value)),
    email: settings.contactEmail,
  });

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(organization) }} />
      <section aria-labelledby="home-title" className="hero-tint">
        <div className="container-page grid items-start gap-8 pb-10 pt-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-14 lg:pb-14 lg:pt-12">
          <div className="anim-rise flex flex-col gap-5">
            <div className="flex items-end gap-3">
              <span className="accent-line mb-1 shrink-0" aria-hidden="true" />
              <p className="eyebrow">{t("heroEyebrow")}</p>
            </div>
            <h1 id="home-title" className="type-display">
              {t("heroTitle")}
            </h1>
            <p className="type-lead measure text-soft">{t("heroLead")}</p>
            <HeroSearch />
            <p className="type-small flex items-start gap-2 text-soft" data-testid="home-welcome">
              <Info className="mt-0.5 size-4 shrink-0 text-accent-hover" strokeWidth={1.5} aria-hidden="true" />
              <span>{t("welcomeMember")}</span>
            </p>
          </div>
          {featured ? (
            // The featured cover is the largest paint of the page, so it is not animated: it shows as soon as it loads (NFR-03).
            <div>
              <FeaturedCard song={featured} />
            </div>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="explore-title" className="container-page pb-16 lg:pb-24">
        <h2 id="explore-title" className="sr-only">
          {t("exploreTitle")}
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          <ExploreTile
            href="/songs"
            icon={<Headphones className="size-6" strokeWidth={1.5} />}
            title={t("hearTitle")}
            text={t("hearText")}
          />
          <ExploreTile
            href="/for-singers-and-radio#singers"
            icon={<Mic2 className="size-6" strokeWidth={1.5} />}
            title={t("singersTitle")}
            text={t("singersText")}
          />
          <ExploreTile
            href="/for-singers-and-radio#radio"
            icon={<Radio className="size-6" strokeWidth={1.5} />}
            title={t("radioTitle")}
            text={t("radioText")}
          />
        </div>
      </section>

      {latest.length > 0 ? (
        <section aria-labelledby="latest-title" className="container-page pb-16 lg:pb-24">
          <SectionHeader
            id="latest-title"
            title={t("latestTitle")}
            action={
              <Link href="/songs" className="inline-flex min-h-12 items-center font-medium text-accent-hover hover:underline">
                {t("viewCatalogue")}
              </Link>
            }
          />
          <SongGrid songs={latest} locale={locale} />
        </section>
      ) : null}

      {albums.length > 0 ? (
        <section aria-labelledby="albums-title" className="container-page pb-16 lg:pb-24" data-testid="home-albums">
          <SectionHeader id="albums-title" title={t("albumsTitle")} />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
            {albums.map((album) => (
              <AlbumCard key={album.slug} slug={album.slug} title={album.title} coverKey={album.coverKey} />
            ))}
          </div>
        </section>
      ) : null}

      {popular.length > 0 ? (
        <section aria-labelledby="popular-title" className="container-page pb-16 lg:pb-24" data-testid="home-popular">
          <SectionHeader id="popular-title" title={t("popularTitle")} />
          <SongGrid songs={popular} locale={locale} />
        </section>
      ) : null}

      <section aria-labelledby="about-title" className="container-page pb-16 lg:pb-24">
        <div className="panel-glow flex flex-col gap-4 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2">
            <h2 id="about-title" className="type-h2">
              {t("aboutTitle")}
            </h2>
            <p className="measure text-soft">{t("aboutText")}</p>
          </div>
          <Button href="/about" variant="secondary" className="self-start lg:self-center">
            {t("aboutLink")}
          </Button>
        </div>
      </section>

      {settings.partners.length > 0 ? (
        <section aria-labelledby="partners-title" className="container-page pb-16 lg:pb-24" data-testid="home-partners">
          <SectionHeader id="partners-title" title={t("partnersTitle")} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {settings.partners.map((partner) => (
              <PartnerCard
                key={partner.id}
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

      <section aria-labelledby="singers-title" className="container-page pb-16 lg:pb-24">
        <div className="card-surface grid gap-6 p-6 sm:p-8 lg:grid-cols-2 lg:items-center lg:gap-12 bg-[radial-gradient(60%_90%_at_0%_100%,var(--glow),transparent_70%)]">
          <div className="flex flex-col gap-3">
            <h2 id="singers-title" className="type-h2">
              {t("singersBlockTitle")}
            </h2>
            <p className="measure text-soft">{t("singersBlockText")}</p>
          </div>
          <div className="flex flex-col gap-5">
            <ul className="flex flex-col gap-3">
              {SINGER_POINTS.map((key) => (
                <li key={key} className="flex items-start gap-3">
                  <Check className="mt-0.5 size-5 shrink-0 text-success" strokeWidth={1.5} aria-hidden="true" />
                  <span>{t(key)}</span>
                </li>
              ))}
            </ul>
            <Button href="/for-singers-and-radio" className="self-start">
              {t("singersBlockCta")}
            </Button>
          </div>
        </div>
      </section>

      <section aria-labelledby="support-title" className="container-page pb-16 lg:pb-24">
        <div className="panel-glow border-accent flex flex-col gap-4 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2">
            <h2 id="support-title" className="type-h2">
              {t("supportTitle")}
            </h2>
            <p className="measure text-soft">{t("supportText")}</p>
          </div>
          <Button href="/subscribe" className="self-start lg:self-center">
            {t("supportCta")}
          </Button>
        </div>
      </section>
    </>
  );
}
