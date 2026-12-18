"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { ADMIN_MESSAGES } from "@/lib/admin/messages";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export function CallbackClient({
  code,
  tokenHash,
  type,
  next,
}: {
  code: string | null;
  tokenHash: string | null;
  type: string | null;
  next: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const accessToken = hash.get("access_token");
    const refreshToken = hash.get("refresh_token");
    if (accessToken && refreshToken) {
      const supabase = createSupabaseBrowserClient();
      void supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken }).then(async ({ error: sessionError }) => {
        if (sessionError) {
          setError(ADMIN_MESSAGES.callback);
          return;
        }
        await finish("/api/admin/auth/accept", {});
      });
      return;
    }
    if (code) {
      void finish("/api/admin/auth/exchange", { code });
      return;
    }
    if (tokenHash && type) {
      return;
    }
    // The fragment is browser-only, so only this effect can identify an invalid callback link.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setError(ADMIN_MESSAGES.callback);
    // The link values are fixed for this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function finish(path: string, extra: Record<string, string>) {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...extra, next }),
      });
      const data = (await response.json().catch(() => null)) as { next?: string } | null;
      if (!response.ok || !data?.next) {
        setError(ADMIN_MESSAGES.callback);
        setLoading(false);
        return;
      }
      router.replace(data.next);
      router.refresh();
    } catch {
      setError(ADMIN_MESSAGES.unavailable);
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 pt-16">
      <h1 className="type-h1">Opening your admin link</h1>
      {error ? (
        <>
          <p role="alert" className="text-error">
            {error}
          </p>
          <Link href="/admin/forgot" className="text-base text-soft underline-offset-4 hover:underline">
            Email me a new link
          </Link>
        </>
      ) : tokenHash && type ? (
        <>
          <p className="text-soft">Press the button to continue. The link is not used until you do.</p>
          <Button
            size="lg"
            loading={loading}
            onClick={() => finish("/api/admin/auth/exchange", { tokenHash: tokenHash ?? "", type: type ?? "" })}
          >
            Continue
          </Button>
        </>
      ) : (
        <p className="text-soft">One moment.</p>
      )}
    </div>
  );
}
