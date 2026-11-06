import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AccountNav } from "@/components/account/AccountNav";
import { PlaylistsManager } from "@/components/account/PlaylistsManager";
import { isLocale } from "@/i18n/routing";
import { requireSession } from "@/lib/auth/session";
import { getPlaylistLimits, listPlaylists } from "@/lib/data/playlists";
import { getDb } from "@/lib/db/client";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "accountPlaylists" });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/** The listener's playlists (FR-ACC-02, FR-ACC-03). */
export default async function AccountPlaylistsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  const account = await requireSession(locale, "/account/playlists");
  const db = getDb();
  if (!db) return null;

  const [t, list, limits] = await Promise.all([
    getTranslations("accountPlaylists"),
    listPlaylists(db, account.id),
    getPlaylistLimits(db, account.id),
  ]);

  return (
    <div className="container-page section flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="type-display">{t("title")}</h1>
        <p className="text-soft">{t("intro")}</p>
      </header>
      <AccountNav current="playlists" />
      <PlaylistsManager initial={list} limits={limits} />
    </div>
  );
}
