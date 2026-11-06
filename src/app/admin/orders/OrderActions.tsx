"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

type Action = "resend" | "extend" | "cancel-links" | "refund";

/**
 * Admin actions on one order (FR-SHOP-11): resend the receipt, extend or cancel links, and refund
 * through the payment provider. Each call is audited on the server.
 */
export function OrderActions({ orderId, status }: { orderId: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<Action | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(action: Action) {
    if (busy) return;
    if (action === "refund" && !window.confirm("Refund this order through the payment provider and cancel the download links?")) {
      return;
    }
    if (action === "cancel-links" && !window.confirm("Cancel every download link for this order?")) {
      return;
    }
    setBusy(action);
    setMessage(null);
    setError(null);
    try {
      const response = await fetch(`/api/admin/orders/${orderId}/${action}`, { method: "POST" });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(body.error ?? "Action failed");
        return;
      }
      setMessage(
        action === "resend"
          ? "Receipt emailed."
          : action === "extend"
            ? "Links extended."
            : action === "cancel-links"
              ? "Links cancelled."
              : "Order refunded.",
      );
      router.refresh();
    } catch {
      setError("Action failed");
    } finally {
      setBusy(null);
    }
  }

  const paid = status === "paid" || status === "disputed";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="secondary"
          loading={busy === "resend"}
          disabled={busy !== null || status !== "paid"}
          onClick={() => void run("resend")}
        >
          Resend email
        </Button>
        <Button
          type="button"
          variant="secondary"
          loading={busy === "extend"}
          disabled={busy !== null || !paid}
          onClick={() => void run("extend")}
        >
          Extend links
        </Button>
        <Button
          type="button"
          variant="secondary"
          loading={busy === "cancel-links"}
          disabled={busy !== null || !paid}
          onClick={() => void run("cancel-links")}
        >
          Cancel links
        </Button>
        <Button
          type="button"
          variant="secondary"
          loading={busy === "refund"}
          disabled={busy !== null || !paid}
          onClick={() => void run("refund")}
        >
          Refund
        </Button>
      </div>
      {message ? (
        <p role="status" className="text-success">
          {message}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
