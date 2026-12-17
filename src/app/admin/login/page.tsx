import { redirect } from "next/navigation";
import { getAdminState } from "@/lib/admin/auth";
import { ADMIN_MESSAGES } from "@/lib/admin/messages";
import { supabaseConfigured } from "@/lib/supabase/server";
import { LoginForm } from "./LoginForm";

const PAGE_ERRORS: Record<string, string> = {
  forbidden: ADMIN_MESSAGES.forbidden,
  callback: ADMIN_MESSAGES.callback,
  not_ready: ADMIN_MESSAGES.notReady,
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
  const pageError = error ? (PAGE_ERRORS[error] ?? ADMIN_MESSAGES.callback) : null;

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 pt-16">
      <h1 className="type-h1">Admin sign-in</h1>
      <p className="text-soft">Sign in with your email and password. Then enter the code from Google Authenticator.</p>
      {pageError ? (
        <p role="alert" className="rounded-card border border-error p-4 text-error">
          {pageError}
        </p>
      ) : null}
      {supabaseConfigured() ? (
        <LoginForm />
      ) : (
        <p className="rounded-card border border-line p-4 text-soft">
          Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.
        </p>
      )}
    </div>
  );
}
