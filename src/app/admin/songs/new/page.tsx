import { DbNotice } from "@/components/admin/DbRequired";
import { requireAdmin } from "@/lib/admin/auth";
import { EMPTY_SONG, SongForm } from "../SongForm";

export default async function NewSongPage() {
  await requireAdmin("songs");
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <h1 className="type-h1">Add song</h1>
      <DbNotice />
      <SongForm initial={EMPTY_SONG} />
    </div>
  );
}
