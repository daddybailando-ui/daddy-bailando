import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AccountNav } from "@/components/account/AccountNav";
import { DeleteAccount } from "@/components/account/DeleteAccount";
import { Button } from "@/components/ui/Button";
import { isLocale } from "@/i18n/routing";
import { requireSession } from "@/lib/auth/session";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "account" });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/** The listener's account overview (FR-ACC-01, FR-ACC-08). */
export default async function AccountPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  const account = await requireSession(locale, "/account");

  const t = await getTranslations("account");
  const signOutTarget = locale === "en" ? "/" : `/${locale}`;

  return (
    <div className="container-page section flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="type-display">{t("title")}</h1>
        <p className="text-soft" data-testid="account-email">
          {account.name ? t("signedInAsName", { name: account.name, email: account.email }) : t("signedInAs", { email: account.email })}
        </p>
      </header>

      <AccountNav current="overview" />

      <section aria-labelledby="signout-title" className="card-surface flex flex-col gap-3 p-6">
        <h2 id="signout-title" className="type-h3">
          {t("signOutTitle")}
        </h2>
        <p className="text-soft">{t("signOutText")}</p>
        <form action={`/auth/signout?to=${encodeURIComponent(signOutTarget)}`} method="post">
          <Button type="submit" variant="secondary">
            {t("signOut")}
          </Button>
        </form>
      </section>

      {account.role === "listener" ? (
        <section aria-labelledby="delete-title" className="card-surface flex flex-col gap-3 p-6">
          <h2 id="delete-title" className="type-h3">
            {t("deleteTitle")}
          </h2>
          <p className="text-soft">{t("deleteText")}</p>
          <DeleteAccount />
        </section>
      ) : null}
    </div>
  );
}
