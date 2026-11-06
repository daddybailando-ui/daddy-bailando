import { redirect } from "next/navigation";
import { getAdminState } from "@/lib/admin/auth";
import { supabaseConfigured } from "@/lib/supabase/server";
import { LoginButton } from "./LoginButton";

const MESSAGES: Record<string, string> = {
  forbidden: "This Google account is not on the approved admin list.",
  callback: "Sign-in could not be completed. Please try again.",
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const state = await getAdminState();
  if (state.status === "ok") redirect("/admin");
  if (state.status === "mfa_required") redirect("/admin/mfa");
  const { error } = await searchParams;

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 pt-16">
      <h1 className="type-h1">Admin sign-in</h1>
      <p className="text-soft">
        Sign in with an approved Google account. Two-step verification is required.
      </p>
      {error ? (
        <p role="alert" className="rounded-card border border-error p-4 text-error">
          {MESSAGES[error] ?? MESSAGES.callback}
        </p>
      ) : null}
      {supabaseConfigured() ? (
        <LoginButton />
      ) : (
        <p className="rounded-card border border-line p-4 text-soft">
          Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.
        </p>
      )}
    </div>
  );
}
