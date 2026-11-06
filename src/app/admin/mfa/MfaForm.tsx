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
        setError(enrollError?.message ?? "Could not start setup");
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
    const supabase = createSupabaseBrowserClient();
    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId });
    if (challengeError || !challenge) {
      setError(challengeError?.message ?? "Challenge failed");
      setLoading(false);
      return;
    }
    const { error: verifyError } = await supabase.auth.mfa.verify({
      factorId,
      challengeId: challenge.id,
      code: code.trim(),
    });
    if (verifyError) {
      setError("That code did not work. Check the time on your phone and try again.");
      setLoading(false);
      return;
    }
    router.replace("/admin");
    router.refresh();
  }

  return (
    <form onSubmit={verify} className="flex flex-col gap-5">
      {hasFactor ? (
        <p className="text-soft">Enter the 6-digit code from your authenticator app.</p>
      ) : (
        <>
          <p className="text-soft">
            Scan this QR code with an authenticator app, then enter the 6-digit code to finish setup.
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
