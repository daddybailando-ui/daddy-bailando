"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { FormField, Input } from "@/components/ui/Field";
import { ADMIN_MESSAGES, type AdminMessageCode } from "@/lib/admin/messages";

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/forgot", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, website }),
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        const code = data?.error;
        setError(code && code in ADMIN_MESSAGES ? ADMIN_MESSAGES[code as AdminMessageCode] : ADMIN_MESSAGES.unavailable);
        setLoading(false);
        return;
      }
      setSent(true);
      setLoading(false);
    } catch {
      setError(ADMIN_MESSAGES.unavailable);
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status">{ADMIN_MESSAGES.forgot}</p>
        <Link href="/admin/login" className="text-base text-soft underline-offset-4 hover:underline">
          Back to sign-in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <FormField label="Email" htmlFor="admin-forgot-email" required>
        <Input
          id="admin-forgot-email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </FormField>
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
        Send a password link
      </Button>
      <Link href="/admin/login" className="text-base text-soft underline-offset-4 hover:underline">
        Back to sign-in
      </Link>
    </form>
  );
}
