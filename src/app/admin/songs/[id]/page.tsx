import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/auth";
import { getAdminSong } from "@/lib/data/songs-admin";
import { getDb } from "@/lib/db/client";
import { resolveSiteUrl } from "@/lib/site-url";
import { SongForm, type SongFormValues } from "../SongForm";

export const dynamic = "force-dynamic";

function localDateTime(date: Date | null): string {
  if (!date) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default async function EditSongPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("songs");
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const db = getDb();
  if (!db) notFound();
  const detail = await getAdminSong(db, id);
  if (!detail) notFound();
  const { song, credits, links, shortLink, jobs, blockers } = detail;

  const initial: SongFormValues = {
    title: song.title,
    style: song.style,
    mood: song.mood ?? "",
    language: song.language,
    story: song.story ?? "",
    lyrics: song.lyrics ?? "",
    productionType: song.productionType ?? "",
    isrc: song.isrc ?? "",
    explicit: song.explicit,
    priceEuros: (song.priceCents / 100).toFixed(2),
    formats: song.formats,
    cdPriceEuros: song.cdPriceCents === null ? "" : (song.cdPriceCents / 100).toFixed(2),
    status: song.status,
    releaseAt: localDateTime(song.releaseAt),
    featured: song.featured,
    rightsConfirmed: song.rightsConfirmed,
    rightsHolder: song.rightsHolder ?? "",
    youtubeId: song.youtubeId ?? "",
    versionLabel: song.versionLabel ?? "",
    parentSongId: song.parentSongId ?? "",
    credits: credits.map((credit) => ({ role: credit.role, name: credit.name })),
    platformLinks: links.map((link) => ({ platform: link.platform, url: link.url })),
  };

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <h1 className="type-h1">{song.title}</h1>
      <SongForm
        songId={song.id}
        initial={initial}
        blockers={blockers}
        jobs={jobs.map((job) => ({ id: job.id, kind: job.kind, status: job.status, error: job.error }))}
        files={{
          hasAudio: Boolean(song.originalKey),
          hasCover: Boolean(song.coverKey),
          hasRights: Boolean(song.rightsDocumentKey),
          lengthSeconds: song.lengthSeconds,
        }}
        catalogueId={song.catalogueId}
        shortCode={shortLink?.code ?? null}
        siteUrl={resolveSiteUrl(process.env.SITE_URL)}
      />
    </div>
  );
}
