"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { FormField, Input } from "@/components/ui/Field";
import { ADMIN_MESSAGES, type AdminMessageCode } from "@/lib/admin/messages";

export function SetPasswordForm({ needsCode }: { needsCode: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [code, setCode] = useState("");
  const [askForCode, setAskForCode] = useState(needsCode);
  const [website, setWebsite] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password, confirmPassword, code: code.trim(), website }),
      });
      const data = (await response.json().catch(() => null)) as { error?: string; next?: string } | null;
      if (!response.ok) {
        const failure = data?.error;
        if (failure === "mfa") setAskForCode(true);
        setError(failure && failure in ADMIN_MESSAGES ? ADMIN_MESSAGES[failure as AdminMessageCode] : ADMIN_MESSAGES.weak);
        setLoading(false);
        return;
      }
      router.replace(data?.next === "/admin" ? "/admin" : "/admin");
      router.refresh();
    } catch {
      setError(ADMIN_MESSAGES.unavailable);
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <FormField label="New password" htmlFor="admin-new-password" hint="At least 8 characters." required>
        <Input
          id="admin-new-password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          minLength={8}
        />
      </FormField>
      <FormField label="Confirm password" htmlFor="admin-confirm-password" required>
        <Input
          id="admin-confirm-password"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          required
          minLength={8}
        />
      </FormField>
      {askForCode ? (
        <FormField label="Authenticator code" htmlFor="admin-password-code" required>
          <Input
            id="admin-password-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            required
          />
        </FormField>
      ) : null}
      <input
        value={website}
        onChange={(event) => setWebsite(event.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />
      {error ? (
        <p role="alert" className="text-error">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" loading={loading}>
        Save password
      </Button>
    </form>
  );
}
