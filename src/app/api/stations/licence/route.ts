import { getTranslations } from "next-intl/server";
import { stationRoute } from "@/lib/auth/station-api";
import { listStationSongs } from "@/lib/data/stations";
import { songDisplayTitle } from "@/lib/data/song-label";
import { buildPdf, type PdfBlock } from "@/lib/pdf/simple-pdf";
import { getSiteSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/**
 * FR-IND-11: licence PDF for the signed-in station. The licensing terms are still a placeholder
 * until the lawyer's text exists (FR-IND-15), so the document says so on its first page.
 */
export async function GET() {
  return stationRoute(async ({ db, station }) => {
    const [t, list, settings] = await Promise.all([
      getTranslations({ locale: "en", namespace: "stations" }),
      listStationSongs(db),
      getSiteSettings(),
    ]);
    const issued = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

    const blocks: PdfBlock[] = [
      { text: t("licenceDocTitle"), style: "title" },
      { text: t("licenceDocIssued", { date: issued }), style: "small", space: 4 },
      { text: t("licenceDocIntro", { station: station.name, type: station.type, country: station.country }), space: 14 },
      { text: t("licenceDocDraft"), space: 10 },
      { text: t("licenceDocSongs", { count: list.length }), style: "heading", space: 18 },
      ...list.map<PdfBlock>((song) => ({
        text: [song.catalogueId, songDisplayTitle(song.title, song.versionLabel), song.isrc ?? t("isrcMissing")].join("  |  "),
        style: "small",
      })),
      { text: t("licenceDocContact", { email: settings.contactEmail ?? "" }), style: "small", space: 18 },
    ];

    const pdf = buildPdf(blocks, { title: t("licenceDocTitle") });
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="daddy-bailando-station-licence.pdf"',
        "Cache-Control": "no-store",
      },
    });
  });
}
