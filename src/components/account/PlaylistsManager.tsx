"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { FormField, Input } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { Link } from "@/i18n/navigation";
import { atLimit, PLAYLIST_TITLE_MAX, type PlaylistLimits, type PlaylistSummary } from "@/lib/playlists-shared";

const iconButton =
  "flex size-12 items-center justify-center rounded-pill text-soft transition-colors duration-150 hover:bg-raised hover:text-ink active:bg-surface disabled:cursor-not-allowed disabled:opacity-45";

/**
 * The list of playlists: create, rename, reorder and delete (FR-ACC-03). The server decides every
 * limit (FR-ACC-05); this shows what it answers.
 */
export function PlaylistsManager({ initial, limits }: { initial: PlaylistSummary[]; limits: PlaylistLimits }) {
  const t = useTranslations("accountPlaylists");
  const toast = useToast();
  const id = useId();
  const [items, setItems] = useState(initial);
  const [title, setTitle] = useState("");
  const [titleError, setTitleError] = useState<string | undefined>();
  const [creating, setCreating] = useState(false);
  const [limitHit, setLimitHit] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; title: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const full = limitHit || atLimit(items.length, limits.playlistLimit);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) return;
    const name = title.replace(/\s+/g, " ").trim();
    if (!name || name.length > PLAYLIST_TITLE_MAX) {
      setTitleError(t("titleError", { max: PLAYLIST_TITLE_MAX }));
      return;
    }
    setTitleError(undefined);
    setCreating(true);
    try {
      const response = await fetch("/api/playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: name }),
      });
      if (response.status === 201) {
        const data = (await response.json()) as { playlist: PlaylistSummary };
        setItems((current) => [...current, data.playlist]);
        setTitle("");
      } else if (response.status === 409) {
        setLimitHit(true);
      } else {
        toast.show(t("failed"), "error");
      }
    } catch {
      toast.show(t("failed"), "error");
    } finally {
      setCreating(false);
    }
  }

  async function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || busy) return;
    const name = editing.title.replace(/\s+/g, " ").trim();
    if (!name || name.length > PLAYLIST_TITLE_MAX) {
      toast.show(t("titleError", { max: PLAYLIST_TITLE_MAX }), "error");
      return;
    }
    setBusy(editing.id);
    try {
      const response = await fetch(`/api/playlists/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: name }),
      });
      if (response.ok) {
        setItems((current) => current.map((item) => (item.id === editing.id ? { ...item, title: name } : item)));
        setEditing(null);
      } else {
        toast.show(t("failed"), "error");
      }
    } catch {
      toast.show(t("failed"), "error");
    } finally {
      setBusy(null);
    }
  }

  async function remove(playlistId: string) {
    if (busy) return;
    setBusy(playlistId);
    try {
      const response = await fetch(`/api/playlists/${playlistId}`, { method: "DELETE" });
      if (response.ok) {
        setItems((current) => current.filter((item) => item.id !== playlistId));
        setLimitHit(false);
        setConfirmDelete(null);
      } else {
        toast.show(t("failed"), "error");
      }
    } catch {
      toast.show(t("failed"), "error");
    } finally {
      setBusy(null);
    }
  }

  async function move(index: number, by: -1 | 1) {
    const target = index + by;
    if (busy || target < 0 || target >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    const previous = items;
    setItems(next);
    setBusy("order");
    try {
      const response = await fetch("/api/playlists", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: next.map((item) => item.id) }),
      });
      if (!response.ok) {
        setItems(previous);
        toast.show(t("failed"), "error");
      }
    } catch {
      setItems(previous);
      toast.show(t("failed"), "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {items.length === 0 ? (
        <p className="card-surface p-6 text-soft" data-testid="playlists-empty">
          {t("empty")}
        </p>
      ) : (
        <ul className="flex flex-col gap-3" data-testid="playlists-list">
          {items.map((item, index) => (
            <li key={item.id} className="card-surface flex flex-wrap items-center gap-3 p-4">
              {editing?.id === item.id ? (
                <form onSubmit={rename} className="flex min-w-0 flex-1 flex-wrap items-end gap-3" aria-label={t("renameForm")}>
                  <FormField label={t("renameLabel")} htmlFor={`${id}-rename`} className="min-w-[12rem] flex-1">
                    <Input
                      id={`${id}-rename`}
                      value={editing.title}
                      maxLength={PLAYLIST_TITLE_MAX}
                      onChange={(event) => setEditing({ id: item.id, title: event.target.value })}
                      autoFocus
                    />
                  </FormField>
                  <Button type="submit" loading={busy === item.id}>
                    {t("save")}
                  </Button>
                  <Button variant="ghost" onClick={() => setEditing(null)}>
                    {t("cancel")}
                  </Button>
                </form>
              ) : (
                <>
                  <div className="min-w-0 flex-1">
                    <h2 className="type-h3 truncate">
                      <Link href={`/account/playlists/${item.id}`} className="hover:underline">
                        {item.title}
                      </Link>
                    </h2>
                    <p className="type-small text-soft">{t("songCount", { count: item.songCount })}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <Tooltip label={t("moveUp")}>
                    <button
                      type="button"
                      className={iconButton}
                      aria-label={`${t("moveUp")}: ${item.title}`}
                      disabled={index === 0 || busy !== null}
                      onClick={() => void move(index, -1)}
                    >
                      <ArrowUp className="size-5" strokeWidth={1.5} aria-hidden="true" />
                    </button>
                    </Tooltip>
                    <Tooltip label={t("moveDown")}>
                    <button
                      type="button"
                      className={iconButton}
                      aria-label={`${t("moveDown")}: ${item.title}`}
                      disabled={index === items.length - 1 || busy !== null}
                      onClick={() => void move(index, 1)}
                    >
                      <ArrowDown className="size-5" strokeWidth={1.5} aria-hidden="true" />
                    </button>
                    </Tooltip>
                    <Tooltip label={t("rename")}>
                    <button
                      type="button"
                      className={iconButton}
                      aria-label={`${t("rename")}: ${item.title}`}
                      onClick={() => setEditing({ id: item.id, title: item.title })}
                    >
                      <Pencil className="size-5" strokeWidth={1.5} aria-hidden="true" />
                    </button>
                    </Tooltip>
                    {confirmDelete === item.id ? (
                      <>
                        <Button loading={busy === item.id} onClick={() => void remove(item.id)}>
                          {t("deleteConfirm")}
                        </Button>
                        <Button variant="ghost" disabled={busy === item.id} onClick={() => setConfirmDelete(null)}>
                          {t("cancel")}
                        </Button>
                      </>
                    ) : (
                      <Tooltip label={t("delete")}>
                      <button
                        type="button"
                        className={iconButton}
                        aria-label={`${t("delete")}: ${item.title}`}
                        onClick={() => setConfirmDelete(item.id)}
                      >
                        <Trash2 className="size-5" strokeWidth={1.5} aria-hidden="true" />
                      </button>
                      </Tooltip>
                    )}
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {full ? (
        <div className="card-surface flex flex-col items-start gap-3 p-5" data-testid="playlists-limit">
          <p>{t("limit", { limit: limits.playlistLimit ?? items.length })}</p>
          <Button href="/subscribe" variant="secondary">
            {t("subscribe")}
          </Button>
        </div>
      ) : (
        <form onSubmit={create} noValidate className="card-surface flex flex-col gap-3 p-5" aria-label={t("newForm")}>
          <FormField label={t("newLabel")} htmlFor={`${id}-new`} error={titleError}>
            <Input
              id={`${id}-new`}
              value={title}
              maxLength={PLAYLIST_TITLE_MAX}
              onChange={(event) => setTitle(event.target.value)}
              invalid={Boolean(titleError)}
              aria-describedby={titleError ? `${id}-new-error` : undefined}
              autoComplete="off"
            />
          </FormField>
          <div>
            <Button type="submit" loading={creating}>
              {t("create")}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
