import Link from "next/link";
import { redirect } from "next/navigation";
import { getAllowlistedEmail } from "@/lib/admin/auth";
import { ADMIN_MESSAGES } from "@/lib/admin/messages";
import { SetPasswordForm } from "./SetPasswordForm";

export default async function AdminSetPasswordPage() {
  const email = await getAllowlistedEmail();
  if (email === "dev@localhost") redirect("/admin");

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 pt-16">
      <h1 className="type-h1">Choose a password</h1>
      {email ? (
        <>
          <p className="text-soft">
            Choose a password for {email}. After this, Google Authenticator will ask you to scan a QR code.
          </p>
          <SetPasswordForm />
        </>
      ) : (
        <>
          <p role="alert" className="rounded-card border border-error p-4 text-error">
            {ADMIN_MESSAGES.missingLink}
          </p>
          <Link href="/admin/forgot" className="text-base text-soft underline-offset-4 hover:underline">
            Email me a new link
          </Link>
        </>
      )}
    </div>
  );
}
