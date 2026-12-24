import Link from "next/link";
import { notFound } from "next/navigation";
import { DbNotice } from "@/components/admin/DbRequired";
import { requireAdmin } from "@/lib/admin/auth";
import { getAdminCollection } from "@/lib/data/collections";
import { listAdminSongs } from "@/lib/data/songs-admin";
import { getDb } from "@/lib/db/client";
import { songDisplayTitle } from "@/lib/data/song-label";
import { CollectionEditor } from "../CollectionEditor";

export const dynamic = "force-dynamic";

export default async function AdminCollectionPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("collections");
  const { id } = await params;
  const db = getDb();
  if (!db || !/^[0-9a-f-]{36}$/.test(id)) notFound();

  const [collection, everySong] = await Promise.all([getAdminCollection(db, id), listAdminSongs(db)]);
  if (!collection) notFound();

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <DbNotice />
      <Link href="/admin/collections" className="text-soft hover:text-ink hover:underline">
        Back to collections
      </Link>
      <h1 className="type-h1">{collection.title}</h1>
      <CollectionEditor
        collection={collection}
        allSongs={everySong.map((song) => ({
          id: song.id,
          catalogueId: song.catalogueId,
          title: songDisplayTitle(song.title, song.versionLabel),
        }))}
      />
    </div>
  );
}
