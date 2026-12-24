"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Chip";
import { Checkbox } from "@/components/ui/Field";
import { BLOCKER_LABELS, type PublishBlocker } from "@/lib/data/publish";
import { songDisplayTitle } from "@/lib/data/song-label";
import { formatMoney } from "@/lib/money";

export type SongTableRow = {
  id: string;
  catalogueId: string;
  title: string;
  versionLabel: string | null;
  style: string;
  status: "draft" | "scheduled" | "published";
  featured: boolean;
  priceCents: number;
  blockers: number;
};

type BulkAction = "publish" | "unpublish" | "feature" | "unfeature";

type BulkResponse = {
  results: Array<{ id: string; ok: boolean; blockers?: PublishBlocker[]; error?: string }>;
};

type SongActionResponse = { error?: string; linkedTo?: string[]; archiveAvailable?: boolean };

export function SongsTable({ rows, canDeleteOrArchive }: { rows: SongTableRow[]; canDeleteOrArchive: boolean }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<BulkAction | null>(null);
  const [busySong, setBusySong] = useState<string | null>(null);
  const [messages, setMessages] = useState<string[]>([]);

  function toggle(id: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function run(action: BulkAction) {
    setBusy(action);
    setMessages([]);
    const response = await fetch("/api/admin/songs/bulk", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ids: [...selected], action }),
    });
    if (!response.ok) {
      setMessages(["The action failed. Please try again."]);
    } else {
      const data = (await response.json()) as BulkResponse;
      const failures = data.results.filter((result) => !result.ok);
      setMessages(
        failures.map((failure) => {
          const row = rows.find((candidate) => candidate.id === failure.id);
          const reasons = failure.blockers?.map((blocker) => BLOCKER_LABELS[blocker]).join("; ") ?? failure.error;
          return `${row?.catalogueId ?? ""} ${row?.title ?? failure.id}: ${reasons}`;
        }),
      );
      setSelected(new Set());
      router.refresh();
    }
    setBusy(null);
  }

  async function runDelete(row: SongTableRow) {
    if (!window.confirm(`Permanently delete ${row.catalogueId} ${songDisplayTitle(row.title, row.versionLabel)} and its files? This cannot be undone.`)) {
      return;
    }
    setBusySong(row.id);
    setMessages([]);
    try {
      const response = await fetch(`/api/admin/songs/${row.id}`, { method: "DELETE" });
      const data = (await response.json()) as SongActionResponse;
      if (response.status === 409 && data.archiveAvailable) {
        const links = data.linkedTo?.join(", ") ?? "other records";
        if (window.confirm(`This song is linked to ${links} and cannot be deleted. Archive it instead? It will be hidden from the site and admin list.`)) {
          const archiveResponse = await fetch(`/api/admin/songs/${row.id}/archive`, { method: "POST" });
          const archiveData = (await archiveResponse.json()) as SongActionResponse;
          if (!archiveResponse.ok) {
            setMessages([archiveData.error ?? "Could not archive this song."]);
            return;
          }
          setMessages([`${row.catalogueId} was archived.`]);
          setSelected((current) => new Set([...current].filter((id) => id !== row.id)));
          router.refresh();
          return;
        }
        setMessages([`${data.error ?? "This song cannot be deleted."} Linked to: ${links}.`]);
      } else if (!response.ok) {
        setMessages([data.error ?? "Could not delete this song."]);
        return;
      } else {
        setMessages([`${row.catalogueId} was deleted.`]);
        setSelected((current) => new Set([...current].filter((id) => id !== row.id)));
        router.refresh();
      }
    } catch {
      setMessages(["The song action failed due to a network error. Please try again."]);
    } finally {
      setBusySong(null);
    }
  }

  const none = selected.size === 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Bulk actions">
        <Button variant="secondary" disabled={none} loading={busy === "publish"} onClick={() => run("publish")}>
          Publish
        </Button>
        <Button variant="secondary" disabled={none} loading={busy === "unpublish"} onClick={() => run("unpublish")}>
          Unpublish
        </Button>
        <Button variant="secondary" disabled={selected.size !== 1} loading={busy === "feature"} onClick={() => run("feature")}>
          Feature
        </Button>
        <Button variant="ghost" disabled={none} loading={busy === "unfeature"} onClick={() => run("unfeature")}>
          Remove feature
        </Button>
      </div>

      {messages.length > 0 ? (
        <ul role="alert" className="list-disc rounded-card border border-warning p-4 pl-8 text-warning">
          {messages.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      ) : null}

      <div className="overflow-x-auto rounded-card border border-line">
        <table className={`w-full ${canDeleteOrArchive ? "min-w-[820px]" : "min-w-[720px]"} border-collapse text-left`}>
          <caption className="sr-only">Songs</caption>
          <thead className="bg-surface text-soft">
            <tr>
              <th scope="col" className="w-12 p-2">
                <span className="sr-only">Select</span>
              </th>
              <th scope="col" className="p-2">ID</th>
              <th scope="col" className="p-2">Title</th>
              <th scope="col" className="p-2">Style</th>
              <th scope="col" className="p-2">Status</th>
              <th scope="col" className="p-2">Price</th>
              <th scope="col" className="p-2">Ready</th>
              {canDeleteOrArchive ? <th scope="col" className="p-2">Actions</th> : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={canDeleteOrArchive ? 8 : 7} className="p-6 text-soft">
                  No songs match.
                </td>
              </tr>
            ) : null}
            {rows.map((row) => (
              <tr key={row.id} className="hover:bg-surface">
                <td className="p-1">
                  <Checkbox
                    label={<span className="sr-only">Select {row.title}</span>}
                    checked={selected.has(row.id)}
                    onCheckedChange={(checked) => toggle(row.id, checked)}
                    className="min-h-10 py-0"
                  />
                </td>
                <td className="type-numbers p-2 text-soft">{row.catalogueId}</td>
                <td className="p-2">
                  <Link href={`/admin/songs/${row.id}`} className="font-medium text-ink hover:underline">
                    {songDisplayTitle(row.title, row.versionLabel)}
                  </Link>
                  {row.featured ? <Badge tone="accent" className="ml-2">Featured</Badge> : null}
                </td>
                <td className="p-2 text-soft">{row.style}</td>
                <td className="p-2">
                  <Badge tone={row.status === "published" ? "success" : row.status === "scheduled" ? "warning" : "neutral"}>
                    {row.status}
                  </Badge>
                </td>
                <td className="type-numbers p-2">{formatMoney(row.priceCents, "en")}</td>
                <td className="p-2 text-soft">{row.blockers === 0 ? "Ready" : `${row.blockers} to do`}</td>
                {canDeleteOrArchive ? (
                  <td className="p-2">
                    <Button variant="ghost" disabled={busySong !== null} loading={busySong === row.id} onClick={() => runDelete(row)}>
                      Delete
                    </Button>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
