import type { Metadata } from "next";
import { notFound, redirect as plainRedirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SignInForm } from "@/components/account/SignInForm";
import { getPathname } from "@/i18n/navigation";
import { isLocale } from "@/i18n/routing";
import { emailOtpType, emailTokenHash } from "@/lib/auth/callback";
import { getListener } from "@/lib/auth/listener";
import { safeNextPath } from "@/lib/auth/next";
import { supabaseConfigured } from "@/lib/supabase/server";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; next?: string; token_hash?: string; type?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "signin" });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/** Listener sign-in (FR-ACC-01). `?next=` is the page to return to afterwards (same-site paths only). */
export default async function SignInPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  const listener = await getListener(locale);
  const requested = (await searchParams).next;
  if (listener) {
    // Already signed in: go straight to the page they asked for.
    // `next` already carries the language prefix, so the plain redirect is used here.
    plainRedirect(safeNextPath(requested, getPathname({ href: "/account", locale })));
  }

  const [t, query] = await Promise.all([getTranslations("signin"), searchParams]);
  const configured = supabaseConfigured();
  const next = safeNextPath(query.next, getPathname({ href: "/account", locale }));
  const tokenHash = emailTokenHash(query.token_hash ?? null);
  const linkType = emailOtpType(query.type ?? null);
  const confirm = tokenHash && linkType ? { tokenHash, type: linkType } : null;

  return (
    <div className="container-page section flex justify-center">
      <div className="card-surface flex w-full max-w-md flex-col gap-6 p-6 sm:p-8">
        <header className="flex flex-col gap-2">
          <h1 className="type-h1">{t("title")}</h1>
          <p className="text-soft">{t("intro")}</p>
        </header>
        {configured ? (
          <SignInForm next={next} callbackFailed={query.error === "callback"} confirm={confirm} />
        ) : (
          <p role="status" className="text-soft" data-testid="signin-unavailable">
            {t("unavailable")}
          </p>
        )}
        <p className="type-small text-faint">{t("privacyNote")}</p>
      </div>
    </div>
  );
}
