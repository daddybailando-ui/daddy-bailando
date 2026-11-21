import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ResetPasswordForm } from "@/components/account/ResetPasswordForm";
import { Button } from "@/components/ui/Button";
import { isLocale } from "@/i18n/routing";
import { getListener } from "@/lib/auth/listener";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "signin" });
  return { title: t("resetTitle"), robots: { index: false, follow: false } };
}

/** Choose a new password after the reset link (FR-ACC-01). The session comes from that link, not from the address. */
export default async function ResetPasswordPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("signin");
  const listener = await getListener(locale);

  return (
    <div className="container-page section flex justify-center">
      <div className="card-surface flex w-full max-w-md flex-col gap-6 p-6 sm:p-8">
        <header className="flex flex-col gap-2">
          <h1 className="type-h1">{t("resetTitle")}</h1>
          <p className="text-soft">{listener ? t("resetIntro") : t("resetNeedLink")}</p>
        </header>
        {listener ? <ResetPasswordForm /> : <Button href="/signin">{t("back")}</Button>}
      </div>
    </div>
  );
}
