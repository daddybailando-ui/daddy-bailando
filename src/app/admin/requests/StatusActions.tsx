"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Select } from "@/components/ui/Field";

const STATUSES = ["new", "replied", "approved", "declined", "closed"] as const;
type Status = (typeof STATUSES)[number];

/**
 * Status picker for one request (FR-IND-17). Stations also email the sender when approved or
 * declined; the message below says whether that email went out.
 */
export function StatusActions({
  kind,
  id,
  status,
  allowDecision,
}: {
  kind: "licence" | "station" | "contact";
  id: string;
  status: string;
  allowDecision: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const options = STATUSES.filter((value) => allowDecision || (value !== "approved" && value !== "declined"));

  async function change(next: Status) {
    if (busy || next === status) return;
    if (kind === "station" && (next === "approved" || next === "declined")) {
      if (!window.confirm(`Mark this registration ${next} and email the station?`)) return;
    }
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const response = await fetch(`/api/admin/requests/${kind}/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string; emailed?: boolean | null };
      if (!response.ok) {
        setError(body.error ?? "Could not change the status");
        return;
      }
      setMessage(body.emailed === true ? "Saved. Email sent." : body.emailed === false ? "Saved. The email was not sent." : "Saved.");
      router.refresh();
    } catch {
      setError("Could not change the status");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <Select
        aria-label="Status"
        value={status}
        disabled={busy}
        onChange={(event) => void change(event.target.value as Status)}
        className="min-h-10 text-sm"
      >
        {options.map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </Select>
      {message ? (
        <p role="status" className="type-small text-success">
          {message}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="type-small text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
