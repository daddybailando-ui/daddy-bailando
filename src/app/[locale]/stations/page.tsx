import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SignInForm } from "@/components/account/SignInForm";
import { PlayReportForm } from "@/components/stations/PlayReportForm";
import { Button } from "@/components/ui/Button";
import { getPathname } from "@/i18n/navigation";
import { isLocale } from "@/i18n/routing";
import { getListener } from "@/lib/auth/listener";
import { getStationForAccount, listPlayReports, listStationSongs } from "@/lib/data/stations";
import { getDb } from "@/lib/db/client";
import { supabaseConfigured } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "stations" });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/**
 * The private station area (FR-IND-11, FR-IND-12). Station accounts are listener-style sign-ins whose
 * account has the station role, given when Carl approves the registration and removed when he revokes it.
 */
export default async function StationsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const [t, query] = await Promise.all([getTranslations("stations"), searchParams]);

  const db = getDb();
  const account = db ? await getListener(locale) : null;

  if (!db || !supabaseConfigured() || !account) {
    return (
      <div className="container-page section flex justify-center">
        <div className="card-surface flex w-full max-w-md flex-col gap-6 p-6 sm:p-8">
          <header className="flex flex-col gap-2">
            <h1 className="type-h1">{t("signInTitle")}</h1>
            <p className="text-soft">{t("signInText")}</p>
          </header>
          {db && supabaseConfigured() ? (
            <SignInForm next={getPathname({ href: "/stations", locale })} callbackFailed={query.error === "callback"} />
          ) : (
            <p role="status" className="text-soft" data-testid="stations-unavailable">
              {t("unavailable")}
            </p>
          )}
        </div>
      </div>
    );
  }

  const station = await getStationForAccount(db, account);
  const signOutTarget = locale === "en" ? "/stations" : `/${locale}/stations`;

  if (!station) {
    return (
      <div className="container-page section flex max-w-2xl flex-col gap-4" data-testid="stations-not-approved">
        <h1 className="type-h1">{t("notApprovedTitle")}</h1>
        <p className="text-soft">{t("notApprovedText", { email: account.email })}</p>
        <div className="flex flex-wrap gap-3">
          <Button href="/for-singers-and-radio/register" variant="secondary">
            {t("registerLink")}
          </Button>
          <form action={`/auth/signout?to=${encodeURIComponent(signOutTarget)}`} method="post">
            <Button type="submit" variant="ghost">
              {t("signOut")}
            </Button>
          </form>
        </div>
      </div>
    );
  }

  const [songs, reports] = await Promise.all([listStationSongs(db), listPlayReports(db, station.id)]);
  const today = new Date().toISOString().slice(0, 10);
  const songLabel = (title: string, version: string | null) => (version ? `${title} (${version})` : title);

  return (
    <div className="container-page section flex flex-col gap-10" data-testid="station-console">
      <header className="flex flex-col gap-2">
        <h1 className="type-display">{t("title")}</h1>
        <p className="text-soft">{t("signedInAs", { station: station.name, email: account.email })}</p>
        <p className="measure text-soft">{t("intro")}</p>
      </header>

      <section aria-labelledby="tools-title" className="flex flex-col gap-4">
        <h2 id="tools-title" className="type-h2">
          {t("toolsHeading")}
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <article className="card-surface flex flex-col gap-3 p-6">
            <h3 className="type-h3">{t("licenceTitle")}</h3>
            <p className="text-soft">{t("licenceText")}</p>
            <div>
              <Button href="/api/stations/licence" variant="secondary">
                {t("licenceDownload")}
              </Button>
            </div>
          </article>
          <article className="card-surface flex flex-col gap-3 p-6">
            <h3 className="type-h3">{t("cueTitle")}</h3>
            <p className="text-soft">{t("cueText")}</p>
            <div>
              <Button href="/api/stations/cue-sheet" variant="secondary">
                {t("cueDownload")}
              </Button>
            </div>
          </article>
        </div>
      </section>

      <section aria-labelledby="songs-title" className="flex flex-col gap-4">
        <h2 id="songs-title" className="type-h2">
          {t("songsHeading")}
        </h2>
        <p className="text-soft">{t("songsText")}</p>
        {songs.length === 0 ? (
          <p className="text-soft">{t("noSongs")}</p>
        ) : (
          <div className="overflow-x-auto rounded-card border border-line">
            <table className="w-full min-w-[900px] border-collapse text-left" data-testid="station-songs">
              <caption className="sr-only">{t("songsHeading")}</caption>
              <thead className="bg-surface text-soft">
                <tr>
                  {(["song", "version", "isrc", "length", "intro", "ending", "language", "explicit", "files"] as const).map((key) => (
                    <th key={key} scope="col" className="p-3 font-medium">
                      {t(`columns.${key}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {songs.map((song) => (
                  <tr key={song.id}>
                    <th scope="row" className="p-3 font-medium text-ink">
                      {song.title}
                      <span className="type-small block font-normal text-faint">{song.catalogueId}</span>
                    </th>
                    <td className="p-3 text-soft">{song.versionLabel ?? t("original")}</td>
                    <td className="type-numbers p-3 text-soft">{song.isrc ?? t("isrcMissing")}</td>
                    <td className="type-numbers p-3 text-soft">
                      {Math.floor(song.lengthSeconds / 60)}:{String(song.lengthSeconds % 60).padStart(2, "0")}
                    </td>
                    <td className="type-numbers p-3 text-soft">
                      {song.introSeconds == null ? t("notSet") : t("introSeconds", { seconds: song.introSeconds })}
                    </td>
                    <td className="p-3 text-soft">
                      {song.endingType === "fade" ? t("endingFade") : song.endingType === "cold" ? t("endingCold") : t("notSet")}
                    </td>
                    <td className="p-3 text-soft uppercase">{song.language}</td>
                    <td className="p-3 text-soft">{song.explicit ? t("yes") : t("no")}</td>
                    <td className="p-3">
                      {song.formats.length === 0 ? (
                        <span className="text-faint">{t("noFiles")}</span>
                      ) : (
                        <ul className="flex flex-wrap gap-2">
                          {song.formats.map((format) => (
                            <li key={format}>
                              <a
                                href={`/api/stations/download?song=${song.id}&format=${format}`}
                                aria-label={t("downloadLabel", { format: format.toUpperCase(), title: songLabel(song.title, song.versionLabel) })}
                                className="inline-flex min-h-10 items-center rounded-pill border border-line px-4 font-heading text-[0.9375rem] uppercase text-ink transition-colors duration-150 hover:border-soft active:bg-surface"
                              >
                                {t("download", { format })}
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="report-title" className="grid gap-8 lg:grid-cols-2">
        <div className="card-surface flex flex-col gap-4 p-6">
          <h2 id="report-title" className="type-h2">
            {t("reportTitle")}
          </h2>
          <p className="text-soft">{t("reportText")}</p>
          <PlayReportForm songs={songs.map((song) => ({ id: song.id, label: songLabel(song.title, song.versionLabel) }))} today={today} />
        </div>
        <div className="flex flex-col gap-3">
          <h2 className="type-h2">{t("recentTitle")}</h2>
          {reports.length === 0 ? (
            <p className="text-soft">{t("recentNone")}</p>
          ) : (
            <div className="overflow-x-auto rounded-card border border-line">
              <table className="w-full min-w-[420px] border-collapse text-left" data-testid="station-reports">
                <caption className="sr-only">{t("recentTitle")}</caption>
                <thead className="bg-surface text-soft">
                  <tr>
                    {(["date", "song", "plays", "programme"] as const).map((key) => (
                      <th key={key} scope="col" className="p-3 font-medium">
                        {t(`recentColumns.${key}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {reports.map((report) => (
                    <tr key={report.id}>
                      <td className="type-numbers p-3 text-soft">{report.playedOn}</td>
                      <td className="p-3 text-ink">{songLabel(report.songTitle, report.versionLabel)}</td>
                      <td className="type-numbers p-3 text-soft">{report.plays}</td>
                      <td className="p-3 text-soft">{report.programme ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <form action={`/auth/signout?to=${encodeURIComponent(signOutTarget)}`} method="post">
        <Button type="submit" variant="secondary">
          {t("signOut")}
        </Button>
      </form>
    </div>
  );
}
