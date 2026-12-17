"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { FormField, Input } from "@/components/ui/Field";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

/** TOTP two-step verification with an authenticator app (Supabase MFA). */
export function MfaForm({ hasFactor }: { hasFactor: boolean }) {
  const router = useRouter();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    let cancelled = false;
    async function setup() {
      if (hasFactor) {
        const { data } = await supabase.auth.mfa.listFactors();
        const verified = data?.totp.find((factor) => factor.status === "verified");
        if (!cancelled && verified) setFactorId(verified.id);
        return;
      }
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: "totp" });
      if (cancelled) return;
      if (enrollError || !data) {
        setError("The authenticator could not be set up. Refresh the page and try again.");
        return;
      }
      setFactorId(data.id);
      setQr(data.totp.qr_code);
    }
    void setup();
    return () => {
      cancelled = true;
    };
  }, [hasFactor]);

  async function verify(event: React.FormEvent) {
    event.preventDefault();
    if (!factorId) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/mfa", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: code.trim(), factorId }),
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(
          data?.error === "limited"
            ? "Too many attempts. Wait 15 minutes and try again."
            : data?.error === "setup"
              ? "The authenticator could not be set up. Refresh the page and try again."
              : "That code did not work. Check the time on your phone and try again.",
        );
        setLoading(false);
        return;
      }
      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Sign-in is not available right now.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={verify} className="flex flex-col gap-5">
      {hasFactor ? (
        <p className="text-soft">Enter the 6-digit code from Google Authenticator.</p>
      ) : (
        <>
          <p className="text-soft">
            Open Google Authenticator, scan this QR code, then enter the 6-digit code.
          </p>
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt="QR code for your authenticator app" className="size-48 rounded-card bg-white p-2" />
          ) : null}
        </>
      )}
      <FormField label="Code" htmlFor="mfa-code" error={error ?? undefined}>
        <Input
          id="mfa-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          invalid={Boolean(error)}
          required
        />
      </FormField>
      <Button type="submit" size="lg" loading={loading} disabled={!factorId}>
        Verify
      </Button>
    </form>
  );
}
