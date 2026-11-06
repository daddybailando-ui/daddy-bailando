"use client";

import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { FormField, Input, Select, Textarea } from "@/components/ui/Field";
import type { AdminCollection, AdminCollectionSong } from "@/lib/data/collections";

type SongOption = { id: string; catalogueId: string; title: string };

/** FR-ADM-07: title, description, song order, cover and delete for one collection. */
export function CollectionEditor({
  collection,
  allSongs,
}: {
  collection: AdminCollection;
  allSongs: ReadonlyArray<SongOption>;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(collection.title);
  const [description, setDescription] = useState(collection.description ?? "");
  const [items, setItems] = useState<AdminCollectionSong[]>(collection.songs);
  const [coverSongId, setCoverSongId] = useState(collection.coverSongId ?? "");
  const [toAdd, setToAdd] = useState("");
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const inCollection = new Set(items.map((item) => item.id));
  const addable = allSongs.filter((song) => !inCollection.has(song.id));

  function move(index: number, by: -1 | 1) {
    const target = index + by;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    if (moved) next.splice(target, 0, moved);
    setItems(next);
  }

  function remove(id: string) {
    setItems(items.filter((item) => item.id !== id));
    if (coverSongId === id) setCoverSongId("");
  }

  function add() {
    const song = allSongs.find((candidate) => candidate.id === toAdd);
    if (!song) return;
    setItems([
      ...items,
      { id: song.id, catalogueId: song.catalogueId, title: song.title, status: "draft", hasCover: false },
    ]);
    setToAdd("");
  }

  async function save() {
    setBusy("save");
    setMessage(null);
    const response = await fetch(`/api/admin/collections/${collection.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title,
        description,
        songIds: items.map((item) => item.id),
        coverSongId: coverSongId === "" ? null : coverSongId,
      }),
    });
    setBusy(null);
    if (!response.ok) {
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      setMessage({ kind: "error", text: data.error ?? "The collection could not be saved." });
      return;
    }
    setMessage({ kind: "ok", text: "Saved. The public page is refreshed." });
    router.refresh();
  }

  async function deleteCollection() {
    if (!window.confirm("Delete this collection? The songs stay in the library.")) return;
    setBusy("delete");
    const response = await fetch(`/api/admin/collections/${collection.id}`, { method: "DELETE" });
    setBusy(null);
    if (!response.ok) {
      setMessage({ kind: "error", text: "The collection could not be deleted." });
      return;
    }
    router.push("/admin/collections");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="card-surface flex flex-col gap-4 p-5" aria-label="Details">
        <FormField label="Title" htmlFor="collection-edit-title" required>
          <Input
            id="collection-edit-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={120}
          />
        </FormField>
        <FormField
          label="Description"
          htmlFor="collection-edit-description"
          hint="Shown on the collection page. Plain text."
        >
          <Textarea
            id="collection-edit-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={2000}
          />
        </FormField>
        <FormField
          label="Cover"
          htmlFor="collection-edit-cover"
          hint="The cover is taken from this song. Leave on automatic to use the first song that has a cover."
        >
          <Select
            id="collection-edit-cover"
            value={coverSongId}
            onChange={(event) => setCoverSongId(event.target.value)}
          >
            <option value="">Automatic</option>
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </Select>
        </FormField>
      </section>

      <section className="card-surface flex flex-col gap-4 p-5" aria-label="Songs">
        <h2 className="type-h2">Songs ({items.length})</h2>
        {items.length === 0 ? <p className="text-soft">No songs yet. Add the first one below.</p> : null}
        <ol className="flex flex-col divide-y divide-line" data-testid="collection-editor-songs">
          {items.map((item, index) => (
            <li key={item.id} className="flex flex-wrap items-center gap-3 py-2">
              <span className="type-numbers w-8 text-soft">{index + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-ink">{item.title}</span>
                <span className="type-small text-soft">
                  {item.catalogueId} · {item.status}
                  {item.status !== "published" ? " (not visible on the page)" : ""}
                </span>
              </span>
              <span className="flex gap-1">
                <Button
                  variant="icon"
                  aria-label={`Move ${item.title} up`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp aria-hidden="true" size={18} />
                </Button>
                <Button
                  variant="icon"
                  aria-label={`Move ${item.title} down`}
                  disabled={index === items.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown aria-hidden="true" size={18} />
                </Button>
                <Button
                  variant="icon"
                  aria-label={`Remove ${item.title} from the collection`}
                  onClick={() => remove(item.id)}
                >
                  <X aria-hidden="true" size={18} />
                </Button>
              </span>
            </li>
          ))}
        </ol>

        <div className="flex flex-wrap items-end gap-3">
          <FormField label="Add a song" htmlFor="collection-add-song" className="min-w-64 flex-1">
            <Select id="collection-add-song" value={toAdd} onChange={(event) => setToAdd(event.target.value)}>
              <option value="">Choose a song</option>
              {addable.map((song) => (
                <option key={song.id} value={song.id}>
                  {song.title} ({song.catalogueId})
                </option>
              ))}
            </Select>
          </FormField>
          <Button variant="secondary" onClick={add} disabled={toAdd === ""}>
            Add song
          </Button>
        </div>
      </section>

      {message ? (
        <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "text-error" : "text-success"}>
          {message.text}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <Button onClick={save} loading={busy === "save"} disabled={busy !== null || title.trim() === ""}>
          Save collection
        </Button>
        <Button variant="secondary" onClick={deleteCollection} loading={busy === "delete"} disabled={busy !== null}>
          Delete collection
        </Button>
      </div>
    </div>
  );
}
