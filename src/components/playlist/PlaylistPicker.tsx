"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Checkbox, FormField, Input } from "@/components/ui/Field";
import { BottomSheet } from "@/components/ui/Overlay";
import { useToast } from "@/components/ui/Toast";
import { PLAYLIST_TITLE_MAX, type PlaylistLimits, type PlaylistSummary } from "@/lib/playlists-shared";
import type { SongSummary } from "@/lib/types";

type State =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "error" }
  | { kind: "ready"; playlists: PlaylistSummary[]; limits: PlaylistLimits };

type Notice = { kind: "playlistLimit" | "songLimit" | "failed"; limit?: number };

type ListResponse = { playlists: PlaylistSummary[]; limits: PlaylistLimits };

/**
 * Add a song to playlists, or create one (FR-ACC-04). Guests get a sign-in sheet instead
 * (FR-ACC-06). Limits are decided by the server from the plans table (FR-ACC-05); this only
 * shows what the server answered.
 */
export function PlaylistPicker({ song, onClose }: { song: SongSummary; onClose: () => void }) {
  const t = useTranslations("playlists");
  const toast = useToast();
  const auth = useAuth();
  const id = useId();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [title, setTitle] = useState("");
  const [titleError, setTitleError] = useState<string | undefined>();
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`/api/playlists?song=${encodeURIComponent(song.id)}`);
        if (cancelled) return;
        if (response.status === 401) {
          // The session ended: close this sheet and ask for sign-in; the song is remembered.
          onClose();
          auth.openSignIn({ type: "playlist", song });
          return;
        }
        if (response.status === 503) return setState({ kind: "unavailable" });
        if (!response.ok) return setState({ kind: "error" });
        const data = (await response.json()) as ListResponse;
        setState({ kind: "ready", playlists: data.playlists, limits: data.limits });
      } catch {
        if (!cancelled) setState({ kind: "error" });
      }
    })();
    return () => {
      cancelled = true;
    };
    // Loads once per song; the callbacks only matter in the rare 401 case and are read when it happens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song.id]);

  function patch(playlistId: string, change: (item: PlaylistSummary) => PlaylistSummary) {
    setState((current) =>
      current.kind === "ready"
        ? { ...current, playlists: current.playlists.map((item) => (item.id === playlistId ? change(item) : item)) }
        : current,
    );
  }

  async function toggle(playlist: PlaylistSummary, add: boolean) {
    if (busy || state.kind !== "ready") return;
    setBusy(playlist.id);
    setNotice(null);
    try {
      const response = await fetch(`/api/playlists/${playlist.id}/songs`, {
        method: add ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ songId: song.id }),
      });
      if (response.ok) {
        patch(playlist.id, (item) => ({ ...item, hasSong: add, songCount: Math.max(0, item.songCount + (add ? 1 : -1)) }));
        toast.show(add ? t("added", { title: playlist.title }) : t("removed", { title: playlist.title }), "success");
      } else if (response.status === 409) {
        setNotice({ kind: "songLimit", ...(state.limits.songLimit !== null ? { limit: state.limits.songLimit } : {}) });
      } else {
        setNotice({ kind: "failed" });
      }
    } catch {
      setNotice({ kind: "failed" });
    } finally {
      setBusy(null);
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating || state.kind !== "ready") return;
    const name = title.replace(/\s+/g, " ").trim();
    if (!name || name.length > PLAYLIST_TITLE_MAX) {
      setTitleError(t("titleError", { max: PLAYLIST_TITLE_MAX }));
      return;
    }
    setTitleError(undefined);
    setNotice(null);
    setCreating(true);
    try {
      const response = await fetch("/api/playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: name, songId: song.id }),
      });
      if (response.status === 201) {
        const data = (await response.json()) as { playlist: PlaylistSummary };
        setState((current) =>
          current.kind === "ready" ? { ...current, playlists: [...current.playlists, data.playlist] } : current,
        );
        setTitle("");
        toast.show(t("added", { title: data.playlist.title }), "success");
      } else if (response.status === 409) {
        const limit = state.limits.playlistLimit;
        setNotice({ kind: "playlistLimit", ...(limit !== null ? { limit } : {}) });
      } else {
        setNotice({ kind: "failed" });
      }
    } catch {
      setNotice({ kind: "failed" });
    } finally {
      setCreating(false);
    }
  }

  return (
    <BottomSheet
      open
      raised
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={state.kind === "unavailable" ? t("signInTitle") : t("title", { song: song.title })}
      closeLabel={t("close")}
    >
      <div className="flex flex-col gap-4" aria-busy={state.kind === "loading" || undefined}>
        {state.kind === "loading" ? (
          <p role="status" className="text-soft">
            {t("loading")}
          </p>
        ) : null}

        {state.kind === "unavailable" ? (
          <p role="status" className="text-soft" data-testid="playlist-unavailable">
            {t("unavailable")}
          </p>
        ) : null}

        {state.kind === "error" ? (
          <p role="alert" className="text-error">
            {t("failed")}
          </p>
        ) : null}

        {state.kind === "ready" ? (
          <>
            {state.playlists.length === 0 ? <p className="text-soft">{t("none")}</p> : null}
            <ul className="flex flex-col" aria-label={t("listLabel")}>
              {state.playlists.map((playlist) => (
                <li key={playlist.id} className="border-b border-line last:border-b-0">
                  <Checkbox
                    id={`${id}-${playlist.id}`}
                    checked={playlist.hasSong === true}
                    disabled={busy !== null}
                    onCheckedChange={(checked) => void toggle(playlist, checked)}
                    label={
                      <span>
                        {playlist.title} <span className="type-small text-soft">({t("songCount", { count: playlist.songCount })})</span>
                      </span>
                    }
                  />
                </li>
              ))}
            </ul>

            {notice ? (
              <div role="alert" className="flex flex-col items-start gap-2 rounded-card border border-line bg-raised p-4" data-testid="playlist-notice">
                <p>
                  {notice.kind === "playlistLimit"
                    ? t("playlistLimit", { limit: notice.limit ?? 0 })
                    : notice.kind === "songLimit"
                      ? t("songLimit", { limit: notice.limit ?? 0 })
                      : t("failed")}
                </p>
                {notice.kind !== "failed" ? (
                  <Button href="/subscribe" variant="secondary" onClick={onClose}>
                    {t("subscribe")}
                  </Button>
                ) : null}
              </div>
            ) : null}

            <form onSubmit={create} noValidate className="flex flex-col gap-3" aria-label={t("newForm")}>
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
                <Button type="submit" variant="secondary" loading={creating}>
                  {t("create")}
                </Button>
              </div>
            </form>
          </>
        ) : null}
      </div>
    </BottomSheet>
  );
}
