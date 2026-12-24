import { DbNotice } from "@/components/admin/DbRequired";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { requireAdmin } from "@/lib/admin/auth";
import { canDeleteOrArchiveSongs } from "@/lib/admin/song-destructive";
import { listAdminSongs, listStyles } from "@/lib/data/songs-admin";
import { getDb } from "@/lib/db/client";
import { publishBlockers } from "@/lib/data/publish";
import { SongsTable } from "./SongsTable";

export const dynamic = "force-dynamic";

type SearchParams = { q?: string; status?: string; style?: string };

export default async function AdminSongsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const session = await requireAdmin("songs");
  const { q, status, style } = await searchParams;
  const db = getDb();
  const validStatus = status === "draft" || status === "scheduled" || status === "published" ? status : undefined;

  const [rows, styles] = db
    ? await Promise.all([listAdminSongs(db, { q, status: validStatus, style }), listStyles(db)])
    : [[], []];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="type-h1">Songs</h1>
        <Button href="/admin/songs/new">Add song</Button>
      </div>
      <DbNotice />

      <form method="get" className="grid gap-3 sm:grid-cols-[1fr_180px_180px_auto]">
        <Input name="q" defaultValue={q ?? ""} placeholder="Search title or catalogue id" aria-label="Search songs" />
        <Select name="status" defaultValue={validStatus ?? ""} aria-label="Status">
          <option value="">All statuses</option>
          <option value="published">Published</option>
          <option value="scheduled">Scheduled</option>
          <option value="draft">Draft</option>
        </Select>
        <Select name="style" defaultValue={style ?? ""} aria-label="Style">
          <option value="">All styles</option>
          {styles.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="secondary">
          Filter
        </Button>
      </form>

      <SongsTable
        canDeleteOrArchive={canDeleteOrArchiveSongs(session.email)}
        rows={rows.map((song) => ({
          id: song.id,
          catalogueId: song.catalogueId,
          title: song.title,
          versionLabel: song.versionLabel,
          style: song.style,
          status: song.status,
          featured: song.featured,
          priceCents: song.priceCents,
          blockers: publishBlockers(song).length,
        }))}
      />
    </div>
  );
}
