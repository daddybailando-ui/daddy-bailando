import type { Metadata } from "next";
import { pageMetadata } from "@/lib/page-metadata";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { StationRegisterForm } from "@/components/forms/StationRegisterForm";
import { Link } from "@/i18n/navigation";
import { isLocale } from "@/i18n/routing";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "industry" });
  return pageMetadata({ locale, path: "/for-singers-and-radio/register", title: t("register.metaTitle"), description: t("register.metaDescription") });
}

/** Station registration page (FR-IND-08). */
export default async function StationRegisterPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("industry");

  return (
    <div className="container-page section flex max-w-3xl flex-col gap-8">
      <header className="flex flex-col gap-3">
        <p className="eyebrow">{t("radioEyebrow")}</p>
        <p className="type-small text-soft">
          <Link href="/for-singers-and-radio#radio" className="hover:underline">
            {t("title")}
          </Link>
        </p>
        <h1 className="type-h1">{t("register.title")}</h1>
        <p className="text-soft">{t("register.intro")}</p>
      </header>
      <StationRegisterForm />
    </div>
  );
}
