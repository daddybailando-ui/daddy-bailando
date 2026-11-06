import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PlaylistDetail } from "@/components/account/PlaylistDetail";
import { Breadcrumb } from "@/components/ui/Misc";
import { isLocale } from "@/i18n/routing";
import { requireSession } from "@/lib/auth/session";
import { isUuid } from "@/lib/data/orders";
import { getPlaylist } from "@/lib/data/playlists";
import { getDb } from "@/lib/db/client";

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "accountPlaylists" });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/** One playlist with its songs (FR-ACC-03). Only the owner can open it. */
export default async function PlaylistPage({ params }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  const account = await requireSession(locale, `/account/playlists/${id}`);
  const db = getDb();
  if (!db || !isUuid(id)) notFound();

  const [t, common, playlist] = await Promise.all([
    getTranslations("accountPlaylists"),
    getTranslations("account"),
    getPlaylist(db, account.id, id),
  ]);
  if (!playlist) notFound();

  return (
    <div className="container-page section flex flex-col gap-6">
      <Breadcrumb
        label={t("breadcrumb")}
        items={[
          { label: common("title"), href: "/account" },
          { label: t("title"), href: "/account/playlists" },
          { label: playlist.title },
        ]}
      />
      <header className="flex flex-col gap-2">
        <h1 className="type-display">{playlist.title}</h1>
        <p className="text-soft">{t("songCount", { count: playlist.songs.length })}</p>
      </header>
      <PlaylistDetail playlistId={playlist.id} initialSongs={playlist.songs} locale={locale} />
    </div>
  );
}
