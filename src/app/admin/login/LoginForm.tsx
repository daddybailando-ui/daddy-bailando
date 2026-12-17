"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { FormField, Input } from "@/components/ui/Field";
import { ADMIN_MESSAGES, type AdminMessageCode } from "@/lib/admin/messages";

function message(code: string | null): string | null {
  if (!code) return null;
  if (code in ADMIN_MESSAGES) return ADMIN_MESSAGES[code as AdminMessageCode];
  return ADMIN_MESSAGES.credentials;
}

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [website, setWebsite] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password, website }),
      });
      const data = (await response.json().catch(() => null)) as { error?: string; next?: string } | null;
      if (!response.ok) {
        setError(message(data?.error ?? null));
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
      <FormField label="Email" htmlFor="admin-email" required>
        <Input
          id="admin-email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </FormField>
      <FormField label="Password" htmlFor="admin-password" required>
        <Input
          id="admin-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </FormField>
      <input
        name="website"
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
        Sign in
      </Button>
      <Link href="/admin/forgot" className="text-base text-soft underline-offset-4 hover:underline">
        Forgot your password?
      </Link>
    </form>
  );
}
